"""Attendance anomaly detection (rule-based, explainable; thresholds are estimates).

Finds, over the last `days` days of CLOSED sessions:
- streak: a student absent in their last 3+ sessions in a row
- weekday: a student absent on the same weekday 3+ times (a pattern, e.g. every Sunday)
- drop: attendance in the last 14 days is 30+ points lower than the 14 days before
- mass_absence: a session whose attendance is 25+ points below its group's average
Excused (EXCUSED) records are ignored."""

from collections import defaultdict
from datetime import timedelta

from django.utils import timezone

from apps.attendance.models import AttendanceRecord

from .risk import teacher_scope_enrollments

WEEKDAYS = ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]
STREAK = 3
WEEKDAY_REPEAT = 3
DROP_POINTS = 30
MASS_POINTS = 25
MIN_SESSIONS = 4


def _pct(att, total):
    return 100 * att / total if total else None


def attendance_anomalies(tenant, days: int = 60, teacher=None, limit: int = 100) -> dict:
    since = timezone.localdate() - timedelta(days=days)
    qs = AttendanceRecord.objects.filter(
        tenant=tenant, session__date__gte=since, session__status="CLOSED"
    ).exclude(status="EXCUSED")
    if teacher is not None:
        qs = qs.filter(
            student_id__in=teacher_scope_enrollments(tenant, teacher).values("student_id")
        )
    rows = qs.values_list(
        "student_id", "student__first_name", "student__last_name", "session_id",
        "session__date", "session__group__name", "status",
    )  # fmt: skip
    by_student = defaultdict(list)
    by_session = defaultdict(list)
    names, gname = {}, {}
    for sid, fn, ln, sess, d, gn, st in rows:
        present = st in ("PRESENT", "LATE")
        by_student[sid].append((d, present))
        by_session[(sess, d, gn)].append(present)
        names[sid] = f"{fn} {ln}".strip()
        gname[sid] = gn
    out = []
    mid = timezone.localdate() - timedelta(days=14)
    for sid, recs in by_student.items():
        recs.sort()
        if len(recs) < MIN_SESSIONS:
            continue
        streak = 0
        for _d, p in reversed(recs):
            if p:
                break
            streak += 1
        if streak >= STREAK:
            out.append({"type": "streak", "severity": "HIGH", "student_id": str(sid),
                        "student": names[sid], "group": gname[sid],
                        "detail": f"غاب آخر {streak} حصص متتالية."})  # fmt: skip
        wd = defaultdict(int)
        for d, p in recs:
            if not p:
                wd[d.weekday()] += 1
        for w, n in wd.items():
            if n >= WEEKDAY_REPEAT:
                out.append({"type": "weekday", "severity": "MEDIUM", "student_id": str(sid),
                            "student": names[sid], "group": gname[sid],
                            "detail": f"غاب {n} مرات يوم {WEEKDAYS[w]}."})  # fmt: skip
        recent = [p for d, p in recs if d >= mid]
        prior = [p for d, p in recs if d < mid]
        if len(recent) >= 3 and len(prior) >= 3:
            drop = _pct(sum(prior), len(prior)) - _pct(sum(recent), len(recent))
            if drop >= DROP_POINTS:
                out.append({"type": "drop", "severity": "MEDIUM", "student_id": str(sid),
                            "student": names[sid], "group": gname[sid],
                            "detail": f"انخفض حضوره {round(drop)} نقطة آخر أسبوعين."})  # fmt: skip
    if teacher is None:
        group_rates = defaultdict(list)
        for (_s, _d, gn), ps in by_session.items():
            group_rates[gn].append(_pct(sum(ps), len(ps)))
        for (_s, d, gn), ps in by_session.items():
            rates = group_rates[gn]
            if len(rates) < MIN_SESSIONS or len(ps) < 3:
                continue
            avg = sum(rates) / len(rates)
            r = _pct(sum(ps), len(ps))
            if avg - r >= MASS_POINTS:
                out.append({"type": "mass_absence", "severity": "HIGH", "group": gn, "student": None,
                            "detail": f"حضور حصة {d} كان {round(r)}% مقابل متوسط {round(avg)}%."})  # fmt: skip
    order = {"HIGH": 0, "MEDIUM": 1}
    out.sort(key=lambda x: (order[x["severity"]], x["type"]))
    return {"days": days, "count": len(out), "items": out[:limit]}
