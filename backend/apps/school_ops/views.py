"""Phase-2 APIs: homework, admissions, AI teacher assistant.

Permission logic (enforced server-side, tenant-scoped querysets throughout):
- OWNER/ADMIN: whole school.
- TEACHER: only groups they are assigned to (homework/AI), own AI jobs.
- STUDENT: homework of groups they are actively enrolled in; own submissions.
- PARENT: read-only homework + submission status of linked children only.
- Admissions: public submit/status by school slug + tracking code;
  OWNER/ADMIN manage and convert.
"""

from decimal import Decimal

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.academics.models import Grade, Group, Lesson, Subject
from apps.accounts.models import ParentChild, User
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember
from apps.messaging.views_announcements import teacher_group_ids
from apps.notifications.services import notify_many
from apps.people.models import Enrollment
from apps.questions.models import Question, QuestionBank, QuestionOption
from apps.tenants.models import Tenant

from .ai_local import generate_draft_questions
from .models import AdmissionApplication, AIGenerationJob, Homework, HomeworkSubmission

STAFF = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN", "TEACHER")]
ADMIN = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN")]
ANY_MEMBER = [IsAuthenticated, IsTenantMember]


def _name(u):
    return f"{u.first_name} {u.last_name}".strip() or (u.email or u.student_code or "")


def _child_ids(request):
    return list(
        ParentChild.objects.filter(tenant=request.tenant, parent=request.user)
        .values_list("student_id", flat=True)
    )


def _student_group_ids(tenant, student_ids):
    return set(
        Enrollment.objects.for_tenant(tenant)
        .filter(student_id__in=student_ids, status=Enrollment.Status.ACTIVE)
        .values_list("group_id", flat=True)
    )


def _visible_homework(request):
    """Homework queryset the caller may see, or None for no access shape."""
    qs = Homework.objects.for_tenant(request.tenant).select_related(
        "group", "subject", "created_by"
    )
    role = request.user.role
    if role in ("OWNER", "ADMIN"):
        return qs
    if role == "TEACHER":
        return qs.filter(group_id__in=teacher_group_ids(request.tenant, request.user))
    if role == "STUDENT":
        return qs.filter(
            group_id__in=_student_group_ids(request.tenant, [request.user.id]),
            status__in=[Homework.Status.PUBLISHED, Homework.Status.CLOSED],
        )
    if role == "PARENT":
        return qs.filter(
            group_id__in=_student_group_ids(request.tenant, _child_ids(request)),
            status__in=[Homework.Status.PUBLISHED, Homework.Status.CLOSED],
        )
    return qs.none()


def _hw_row(h, my_sub=None, counts=None):
    row = {
        "id": str(h.id), "title": h.title, "description": h.description,
        "group_id": str(h.group_id), "group": h.group.name,
        "subject": h.subject.name if h.subject_id else None,
        "due_at": h.due_at.isoformat(), "max_score": str(h.max_score),
        "allow_late": h.allow_late, "status": h.status,
        "created_by": _name(h.created_by) if h.created_by_id else None,
        "created_at": h.created_at.isoformat(),
    }
    if counts is not None:
        row["submission_counts"] = counts
    if my_sub is not None:
        row["my_submission"] = _sub_row(my_sub) if my_sub else None
    return row


def _sub_row(s):
    return {
        "id": str(s.id), "homework_id": str(s.homework_id),
        "student_id": str(s.student_id), "student": _name(s.student),
        "text": s.text, "attachment_url": s.attachment_url, "status": s.status,
        "submitted_at": s.submitted_at.isoformat(),
        "score": str(s.score) if s.score is not None else None,
        "feedback": s.feedback,
        "graded_at": s.graded_at.isoformat() if s.graded_at else None,
    }


class HomeworkCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    group_id = serializers.UUIDField()
    subject_id = serializers.UUIDField(required=False, allow_null=True)
    due_at = serializers.DateTimeField()
    max_score = serializers.DecimalField(
        max_digits=6, decimal_places=2, required=False, default=Decimal("10"),
        min_value=Decimal("0.01"),
    )
    allow_late = serializers.BooleanField(required=False, default=True)
    status = serializers.ChoiceField(
        choices=Homework.Status.choices, required=False, default=Homework.Status.PUBLISHED
    )


class HomeworkListView(TenantContextMixin, APIView):
    permission_classes = ANY_MEMBER

    def get(self, request):
        qs = _visible_homework(request).order_by("due_at")[:300]
        rows = []
        role = request.user.role
        for h in qs:
            if role in ("OWNER", "ADMIN", "TEACHER"):
                subs = list(h.submissions.all())
                enrolled = Enrollment.objects.for_tenant(request.tenant).filter(
                    group=h.group, status=Enrollment.Status.ACTIVE
                ).count()
                counts = {
                    "enrolled": enrolled, "submitted": len(subs),
                    "graded": sum(1 for s in subs if s.status == "GRADED"),
                    "late": sum(1 for s in subs if s.status == "LATE"),
                    "missing": max(enrolled - len(subs), 0),
                }
                rows.append(_hw_row(h, counts=counts))
            elif role == "STUDENT":
                sub = h.submissions.filter(student=request.user).first()
                rows.append(_hw_row(h, my_sub=sub or False))
            else:  # PARENT: linked children in this group only
                kids = _child_ids(request)
                subs = [
                    _sub_row(s) for s in h.submissions.filter(student_id__in=kids)
                    .select_related("student")
                ]
                row = _hw_row(h)
                row["children_submissions"] = subs
                rows.append(row)
        return Response(rows)

    @transaction.atomic
    def post(self, request):
        if request.user.role not in ("OWNER", "ADMIN", "TEACHER"):
            return Response({"detail": "غير مسموح."}, status=status.HTTP_403_FORBIDDEN)
        s = HomeworkCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        group = get_object_or_404(Group.objects.for_tenant(request.tenant), pk=d["group_id"])
        if request.user.role == "TEACHER" and group.id not in teacher_group_ids(
            request.tenant, request.user
        ):
            return Response(
                {"detail": "يمكنك إنشاء واجب لمجموعاتك المسندة إليك فقط."},
                status=status.HTTP_403_FORBIDDEN,
            )
        subject = None
        if d.get("subject_id"):
            subject = get_object_or_404(
                Subject.objects.for_tenant(request.tenant), pk=d["subject_id"]
            )
        hw = Homework.objects.create(
            tenant=request.tenant, group=group, subject=subject, title=d["title"],
            description=d["description"], due_at=d["due_at"], max_score=d["max_score"],
            allow_late=d["allow_late"], status=d["status"], created_by=request.user,
        )
        if hw.status == Homework.Status.PUBLISHED:
            student_ids = list(
                Enrollment.objects.for_tenant(request.tenant)
                .filter(group=group, status=Enrollment.Status.ACTIVE)
                .values_list("student_id", flat=True)
            )
            students = list(User.objects.filter(tenant=request.tenant, id__in=student_ids, is_active=True))
            parent_ids = ParentChild.objects.filter(
                tenant=request.tenant, student_id__in=student_ids
            ).values_list("parent_id", flat=True)
            parents = list(User.objects.filter(tenant=request.tenant, id__in=parent_ids, is_active=True))
            notify_many(
                students + parents, "HOMEWORK_NEW", f"واجب جديد: {hw.title}",
                f"الموعد النهائي {hw.due_at:%Y-%m-%d %H:%M}", "/homework",
            )
        return Response(_hw_row(hw), status=status.HTTP_201_CREATED)


