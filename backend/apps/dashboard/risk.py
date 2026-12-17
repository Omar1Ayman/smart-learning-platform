"""Early-warning list of at-risk students (OWNER/ADMIN view).

Transparent, rule-based scoring so a school can explain every flag:
  attendance (closed sessions, window): <60% +3, <75% +2, <85% +1 (needs >=3 sessions)
  exam average (graded, window):         <50% +3, <60% +2          (needs >=1 exam)
  exam trend: average fell >=15 points vs the previous window       +2
  failed exams in window: 2 or more                                 +1
Level: score >=4 HIGH, 2-3 MEDIUM, below 2 not listed.
"""

from datetime import timedelta

from django.db.models import Avg, Case, Count, Exists, F, FloatField, OuterRef, Q, When
from django.utils import timezone

from apps.accounts.models import ParentChild
from apps.attendance.models import AttendanceRecord
from apps.exam_engine.models import ExamAttempt
from apps.people.models import Enrollment, TeacherAssignment

MIN_SESSIONS = 3


def _pct():
    return Case(
        When(max_score__gt=0, then=F("score") * 100.0 / F("max_score")),
        default=0.0,
        output_field=FloatField(),
    )


def teacher_scope_enrollments(tenant, teacher):
    """Active enrollments in this teacher's scope (queryset)."""
    assignments = TeacherAssignment.objects.for_tenant(tenant).filter(teacher=teacher)
    narrowed = list(assignments.filter(groups__isnull=False).values_list("groups__id", flat=True))
    whole_grade = assignments.filter(
        groups__isnull=True,
        course__grade_id=OuterRef("group__grade_id"),
        course__academic_year_id=OuterRef("group__academic_year_id"),
    )
    return (
        Enrollment.objects.for_tenant(tenant)
        .filter(status=Enrollment.Status.ACTIVE)
        .filter(Q(group_id__in=narrowed) | Q(Exists(whole_grade)))
    )


def teacher_student_ids(tenant, teacher):
    """Ids of students in this teacher's assigned groups / whole-grade courses
    (same scope rule the teacher dashboard uses)."""
    assignments = TeacherAssignment.objects.for_tenant(tenant).filter(teacher=teacher)
    narrowed = list(assignments.filter(groups__isnull=False).values_list("groups__id", flat=True))
    whole_grade = assignments.filter(
        groups__isnull=True,
        course__grade_id=OuterRef("group__grade_id"),
        course__academic_year_id=OuterRef("group__academic_year_id"),
    )
    return set(
        Enrollment.objects.for_tenant(tenant)
        .filter(status=Enrollment.Status.ACTIVE)
        .filter(Q(group_id__in=narrowed) | Q(Exists(whole_grade)))
        .values_list("student_id", flat=True)
    )


def at_risk_students(tenant, *, days: int = 30, limit: int = 50, student_ids=None) -> dict:
    now = timezone.now()
    since = now - timedelta(days=days)
    prev_since = now - timedelta(days=2 * days)

    enrolled_qs = Enrollment.objects.for_tenant(tenant).filter(status=Enrollment.Status.ACTIVE)
    if student_ids is not None:
        enrolled_qs = enrolled_qs.filter(student_id__in=student_ids)
    enrolled = {
        e["student_id"]: e
        for e in enrolled_qs.values(
            "student_id", "student__first_name", "student__last_name", "group__name"
        )
    }
    if not enrolled:
        return {
            "days": days,
            "total_students": 0,
            "high_count": 0,
            "medium_count": 0,
            "students": [],
        }

    att = {
        r["student_id"]: r
        for r in AttendanceRecord.objects.for_tenant(tenant)
        .filter(session__status="CLOSED", session__date__gte=since.date(), student_id__in=enrolled)
        .values("student_id")
        .annotate(
            total=Count("id"),
            ok=Count("id", filter=Q(status__in=["PRESENT", "LATE"])),
            absent=Count("id", filter=Q(status="ABSENT")),
        )
    }
    base = ExamAttempt.objects.for_tenant(tenant).filter(
        status="GRADED", student_id__in=enrolled, submitted_at__gte=prev_since
    )
    cur = {
        r["student_id"]: r
        for r in base.filter(submitted_at__gte=since)
        .values("student_id")
        .annotate(
            avg=Avg(_pct()),
            n=Count("id"),
            failed=Count("id", filter=Q(is_passed=False)),
        )
    }
    prev = {
        r["student_id"]: r["avg"]
        for r in base.filter(submitted_at__lt=since).values("student_id").annotate(avg=Avg(_pct()))
    }

    out = []
    for sid, e in enrolled.items():
        score, reasons = 0, []
        a = att.get(sid)
        if a and a["total"] >= MIN_SESSIONS:
            rate = 100.0 * a["ok"] / a["total"]
            pts = 3 if rate < 60 else 2 if rate < 75 else 1 if rate < 85 else 0
            if pts:
                score += pts
                reasons.append(f"الحضور {round(rate)}% ({a['absent']} غياب)")
        c = cur.get(sid)
        avg = None
        if c:
            avg = round(c["avg"], 1)
            pts = 3 if avg < 50 else 2 if avg < 60 else 0
            if pts:
                score += pts
                reasons.append(f"متوسط الدرجات {avg}%")
            p = prev.get(sid)
            if p is not None and p - c["avg"] >= 15:
                score += 2
                reasons.append(f"تراجع {round(p - c['avg'])} نقطة عن الفترة السابقة")
            if c["failed"] >= 2:
                score += 1
                reasons.append(f"رسوب في {c['failed']} امتحانات")
        if score >= 2:
            out.append(
                {
                    "student_id": str(sid),
                    "name": " ".join(
                        x for x in (e["student__first_name"], e["student__last_name"]) if x
                    ),
                    "group_name": e["group__name"],
                    "score": score,
                    "level": "HIGH" if score >= 4 else "MEDIUM",
                    "avg_percentage": avg,
                    "reasons": reasons,
                }
            )
    out.sort(key=lambda s: (-s["score"], s["name"]))
    return {
        "days": days,
        "total_students": len(enrolled),
        "high_count": sum(1 for s in out if s["level"] == "HIGH"),
        "medium_count": sum(1 for s in out if s["level"] == "MEDIUM"),
        "students": out[:limit],
    }


def parent_notification_draft(tenant, student, risk_row: dict) -> dict:
    """Draft only. Nothing is sent; the staff member reviews and sends it themselves."""
    parents = list(
        ParentChild.objects.filter(tenant=tenant, student=student)
        .select_related("parent")
        .order_by("-is_primary")
    )
    name = student.first_name or "ابنكم"
    reasons = "\n".join(f"- {r}" for r in risk_row["reasons"])
    body = (
        "السلام عليكم ورحمة الله،\n\n"
        f"نود إطلاعكم على بعض الملاحظات بخصوص مستوى {name} في الفترة الأخيرة:\n"
        f"{reasons}\n\n"
        "نتمنى التواصل معنا لنتعاون معًا في دعمه. ويسعدنا ترتيب لقاء في الوقت الذي يناسبكم.\n\n"
        "مع خالص التحية،\nإدارة المدرسة"
    )
    return {
        "sent": False,
        "subject": f"متابعة مستوى {name}",
        "body": body,
        "recipients": [
            {"name": p.parent.first_name, "email": p.parent.email, "relationship": p.relationship}
            for p in parents
        ],
    }
