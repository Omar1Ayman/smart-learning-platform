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
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.academics.models import Grade, Group, Lesson, Subject
from apps.accounts.identity import is_valid_phone, normalize_phone
from apps.accounts.models import ParentChild, User
from apps.audit.services import log_action
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember
from apps.common.utils import arabic_datetime, arabic_number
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
    qs = (
        Homework.objects.for_tenant(request.tenant)
        .exclude(status=Homework.Status.ARCHIVED)
        .select_related("group", "subject", "created_by")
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
    description = serializers.CharField(required=False, allow_blank=True, default="", max_length=5000)
    group_id = serializers.UUIDField()
    subject_id = serializers.UUIDField(required=False, allow_null=True)
    due_at = serializers.DateTimeField()
    max_score = serializers.DecimalField(
        max_digits=6, decimal_places=2, required=False, default=Decimal("10"),
        min_value=Decimal("0.01"),
    )
    allow_late = serializers.BooleanField(required=False, default=True)
    status = serializers.ChoiceField(
        choices=[
            Homework.Status.DRAFT,
            Homework.Status.PUBLISHED,
            Homework.Status.CLOSED,
        ],
        required=False, default=Homework.Status.PUBLISHED,
    )

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("عنوان الواجب مطلوب.")
        return value

    def validate(self, attrs):
        if (
            attrs.get("status", Homework.Status.PUBLISHED) == Homework.Status.PUBLISHED
            and attrs["due_at"] <= timezone.now()
        ):
            raise serializers.ValidationError(
                {"due_at": "الموعد النهائي لواجب منشور يجب أن يكون في المستقبل."}
            )
        return attrs


class HomeworkListView(TenantContextMixin, APIView):
    permission_classes = ANY_MEMBER

    def get(self, request):
        qs = _visible_homework(request).order_by("-created_at")[:300]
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
                enrolled_kids = Enrollment.objects.for_tenant(request.tenant).filter(
                    group=h.group, student_id__in=kids,
                    status=Enrollment.Status.ACTIVE,
                ).select_related("student")
                submitted_ids = {s["student_id"] for s in subs}
                row["children"] = [
                    {"student_id": str(e.student_id), "student": _name(e.student),
                     "submitted": str(e.student_id) in submitted_ids}
                    for e in enrolled_kids
                ]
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
                f"الموعد النهائي {arabic_datetime(hw.due_at)}", "/homework",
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
        allowed = {
            Homework.Status.DRAFT: {Homework.Status.PUBLISHED},
            Homework.Status.PUBLISHED: {Homework.Status.CLOSED},
            Homework.Status.CLOSED: {Homework.Status.PUBLISHED},
        }
        if new_status not in allowed.get(h.status, set()):
            return Response(
                {"detail": "انتقال حالة الواجب غير مسموح."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if new_status == Homework.Status.PUBLISHED and h.due_at <= timezone.now() and not h.allow_late:
            return Response(
                {"detail": "لا يمكن نشر واجب انتهى موعده ولا يقبل التسليم المتأخر."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        was_draft = h.status == Homework.Status.DRAFT
        h.status = new_status
        h.save(update_fields=["status", "updated_at"])
        if was_draft and new_status == Homework.Status.PUBLISHED:
            student_ids = list(
                Enrollment.objects.for_tenant(request.tenant)
                .filter(group=h.group, status=Enrollment.Status.ACTIVE)
                .values_list("student_id", flat=True)
            )
            parent_ids = ParentChild.objects.filter(
                tenant=request.tenant, student_id__in=student_ids
            ).values_list("parent_id", flat=True)
            recipients = list(User.objects.filter(
                tenant=request.tenant, id__in=student_ids + list(parent_ids),
                is_active=True,
            ))
            notify_many(
                recipients, "HOMEWORK_NEW", f"واجب جديد: {h.title}",
                f"الموعد النهائي {arabic_datetime(h.due_at)}", "/homework",
            )
        return Response(_hw_row(h))

    def delete(self, request, pk):
        """DELETE /homework/{id}/ — OWNER/ADMIN any; TEACHER own groups
        or homework they created. With submissions the homework is
        ARCHIVED (hidden from all lists, submissions kept for records);
        without submissions it is hard-deleted."""
        if request.user.role not in ("OWNER", "ADMIN", "TEACHER"):
            return Response({"detail": "غير مسموح."}, status=status.HTTP_403_FORBIDDEN)
        h = get_object_or_404(
            Homework.objects.for_tenant(request.tenant)
            .exclude(status=Homework.Status.ARCHIVED),
            pk=pk,
        )
        if request.user.role == "TEACHER" and h.created_by_id != request.user.id \
                and h.group_id not in teacher_group_ids(request.tenant, request.user):
            return Response(
                {"detail": "يمكنك حذف واجبات مجموعاتك أو الواجبات التي أنشأتها فقط."},
                status=status.HTTP_403_FORBIDDEN,
            )
        submission_count = h.submissions.count()
        if submission_count:
            h.status = Homework.Status.ARCHIVED
            h.save(update_fields=["status", "updated_at"])
            log_action(
                actor=request.user, tenant=request.tenant,
                action="homework.archived", obj=h,
                metadata={"submissions": submission_count},
            )
            return Response({
                "id": str(h.id), "archived": True, "deleted": False,
                "status": h.status,
                "detail": (
                    "تم حذف الواجب من القوائم، مع الاحتفاظ بتسليمات الطلاب "
                    "في السجلات لأن عليه تسليمات بالفعل."
                ),
            })
        homework_id = str(h.id)
        log_action(
            actor=request.user, tenant=request.tenant,
            action="homework.deleted", obj=h, metadata={},
        )
        h.delete()
        return Response({
            "id": homework_id, "archived": False, "deleted": True,
            "detail": "تم حذف الواجب نهائيًا.",
        })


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
        raw_text = request.data.get("text") or ""
        raw_url = request.data.get("attachment_url") or ""
        if not isinstance(raw_text, str) or not isinstance(raw_url, str):
            return Response({"detail": "بيانات التسليم غير صالحة."}, status=400)
        text = raw_text.strip()
        url = raw_url.strip()
        if len(text) > 20000 or len(url) > 2048:
            return Response({"detail": "التسليم أكبر من المسموح."}, status=400)
        if url and not url.startswith("https://"):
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
        feedback = request.data.get("feedback") or ""
        if not score.is_finite() or not isinstance(feedback, str) or len(feedback) > 5000:
            return Response({"detail": "بيانات التصحيح غير صالحة."}, status=400)
        if score < 0 or score > h.max_score:
            return Response(
                {"detail": f"الدرجة يجب أن تكون بين {arabic_number(0)} و{arabic_number(h.max_score)}."},
                status=400,
            )
        sub.score = score
        sub.feedback = feedback.strip()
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
            f"الدرجة {arabic_number(score)} من {arabic_number(h.max_score)}", "/homework",
        )
        return Response(_sub_row(sub))


# ---------------------------------------------------------------- admissions
def _norm_name(value: str) -> str:
    return " ".join((value or "").strip().lower().split())


def _norm_phone(value: str) -> str:
    """Comparison key across local/international Egyptian/Saudi formats.

    Storage keeps the applicant's normalized login-style phone; this key is
    only for duplicate/status matching and never reveals another record.
    """
    digits = "".join(ch for ch in normalize_phone(value or "") if ch.isdigit())
    if digits.startswith("0020"):
        digits = "0" + digits[4:]
    elif digits.startswith("20") and len(digits) == 12:
        digits = "0" + digits[2:]
    elif digits.startswith("966") and len(digits) == 12:
        digits = "0" + digits[3:]
    return digits


class AdmissionApplySerializer(serializers.Serializer):
    student_name = serializers.CharField(max_length=200, min_length=2)
    guardian_name = serializers.CharField(max_length=200, min_length=2)
    guardian_phone = serializers.CharField(max_length=30)
    guardian_email = serializers.EmailField(required=False, allow_blank=True, default="")
    desired_grade_id = serializers.UUIDField(required=False, allow_null=True)
    desired_group_id = serializers.UUIDField(required=False, allow_null=True)
    # Legacy/free-text grade from the public form. An exact tenant grade is
    # linked; otherwise the words are preserved in notes for admin review.
    desired_grade = serializers.CharField(
        max_length=120, required=False, allow_blank=True, default=""
    )
    notes = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")

    def validate_guardian_phone(self, value):
        phone = normalize_phone(value)
        if not is_valid_phone(phone):
            raise serializers.ValidationError("أدخل رقم هاتف صحيحًا.")
        return phone

    def validate_guardian_email(self, value):
        return value.strip().lower()


class AdmissionPublicView(APIView):
    """POST /admissions/apply/<slug>/ — public application for one school."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admission_apply"

    def post(self, request, slug):
        tenant = get_object_or_404(
            Tenant.objects.exclude(status__in=[Tenant.Status.SUSPENDED, Tenant.Status.CHURNED]),
            slug=slug,
        )
        from apps.billing.services import subscription_access

        if not subscription_access(tenant)["has_access"]:
            return Response(
                {"detail": "التقديم غير متاح حاليًا لهذه المؤسسة."}, status=403
            )
        serializer = AdmissionApplySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        grade = group = None
        if d.get("desired_grade_id"):
            grade = Grade.objects.for_tenant(tenant).filter(pk=d["desired_grade_id"]).first()
            if grade is None:
                return Response({"detail": "الصف المختار غير موجود."}, status=400)
        elif d.get("desired_grade"):
            grade = (
                Grade.objects.for_tenant(tenant)
                .filter(name__iexact=d["desired_grade"].strip())
                .first()
            )
        if d.get("desired_group_id"):
            group = (
                Group.objects.for_tenant(tenant)
                .select_related("grade", "academic_year")
                .filter(pk=d["desired_group_id"])
                .first()
            )
            if group is None:
                return Response({"detail": "المجموعة المختارة غير موجودة."}, status=400)
            if grade is not None and group.grade_id != grade.id:
                return Response(
                    {"detail": "المجموعة المختارة لا تنتمي إلى الصف المختار."}, status=400
                )
            grade = grade or group.grade
        notes = d.get("notes", "").strip()
        if d.get("desired_grade") and grade is None:
            prefix = f"الصف المطلوب كما كتبه ولي الأمر: {d['desired_grade'].strip()}"
            notes = f"{prefix}\n{notes}".strip()[:2000]
        # Duplicate guard: same child + guardian phone with a live
        # application at this school -> 409, no second row and no tracking
        # code leaked (the public phone number is unverified).
        live = AdmissionApplication.objects.for_tenant(tenant).exclude(
            status__in=[
                AdmissionApplication.Status.REJECTED,
                AdmissionApplication.Status.ARCHIVED,
            ]
        )
        phone_key = _norm_phone(d["guardian_phone"])
        for existing in live.only("student_name", "guardian_phone").iterator():
            if (
                _norm_phone(existing.guardian_phone) == phone_key
                and _norm_name(existing.student_name) == _norm_name(d["student_name"])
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
            tenant=tenant,
            student_name=d["student_name"].strip(),
            guardian_name=d["guardian_name"].strip(),
            guardian_phone=d["guardian_phone"],
            guardian_email=d.get("guardian_email", ""),
            desired_grade=grade,
            desired_group=group,
            notes=notes,
        )
        admins = list(
            User.objects.filter(tenant=tenant, role__in=["OWNER", "ADMIN"], is_active=True)
        )
        notify_many(
            admins, "ADMISSION_UPDATE", "طلب التحاق جديد",
            f"{app.student_name} — {app.guardian_name}", "/admissions",
        )
        return Response(
            {"tracking_code": app.tracking_code, "status": app.status,
             "detail": "تم استلام طلب الالتحاق. احتفظ برقم المتابعة."},
            status=status.HTTP_201_CREATED,
        )


class AdmissionStatusView(APIView):
    """GET /admissions/status/?code=&phone= — applicant checks own status.
    Tracking code + guardian phone must both match; otherwise plain 404."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admission_status"

    def get(self, request):
        code = (request.query_params.get("code") or "").strip().upper()[:20]
        phone_key = _norm_phone(request.query_params.get("phone") or "")
        app = (
            AdmissionApplication.objects.filter(tracking_code=code)
            .select_related("tenant")
            .first()
        )
        if (
            app is None
            or app.status == AdmissionApplication.Status.ARCHIVED
            or not phone_key
            or _norm_phone(app.guardian_phone) != phone_key
        ):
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
        if request.query_params.get("status") != AdmissionApplication.Status.ARCHIVED:
            qs = qs.exclude(status=AdmissionApplication.Status.ARCHIVED)
        if st := request.query_params.get("status"):
            if st not in AdmissionApplication.Status.values:
                return Response({"detail": "حالة طلب التحاق غير صالحة."}, status=400)
            qs = qs.filter(status=st)
        q = (request.query_params.get("q") or "").strip()[:100]
        if q:
            qs = qs.filter(
                Q(student_name__icontains=q)
                | Q(guardian_name__icontains=q)
                | Q(guardian_phone__icontains=q)
                | Q(guardian_email__icontains=q)
                | Q(tracking_code__icontains=q)
            )
        if "page" not in request.query_params and "page_size" not in request.query_params:
            return Response([_adm_row(a) for a in qs[:300]])
        try:
            page = max(int(request.query_params.get("page", 1)), 1)
            page_size = min(max(int(request.query_params.get("page_size", 20)), 1), 100)
        except (TypeError, ValueError):
            return Response({"detail": "ترقيم صفحات غير صالح."}, status=400)
        total = qs.count()
        start = (page - 1) * page_size
        return Response({
            "count": total,
            "page": page,
            "page_size": page_size,
            "pages": (total + page_size - 1) // page_size if total else 0,
            "results": [_adm_row(a) for a in qs[start:start + page_size]],
        })


_ADMISSION_TRANSITIONS = {
    AdmissionApplication.Status.NEW: {
        AdmissionApplication.Status.UNDER_REVIEW,
        AdmissionApplication.Status.NEEDS_INFO,
        AdmissionApplication.Status.ACCEPTED,
        AdmissionApplication.Status.REJECTED,
        AdmissionApplication.Status.WAITLIST,
    },
    AdmissionApplication.Status.UNDER_REVIEW: {
        AdmissionApplication.Status.NEEDS_INFO,
        AdmissionApplication.Status.ACCEPTED,
        AdmissionApplication.Status.REJECTED,
        AdmissionApplication.Status.WAITLIST,
    },
    AdmissionApplication.Status.NEEDS_INFO: {
        AdmissionApplication.Status.UNDER_REVIEW,
        AdmissionApplication.Status.ACCEPTED,
        AdmissionApplication.Status.REJECTED,
        AdmissionApplication.Status.WAITLIST,
    },
    AdmissionApplication.Status.WAITLIST: {
        AdmissionApplication.Status.UNDER_REVIEW,
        AdmissionApplication.Status.ACCEPTED,
        AdmissionApplication.Status.REJECTED,
    },
    AdmissionApplication.Status.ACCEPTED: {
        AdmissionApplication.Status.UNDER_REVIEW,
        AdmissionApplication.Status.REJECTED,
        AdmissionApplication.Status.WAITLIST,
    },
    AdmissionApplication.Status.REJECTED: {
        AdmissionApplication.Status.UNDER_REVIEW,
    },
}


class AdmissionPatchSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=AdmissionApplication.Status.choices, required=False
    )
    admin_notes = serializers.CharField(
        max_length=2000, required=False, allow_blank=True
    )


class AdmissionDetailView(TenantContextMixin, APIView):
    permission_classes = ADMIN

    @transaction.atomic
    def delete(self, request, pk):
        """Archive a REJECTED (closed) application: hidden from the admin
        list and public tracking, row retained for audit. Open or
        converted applications can never be archived away."""
        a = get_object_or_404(
            AdmissionApplication.objects.for_tenant(request.tenant).select_for_update(),
            pk=pk,
        )
        if a.status == AdmissionApplication.Status.ARCHIVED:
            return Response({"detail": "هذا الطلب مؤرشف بالفعل."}, status=400)
        if a.converted_student_id or a.status != AdmissionApplication.Status.REJECTED:
            return Response(
                {"detail": "لا يمكن أرشفة إلا طلب مرفوض ومغلق. "
                           "ارفض الطلب أولًا إن كان ما يزال مفتوحًا."},
                status=400,
            )
        a.status = AdmissionApplication.Status.ARCHIVED
        a.reviewed_by = request.user
        a.reviewed_at = timezone.now()
        a.save(update_fields=["status", "reviewed_by", "reviewed_at", "updated_at"])
        log_action(
            actor=request.user, tenant=request.tenant,
            action="admission.archived", obj=a,
            metadata={"tracking_code": a.tracking_code, "from": "REJECTED"},
        )
        return Response(_adm_row(a))

    @transaction.atomic
    def patch(self, request, pk):
        a = get_object_or_404(
            AdmissionApplication.objects.for_tenant(request.tenant).select_for_update(), pk=pk
        )
        serializer = AdmissionPatchSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        new_status = d.get("status")
        if new_status is not None and new_status != a.status:
            if a.converted_student_id:
                return Response(
                    {"detail": "حُوّل هذا الطلب إلى طالب بالفعل، فلا يمكن تغيير حالته."},
                    status=400,
                )
            if new_status not in _ADMISSION_TRANSITIONS.get(a.status, set()):
                return Response(
                    {"detail": "لا يمكن نقل طلب الالتحاق إلى هذه الحالة من حالته الحالية."},
                    status=400,
                )
            old_status = a.status
            a.status = new_status
            a.reviewed_by = request.user
            a.reviewed_at = timezone.now()
            a.save(update_fields=["status", "reviewed_by", "reviewed_at", "updated_at"])
            log_action(
                actor=request.user, tenant=request.tenant,
                action="admission.status_changed", obj=a,
                metadata={"from": old_status, "to": new_status},
            )
        if "admin_notes" in d:
            a.admin_notes = d["admin_notes"].strip()
            a.save(update_fields=["admin_notes", "updated_at"])
        return Response(_adm_row(a))

    @transaction.atomic
    def post(self, request, pk):
        """Convert an ACCEPTED application into a student + linked guardian.

        The guardian account is created/reused only when its phone/email
        identity is free or already belongs to a parent in this tenant.
        An identity owned by another role/tenant is never taken over; the
        response flags that manual linking is required instead.
        """
        a = get_object_or_404(
            AdmissionApplication.objects.for_tenant(request.tenant)
            .select_related("desired_group", "desired_grade")
            .select_for_update(),
            pk=pk,
        )
        if a.converted_student_id:
            return Response({"detail": "تم تحويل هذا الطلب بالفعل.", **_adm_row(a)}, status=400)
        if a.status != AdmissionApplication.Status.ACCEPTED:
            return Response({"detail": "اقبل الطلب أولًا قبل تحويله لطالب."}, status=400)
        # Pentest A1/S2: plan student limit + duplicate guard, serialized
        # on the tenant row so concurrent converts cannot both pass.
        Tenant.objects.select_for_update().get(pk=request.tenant.pk)
        from apps.accounts.guardians import find_duplicate_student
        from apps.billing.services import require_within_limit
        _parts = a.student_name.split(" ", 1)
        if find_duplicate_student(
            request.tenant,
            first_name=_parts[0],
            last_name=_parts[1] if len(_parts) > 1 else "",
            parent_phone=a.guardian_phone,
            parent_email=a.guardian_email,
        ):
            return Response(
                {"detail": "يوجد طالب مسجل بالفعل بنفس الاسم وبيانات ولي الأمر."},
                status=status.HTTP_409_CONFLICT,
            )
        require_within_limit(
            request.tenant,
            "max_students",
            User.objects.for_tenant(request.tenant).filter(role=User.Role.STUDENT).count(),
        )
        group = a.desired_group
        if group is not None:
            if a.desired_grade_id and group.grade_id != a.desired_grade_id:
                return Response(
                    {"detail": "المجموعة المختارة لا تنتمي إلى الصف المطلوب."}, status=400
                )
            if group.capacity:
                Group.objects.select_for_update().get(pk=group.pk)
                active = Enrollment.objects.for_tenant(request.tenant).filter(
                    group=group, status=Enrollment.Status.ACTIVE
                ).count()
                if active >= group.capacity:
                    return Response(
                        {"detail": "المجموعة المختارة ممتلئة؛ اختر مجموعة أخرى قبل التحويل."},
                        status=status.HTTP_409_CONFLICT,
                    )
        parts = a.student_name.split(" ", 1)
        student = User(
            tenant=request.tenant, role=User.Role.STUDENT,
            first_name=parts[0], last_name=parts[1] if len(parts) > 1 else "",
            parent_name=a.guardian_name, parent_phone=a.guardian_phone,
            parent_email=a.guardian_email,
        )
        student.set_unusable_password()
        student.save()

        guardian_phone = normalize_phone(a.guardian_phone)
        guardian_email = (a.guardian_email or "").strip().lower()
        identity_q = Q(phone=guardian_phone)
        if guardian_email:
            identity_q |= Q(email__iexact=guardian_email)
        matches = list(User.objects.filter(identity_q).distinct()[:3])
        parent = None
        parent_link_status = "manual_review"
        if len(matches) == 1 and matches[0].tenant_id == request.tenant.id \
                and matches[0].role == User.Role.PARENT and matches[0].is_active:
            parent = matches[0]
            parent_link_status = "linked_existing"
        elif not matches:
            gparts = a.guardian_name.split(" ", 1)
            parent = User(
                tenant=request.tenant, role=User.Role.PARENT,
                first_name=gparts[0],
                last_name=gparts[1] if len(gparts) > 1 else "",
                phone=guardian_phone,
                email=guardian_email or None,
            )
            parent.set_unusable_password()
            parent.save()
            parent_link_status = "created_and_linked"
        if parent is not None:
            ParentChild.objects.get_or_create(
                tenant=request.tenant, parent=parent, student=student,
                defaults={"is_primary": True},
            )

        enrolled = False
        if group is not None:
            Enrollment.objects.create(
                tenant=request.tenant, student=student, group=group,
                academic_year=group.academic_year,
                status=Enrollment.Status.ACTIVE,
            )
            enrolled = True
        a.converted_student = student
        a.reviewed_by = request.user
        a.reviewed_at = timezone.now()
        a.save(update_fields=[
            "converted_student", "reviewed_by", "reviewed_at", "updated_at"
        ])
        log_action(
            actor=request.user, tenant=request.tenant,
            action="admission.converted", obj=a,
            metadata={
                "student_id": str(student.id),
                "enrolled": enrolled,
                "parent_link_status": parent_link_status,
            },
        )
        return Response(
            {
                **_adm_row(a),
                "student_code": student.student_code,
                "enrolled": enrolled,
                "parent_link_status": parent_link_status,
                "parent_id": str(parent.id) if parent is not None else None,
            },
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

    @transaction.atomic
    def post(self, request):
        Tenant.objects.select_for_update().get(pk=request.tenant.pk)
        from apps.tenants.permissions import user_can
        if request.user.role == "TEACHER" and not user_can(request.user, "teachers_can_create_questions"):
            return Response({"detail": "إنشاء الأسئلة غير مسموح لك حسب إعدادات المؤسسة."}, status=403)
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
        from apps.tenants.permissions import user_can
        if request.user.role == "TEACHER" and not user_can(request.user, "teachers_can_create_questions"):
            return Response({"detail": "إنشاء الأسئلة غير مسموح لك حسب إعدادات المؤسسة."}, status=403)
        bank = get_object_or_404(
            QuestionBank.objects.for_tenant(request.tenant), pk=request.data.get("bank_id")
        )
        if request.user.role == "TEACHER":
            from apps.people.models import TeacherAssignment

            pairs = set(
                TeacherAssignment.objects.for_tenant(request.tenant)
                .filter(teacher=request.user)
                .values_list("course__subject_id", "course__grade_id")
            )
            if bank.created_by_id != request.user.id and (
                bank.subject_id, bank.grade_id
            ) not in pairs:
                return Response(
                    {"detail": "يمكنك الاعتماد في بنوك موادك وصفوفك فقط."}, status=403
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