class HomeworkDetailView(TenantContextMixin, APIView):
    permission_classes = ANY_MEMBER

    def _get(self, request, pk):
        return get_object_or_404(_visible_homework(request), pk=pk)

    def get(self, request, pk):
        h = self._get(request, pk)
        row = _hw_row(h)
        role = request.user.role
        if role in ("OWNER", "ADMIN", "TEACHER"):
            enrolled = Enrollment.objects.for_tenant(request.tenant).filter(
                group=h.group, status=Enrollment.Status.ACTIVE
            ).select_related("student")
            subs = {s.student_id: s for s in h.submissions.select_related("student")}
            row["students"] = [
                {
                    "student_id": str(e.student_id), "student": _name(e.student),
                    "submission": _sub_row(subs[e.student_id]) if e.student_id in subs else None,
                }
                for e in enrolled
            ]
        elif role == "STUDENT":
            sub = h.submissions.filter(student=request.user).first()
            row["my_submission"] = _sub_row(sub) if sub else None
        else:
            row["children_submissions"] = [
                _sub_row(s)
                for s in h.submissions.filter(student_id__in=_child_ids(request))
                .select_related("student")
            ]
        return Response(row)

    def patch(self, request, pk):
        if request.user.role not in ("OWNER", "ADMIN", "TEACHER"):
            return Response({"detail": "غير مسموح."}, status=status.HTTP_403_FORBIDDEN)
        h = self._get(request, pk)
        new_status = request.data.get("status")
        if new_status not in Homework.Status.values:
            return Response({"detail": "حالة غير صالحة."}, status=status.HTTP_400_BAD_REQUEST)
        h.status = new_status
        h.save(update_fields=["status", "updated_at"])
        return Response(_hw_row(h))


class HomeworkSubmitView(TenantContextMixin, APIView):
    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("STUDENT")]

    def post(self, request, pk):
        h = get_object_or_404(_visible_homework(request), pk=pk)
        if h.status != Homework.Status.PUBLISHED:
            return Response({"detail": "هذا الواجب غير مفتوح للتسليم."}, status=400)
        now = timezone.now()
        late = now > h.due_at
        if late and not h.allow_late:
            return Response({"detail": "انتهى الموعد النهائي ولا يُقبل التسليم المتأخر."}, status=400)
        text = (request.data.get("text") or "").strip()
        url = (request.data.get("attachment_url") or "").strip()
        if url and not url.startswith(("https://", "http://")):
            return Response({"detail": "رابط المرفق غير صالح."}, status=400)
        if not text and not url:
            return Response({"detail": "اكتب إجابتك أو أرفق رابطًا."}, status=400)
        existing = HomeworkSubmission.objects.filter(homework=h, student=request.user).first()
        if existing and existing.status == HomeworkSubmission.Status.GRADED:
            return Response({"detail": "تم تصحيح تسليمك ولا يمكن تعديله."}, status=400)
        sub, _ = HomeworkSubmission.objects.update_or_create(
            homework=h, student=request.user,
            defaults={
                "tenant": request.tenant, "text": text, "attachment_url": url,
                "status": HomeworkSubmission.Status.LATE if late else HomeworkSubmission.Status.SUBMITTED,
                "submitted_at": now,
            },
        )
        return Response(_sub_row(sub), status=status.HTTP_201_CREATED)


class HomeworkGradeView(TenantContextMixin, APIView):
    permission_classes = STAFF

    def post(self, request, pk, sub_id):
        h = get_object_or_404(_visible_homework(request), pk=pk)
        sub = get_object_or_404(
            HomeworkSubmission.objects.for_tenant(request.tenant).filter(homework=h), pk=sub_id
        )
        try:
            score = Decimal(str(request.data.get("score")))
        except Exception:
            return Response({"detail": "درجة غير صالحة."}, status=400)
        if score < 0 or score > h.max_score:
            return Response({"detail": f"الدرجة يجب أن تكون بين 0 و{h.max_score}."}, status=400)
        sub.score = score
        sub.feedback = (request.data.get("feedback") or "").strip()
        sub.status = HomeworkSubmission.Status.GRADED
        sub.graded_by = request.user
        sub.graded_at = timezone.now()
        sub.save()
        recipients = [sub.student] + list(
            User.objects.filter(
                tenant=request.tenant, is_active=True,
                children_links__student=sub.student, children_links__tenant=request.tenant,
            ).distinct()
        )
        notify_many(
            recipients, "HOMEWORK_GRADED", f"تم تصحيح واجب: {h.title}",
            f"الدرجة {score} من {h.max_score}", "/homework",
        )
        return Response(_sub_row(sub))


