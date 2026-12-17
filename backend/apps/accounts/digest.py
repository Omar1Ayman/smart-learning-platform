"""Weekly digest for a parent: one block per linked child, last 7 days.

Pure read. Used by the in-app endpoint and the optional management command.
"""

from datetime import timedelta

from django.db.models import Count, Q
from django.utils import timezone

from apps.attendance.models import AttendanceRecord
from apps.dashboard.services import student_weak_areas
from apps.exam_engine.models import ExamAttempt

from .models import ParentChild

DIGEST_DAYS = 7


def parent_weekly_digest(tenant, parent, *, days: int = DIGEST_DAYS) -> dict:
    now = timezone.now()
    since = now - timedelta(days=days)
    links = (
        ParentChild.objects.filter(tenant=tenant, parent=parent)
        .select_related("student")
        .order_by("-is_primary", "student__first_name")
    )
    children = []
    for link in links:
        s = link.student
        att = (
            AttendanceRecord.objects.for_tenant(tenant)
            .filter(student=s, session__status="CLOSED", session__date__gte=since.date())
            .aggregate(
                total=Count("id"),
                present=Count("id", filter=Q(status="PRESENT")),
                late=Count("id", filter=Q(status="LATE")),
                absent=Count("id", filter=Q(status="ABSENT")),
            )
        )
        attempts = list(
            ExamAttempt.objects.for_tenant(tenant)
            .filter(student=s, status="GRADED", submitted_at__gte=since)
            .select_related("assessment")
            .order_by("-submitted_at")[:10]
        )
        exams = [
            {
                "title": a.assessment.title,
                "percentage": round(float(a.percentage), 1),
                "is_passed": a.is_passed,
            }
            for a in attempts
        ]
        weak = [
            {"bank_name": a["bank_name"], "accuracy": a["accuracy"]}
            for a in student_weak_areas(tenant, s, days=90)["areas"]
            if a["weak"]
        ][:3]
        notes = []
        if att["absent"]:
            notes.append(f"غياب {att['absent']} حصة هذا الأسبوع")
        if att["late"]:
            notes.append(f"تأخر {att['late']} مرة هذا الأسبوع")
        for e in exams:
            if e["is_passed"] is False:
                notes.append(f"لم ينجح في: {e['title']}")
        for w in weak:
            notes.append(f"يحتاج مراجعة: {w['bank_name']} ({w['accuracy']}%)")
        children.append(
            {
                "student_id": str(s.id),
                "name": " ".join(x for x in (s.first_name, s.last_name) if x)
                or s.email
                or s.student_code
                or "",
                "attendance": {
                    "sessions": att["total"] or 0,
                    "present": att["present"] or 0,
                    "late": att["late"] or 0,
                    "absent": att["absent"] or 0,
                },
                "exams": exams,
                "weak_areas": weak,
                "attention": notes,
            }
        )
    return {
        "period_days": days,
        "from": since.date().isoformat(),
        "to": now.date().isoformat(),
        "children": children,
    }


def render_digest_text(d: dict) -> str:
    lines = [f"ملخص أسبوعي {d['from']} → {d['to']}"]
    for c in d["children"]:
        a = c["attendance"]
        lines.append(
            f"- {c['name']}: حضور {a['present']}/{a['sessions']}، "
            f"تأخر {a['late']}، غياب {a['absent']}، اختبارات {len(c['exams'])}"
        )
        lines.extend(f"    ! {n}" for n in c["attention"])
    return "\n".join(lines)
