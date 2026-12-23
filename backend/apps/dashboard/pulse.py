"""Teacher "class pulse": one row per group the teacher teaches."""

from datetime import timedelta

from django.db.models import Avg, Case, Count, F, FloatField, Q, When
from django.utils import timezone

from apps.attendance.models import AttendanceRecord
from apps.exam_engine.models import ExamAttempt

from .risk import at_risk_students, teacher_scope_enrollments


def class_pulse(tenant, teacher, *, days: int = 14) -> dict:
    since = timezone.now() - timedelta(days=days)
    enr = list(
        teacher_scope_enrollments(tenant, teacher).values("student_id", "group_id", "group__name")
    )
    groups: dict = {}
    for e in enr:
        g = groups.setdefault(
            e["group_id"],
            {"group_id": str(e["group_id"]), "group_name": e["group__name"], "students": set()},
        )
        g["students"].add(e["student_id"])
    if not groups:
        return {"days": days, "groups": []}

    all_ids = {sid for g in groups.values() for sid in g["students"]}
    att = {
        r["session__group_id"]: r
        for r in AttendanceRecord.objects.for_tenant(tenant)
        .filter(
            session__status="CLOSED", session__date__gte=since.date(), session__group_id__in=groups
        )
        .values("session__group_id")
        .annotate(total=Count("id", filter=~Q(status="EXCUSED")), ok=Count("id", filter=Q(status__in=["PRESENT", "LATE"])))
    }
    pct = Case(
        When(max_score__gt=0, then=F("score") * 100.0 / F("max_score")),
        default=0.0,
        output_field=FloatField(),
    )
    attempts = list(
        ExamAttempt.objects.for_tenant(tenant)
        .filter(status="GRADED", student_id__in=all_ids, submitted_at__gte=since)
        .values("student_id")
        .annotate(avg=Avg(pct))
    )
    avg_by_student = {a["student_id"]: a["avg"] for a in attempts}
    flagged = {
        r["student_id"]: r
        for r in at_risk_students(tenant, days=30, student_ids=all_ids, limit=10000)["students"]
    }

    out = []
    for gid, g in groups.items():
        a = att.get(gid)
        vals = [avg_by_student[s] for s in g["students"] if s in avg_by_student]
        out.append(
            {
                "group_id": g["group_id"],
                "group_name": g["group_name"],
                "students": len(g["students"]),
                "attendance_pct": round(100.0 * a["ok"] / a["total"], 1)
                if a and a["total"]
                else None,
                "exam_avg": round(sum(vals) / len(vals), 1) if vals else None,
                "flagged": sum(1 for s in g["students"] if str(s) in flagged),
            }
        )
    out.sort(key=lambda r: (-r["flagged"], r["group_name"]))
    return {"days": days, "groups": out}