# ---------------------------------------------------------------- admissions
def _norm_name(value: str) -> str:
    return " ".join((value or "").strip().lower().split())


def _norm_phone(value: str) -> str:
    digits = "".join(ch for ch in (value or "") if ch.isdigit())
    if digits.startswith("0020"):
        digits = "0" + digits[4:]
    elif digits.startswith("20") and len(digits) == 12:
        digits = "0" + digits[2:]
    elif digits.startswith("966") and len(digits) == 12:
        digits = "0" + digits[3:]
    return digits

class AdmissionPublicView(APIView):
    """POST /admissions/apply/<slug>/ — public application for one school."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "demo_request"

    def post(self, request, slug):
        tenant = get_object_or_404(
            Tenant.objects.exclude(status__in=[Tenant.Status.SUSPENDED, Tenant.Status.CHURNED]),
            slug=slug,
        )
        d = request.data
        student_name = (d.get("student_name") or "").strip()
        guardian_name = (d.get("guardian_name") or "").strip()
        guardian_phone = (d.get("guardian_phone") or "").strip()
        if not student_name or not guardian_name or len(guardian_phone) < 7:
            return Response(
                {"detail": "اسم الطالب واسم ولي الأمر ورقم هاتف صحيح مطلوبة."}, status=400
            )
        grade = group = None
        if d.get("desired_grade_id"):
            grade = Grade.objects.for_tenant(tenant).filter(pk=d["desired_grade_id"]).first()
            if grade is None:
                return Response({"detail": "الصف المختار غير موجود."}, status=400)
        if d.get("desired_group_id"):
            group = Group.objects.for_tenant(tenant).filter(pk=d["desired_group_id"]).first()
            if group is None:
                return Response({"detail": "المجموعة المختارة غير موجودة."}, status=400)
        # Duplicate guard: same child + guardian phone with a live
        # application at this school -> 409, no second row, no tracking
        # code leaked (phone is unverified on a public form).
        live = AdmissionApplication.objects.for_tenant(tenant).exclude(
            status__in=[
                AdmissionApplication.Status.REJECTED,
            ]
        )
        for existing in live.filter(guardian_phone__isnull=False).iterator():
            if (
                _norm_phone(existing.guardian_phone) == _norm_phone(guardian_phone)
                and _norm_name(existing.student_name) == _norm_name(student_name)
            ):
                return Response(
                    {
                        "detail": "يوجد طلب التحاق مسجل بالفعل لهذا الطالب برقم الهاتف نفسه. "
                        "تابع حالة الطلب برقم المتابعة أو تواصل مع المدرسة.",
                        "duplicate": True,
                    },
                    status=status.HTTP_409_CONFLICT,
                )
        app = AdmissionApplication.objects.create(
            tenant=tenant, student_name=student_name[:200], guardian_name=guardian_name[:200],
            guardian_phone=guardian_phone[:30],
            guardian_email=(d.get("guardian_email") or "").strip()[:254],
            desired_grade=grade, desired_group=group,
            notes=(d.get("notes") or "").strip()[:2000],
        )
        admins = list(
            User.objects.filter(tenant=tenant, role__in=["OWNER", "ADMIN"], is_active=True)
        )
        notify_many(
            admins, "ADMISSION_UPDATE", "طلب التحاق جديد",
            f"{student_name} — {guardian_name}", "/admissions",
        )
        return Response(
            {"tracking_code": app.tracking_code, "status": app.status,
             "detail": "تم استلام طلب الالتحاق. احتفظ برقم المتابعة."},
            status=status.HTTP_201_CREATED,
        )


class AdmissionStatusView(APIView):
    """GET /admissions/status/?code=&phone= — applicant checks own status.
    Code + guardian phone must both match; otherwise a plain 404."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "demo_request"

    def get(self, request):
        code = (request.query_params.get("code") or "").strip().upper()
        phone = (request.query_params.get("phone") or "").strip()
        app = AdmissionApplication.objects.filter(
            tracking_code=code, guardian_phone=phone
        ).select_related("tenant").first()
        if app is None:
            return Response({"detail": "لم يُعثر على طلب بهذه البيانات."}, status=404)
        return Response({
            "school": app.tenant.name, "student_name": app.student_name,
            "status": app.status, "status_label": app.get_status_display(),
            "created_at": app.created_at.isoformat(),
        })


