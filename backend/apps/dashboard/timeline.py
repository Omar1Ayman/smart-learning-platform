"""Per-student progress timeline: weekly attendance and exam trend plus recent events."""

from datetime import timedelta

from django.utils import timezone

from apps.attendance.models import AttendanceRecord
from apps.exam_engine.models import ExamAttempt

WEEKS = 12


def student_timeline(tenant, student, *, weeks: int = WEEKS) -> dict:
    today = timezone.localdate()
    # Weeks start on the day `weeks*7-1` days ago, so the last bucket ends today.
    start = today - timedelta(days=weeks * 7 - 1)
    buckets = [
        {
            "week_start": (start + timedelta(days=7 * i)).isoformat(),
            "att_total": 0,
            "att_ok": 0,
            "exam_sum": 0.0,
            "exam_n": 0,
        }
        for i in range(weeks)
    ]

    def idx(d):
        i = (d - start).days // 7
        return i if 0 <= i < weeks else None

    records = list(
        AttendanceRecord.objects.for_tenant(tenant)
        .filter(student=student, session__status="CLOSED", session__date__gte=start)
        .select_related("session__group")
        .order_by("-session__date")
    )
    events = []
    for r in records:
        i = idx(r.session.date)
        if i is None:
            continue
        if r.status != "EXCUSED":  # canonical rate excludes excused
            buckets[i]["att_total"] += 1
        if r.status in ("PRESENT", "LATE"):
            buckets[i]["att_ok"] += 1
        else:
            events.append(
                {
                    "date": r.session.date.isoformat(),
                    "kind": "ABSENT" if r.status == "ABSENT" else r.status,
                    "label": f"غياب عن حصة {r.session.group.name}"
                    if r.status == "ABSENT"
                    else "حصة غير حاضرة",
                }
            )
        if r.status == "LATE":
            events.append(
                {"date": r.session.date.isoformat(), "kind": "LATE", "label": "تأخر عن الحصة"}
            )

    attempts = list(
        ExamAttempt.objects.for_tenant(tenant)
        .filter(student=student, status="GRADED", submitted_at__date__gte=start)
        .select_related("assessment")
        .order_by("-submitted_at")
    )
    for a in attempts:
        d = timezone.localtime(a.submitted_at).date()
        i = idx(d)
        pct = round(float(a.percentage), 1)
        if i is not None:
            buckets[i]["exam_sum"] += pct
            buckets[i]["exam_n"] += 1
        events.append(
            {
                "date": d.isoformat(),
                "kind": "EXAM",
                "label": f"{a.assessment.title}: {pct}%"
                + (" (راسب)" if a.is_passed is False else ""),
            }
        )

    weeks_out = [
        {
            "week_start": b["week_start"],
            "attendance_pct": round(100.0 * b["att_ok"] / b["att_total"], 1)
            if b["att_total"]
            else None,
            "sessions": b["att_total"],
            "exam_avg": round(b["exam_sum"] / b["exam_n"], 1) if b["exam_n"] else None,
            "exams": b["exam_n"],
        }
        for b in buckets
    ]
    events.sort(key=lambda e: e["date"], reverse=True)
    return {"weeks": weeks_out, "events": events[:20]}