def _adm_row(a):
    return {
        "id": str(a.id), "student_name": a.student_name,
        "guardian_name": a.guardian_name, "guardian_phone": a.guardian_phone,
        "guardian_email": a.guardian_email,
        "desired_grade": a.desired_grade.name if a.desired_grade_id else None,
        "desired_grade_id": str(a.desired_grade_id) if a.desired_grade_id else None,
        "desired_group": a.desired_group.name if a.desired_group_id else None,
        "desired_group_id": str(a.desired_group_id) if a.desired_group_id else None,
        "notes": a.notes, "status": a.status, "admin_notes": a.admin_notes,
        "tracking_code": a.tracking_code,
        "converted_student_id": str(a.converted_student_id) if a.converted_student_id else None,
        "created_at": a.created_at.isoformat(),
    }


class AdmissionAdminView(TenantContextMixin, APIView):
    permission_classes = ADMIN

    def get(self, request):
        qs = AdmissionApplication.objects.for_tenant(request.tenant).select_related(
            "desired_grade", "desired_group"
        )
        if st := request.query_params.get("status"):
            qs = qs.filter(status=st)
        return Response([_adm_row(a) for a in qs[:300]])


class AdmissionDetailView(TenantContextMixin, APIView):
    permission_classes = ADMIN

    def patch(self, request, pk):
        a = get_object_or_404(
            AdmissionApplication.objects.for_tenant(request.tenant), pk=pk
        )
        new_status = request.data.get("status")
        if new_status is not None:
            if new_status not in AdmissionApplication.Status.values:
                return Response({"detail": "حالة غير صالحة."}, status=400)
            a.status = new_status
            a.reviewed_by = request.user
            a.reviewed_at = timezone.now()
        if "admin_notes" in request.data:
            a.admin_notes = (request.data.get("admin_notes") or "")[:2000]
        a.save()
        return Response(_adm_row(a))

    @transaction.atomic
    def post(self, request, pk):
        """Convert an ACCEPTED application into a student record (no re-typing).
        Creates the student account (unusable password until activation link)
        and enrolls them if a desired group was chosen."""
        a = get_object_or_404(
            AdmissionApplication.objects.for_tenant(request.tenant).select_for_update(), pk=pk
        )
        if a.converted_student_id:
            return Response({"detail": "تم تحويل هذا الطلب بالفعل.", **_adm_row(a)}, status=400)
        if a.status != AdmissionApplication.Status.ACCEPTED:
            return Response({"detail": "اقبل الطلب أولًا قبل تحويله لطالب."}, status=400)
        parts = a.student_name.split(" ", 1)
        student = User(
            tenant=request.tenant, role=User.Role.STUDENT,
            first_name=parts[0], last_name=parts[1] if len(parts) > 1 else "",
            parent_name=a.guardian_name, parent_phone=a.guardian_phone,
            parent_email=a.guardian_email,
        )
        student.set_unusable_password()
        student.save()
        enrolled = False
        if a.desired_group_id:
            Enrollment.objects.create(
                tenant=request.tenant, student=student, group=a.desired_group,
                academic_year=a.desired_group.academic_year,
                status=Enrollment.Status.ACTIVE,
            )
            enrolled = True
        a.converted_student = student
        a.reviewed_by = request.user
        a.reviewed_at = timezone.now()
        a.save()
        return Response(
            {**_adm_row(a), "student_code": student.student_code, "enrolled": enrolled},
            status=status.HTTP_201_CREATED,
        )


# ---------------------------------------------------------------- AI assistant
def _ai_limit(tenant) -> int:
    policy = tenant.get_policy("ai_policy") if hasattr(tenant, "get_policy") else {}
    try:
        return max(int(policy.get("monthly_limit", 20)), 0)
    except (TypeError, ValueError):
        return 20


def _ai_used(tenant) -> int:
    now = timezone.now()
    return AIGenerationJob.objects.for_tenant(tenant).filter(
        created_at__year=now.year, created_at__month=now.month
    ).count()


def _ai_row(j):
    return {
        "id": str(j.id), "source_title": j.source_title, "mode": j.mode,
        "mode_label": j.get_mode_display(), "status": j.status,
        "draft_questions": j.draft_questions, "review_note": j.review_note,
        "lesson_id": str(j.lesson_id) if j.lesson_id else None,
        "created_question_ids": j.created_question_ids,
        "requested_by": _name(j.requested_by) if j.requested_by_id else None,
        "created_at": j.created_at.isoformat(),
    }


class AIAssistantView(TenantContextMixin, APIView):
    permission_classes = STAFF

    def get(self, request):
        qs = AIGenerationJob.objects.for_tenant(request.tenant).select_related("requested_by")
        if request.user.role == "TEACHER":
            qs = qs.filter(requested_by=request.user)
        return Response({
            "mode": "LOCAL_TRIAL",
            "mode_label": "وضع تجريبي محلي — لا يُرسل أي نص لمزود خارجي، والأسئلة مسودات بانتظار مراجعتك",
            "monthly_limit": _ai_limit(request.tenant),
            "used_this_month": _ai_used(request.tenant),
            "jobs": [_ai_row(j) for j in qs[:50]],
        })

    def post(self, request):
        if _ai_used(request.tenant) >= _ai_limit(request.tenant):
            return Response(
                {"detail": "بلغت المدرسة حد الاستخدام الشهري لمساعد الذكاء الاصطناعي."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        text = (request.data.get("source_text") or "").strip()
        lesson = None
        if request.data.get("lesson_id"):
            lesson = get_object_or_404(
                Lesson.objects.for_tenant(request.tenant), pk=request.data["lesson_id"]
            )
        if len(text) < 120:
            return Response(
                {"detail": "الصق نص الدرس (120 حرفًا على الأقل) لتوليد أسئلة منه."}, status=400
            )
        try:
            count = min(max(int(request.data.get("count", 5)), 1), 10)
        except (TypeError, ValueError):
            count = 5
        difficulty = request.data.get("difficulty") or "MEDIUM"
        if difficulty not in ("EASY", "MEDIUM", "HARD"):
            difficulty = "MEDIUM"
        drafts = generate_draft_questions(text[:20000], count=count, difficulty=difficulty)
        if not drafts:
            return Response(
                {"detail": "لم نستطع استخراج أسئلة من هذا النص — جرّب نصًا أطول بجمل كاملة."},
                status=400,
            )
        job = AIGenerationJob.objects.create(
            tenant=request.tenant, requested_by=request.user, lesson=lesson,
            source_title=(request.data.get("source_title") or (lesson.name if lesson else ""))[:255],
            source_text=text[:20000], draft_questions=drafts,
        )
        return Response(_ai_row(job), status=status.HTTP_201_CREATED)


class AIReviewView(TenantContextMixin, APIView):
    """Human review queue: edit drafts, approve into the question bank as
    PENDING (admin review still applies), or reject. Never auto-publishes."""

    permission_classes = STAFF

    def _get(self, request, pk):
        qs = AIGenerationJob.objects.for_tenant(request.tenant)
        if request.user.role == "TEACHER":
            qs = qs.filter(requested_by=request.user)
        return get_object_or_404(qs, pk=pk)

    def patch(self, request, pk):
        job = self._get(request, pk)
        if job.status != AIGenerationJob.Status.PENDING_REVIEW:
            return Response({"detail": "تمت مراجعة هذه المسودة بالفعل."}, status=400)
        drafts = request.data.get("draft_questions")
        if not isinstance(drafts, list) or not drafts:
            return Response({"detail": "أرسل قائمة الأسئلة المعدّلة."}, status=400)
        cleaned = []
        for d in drafts[:10]:
            if not isinstance(d, dict) or not (d.get("text") or "").strip():
                return Response({"detail": "كل سؤال يحتاج نصًا."}, status=400)
            qtype = d.get("question_type") if d.get("question_type") in (
                "MCQ", "TRUE_FALSE", "SHORT_ANSWER", "ESSAY"
            ) else "SHORT_ANSWER"
            options = []
            for o in (d.get("options") or [])[:6]:
                if isinstance(o, dict) and (o.get("text") or "").strip():
                    options.append({"text": o["text"].strip()[:500],
                                    "is_correct": bool(o.get("is_correct"))})
            if qtype == "MCQ" and sum(1 for o in options if o["is_correct"]) != 1:
                return Response(
                    {"detail": "سؤال الاختيار من متعدد يحتاج إجابة صحيحة واحدة بالضبط."},
                    status=400,
                )
            cleaned.append({
                "text": d["text"].strip()[:2000], "question_type": qtype,
                "difficulty": d.get("difficulty") if d.get("difficulty") in ("EASY", "MEDIUM", "HARD") else "MEDIUM",
                "accepted_answers": [str(a)[:200] for a in (d.get("accepted_answers") or [])[:5]],
                "options": options,
                "explanation": (d.get("explanation") or "")[:2000],
            })
        job.draft_questions = cleaned
        job.save(update_fields=["draft_questions", "updated_at"])
        return Response(_ai_row(job))

    @transaction.atomic
    def post(self, request, pk):
        job = self._get(request, pk)
        if job.status != AIGenerationJob.Status.PENDING_REVIEW:
            return Response({"detail": "تمت مراجعة هذه المسودة بالفعل."}, status=400)
        action = request.data.get("action")
        if action == "reject":
            job.status = AIGenerationJob.Status.REJECTED
            job.review_note = (request.data.get("review_note") or "")[:1000]
            job.reviewed_by, job.reviewed_at = request.user, timezone.now()
            job.save()
            return Response(_ai_row(job))
        if action != "approve":
            return Response({"detail": "إجراء غير صالح."}, status=400)
        bank = get_object_or_404(
            QuestionBank.objects.for_tenant(request.tenant), pk=request.data.get("bank_id")
        )
        created_ids = []
        for d in job.draft_questions:
            q = Question.objects.create(
                tenant=request.tenant, bank=bank, text=d["text"],
                question_type=d["question_type"], difficulty=d.get("difficulty", "MEDIUM"),
                topic=job.source_title, accepted_answers=d.get("accepted_answers", []),
                explanation=d.get("explanation", ""),
                review_status=Question.ReviewStatus.PENDING,
                created_by=request.user,
            )
            for i, o in enumerate(d.get("options") or []):
                QuestionOption.objects.create(
                    tenant=request.tenant, question=q, text=o["text"],
                    is_correct=bool(o.get("is_correct")), order=i,
                )
            created_ids.append(str(q.id))
        job.status = AIGenerationJob.Status.APPROVED
        job.created_question_ids = created_ids
        job.reviewed_by, job.reviewed_at = request.user, timezone.now()
        job.save()
        return Response({
            **_ai_row(job),
            "detail": "أُرسلت الأسئلة لبنك الأسئلة بحالة «بانتظار المراجعة» — لن تظهر للطلاب قبل اعتماد الإدارة.",
        })
