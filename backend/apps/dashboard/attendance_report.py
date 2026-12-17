"""Per-student attendance report over a period (OWNER/ADMIN: school, TEACHER: own scope)."""

from datetime import timedelta
from io import BytesIO

from django.db.models import Count, Q
from django.utils import timezone

from apps.attendance.models import AttendanceRecord

from .export import _sheet
from .risk import teacher_scope_enrollments


def attendance_report(
    tenant, days: int, teacher=None, page: int | None = None, page_size: int = 50
) -> dict:
    since = timezone.localdate() - timedelta(days=days)
    recs = AttendanceRecord.objects.filter(tenant=tenant, session__date__gte=since)
    if teacher is not None:
        ids = teacher_scope_enrollments(tenant, teacher).values("student_id")
        recs = recs.filter(student_id__in=ids)
    rows = (
        recs.values(
            "student_id",
            "student__first_name",
            "student__last_name",
            "session__group__name",
        )
        .annotate(
            present=Count("id", filter=Q(status="PRESENT")),
            late=Count("id", filter=Q(status="LATE")),
            absent=Count("id", filter=Q(status="ABSENT")),
            excused=Count("id", filter=Q(status="EXCUSED")),
            total=Count("id"),
        )
        .order_by("session__group__name", "student__first_name", "student__last_name")
    )
    out = []
    for r in rows:
        total = (r["total"] or 0) - r[
            "excused"
        ]  # excused sessions do not count against the student
        attended = r["present"] + r["late"]
        out.append(
            {
                "student_id": str(r["student_id"]),
                "student": f"{r['student__first_name']} {r['student__last_name']}".strip(),
                "group": r["session__group__name"],
                "present": r["present"],
                "late": r["late"],
                "absent": r["absent"],
                "excused": r["excused"],
                "sessions": total,
                "rate": round(100 * attended / total, 1) if total else None,
            }
        )
    rated = [x["rate"] for x in out if x["rate"] is not None]
    total = len(out)
    if page is not None:
        page_size = max(1, min(page_size, 200))
        pages = max(1, -(-total // page_size))
        page = max(1, min(page, pages))
        out = out[(page - 1) * page_size : page * page_size]
    return {
        "days": days,
        "total": total,
        "page": page,
        "students": out,
        "average_rate": round(sum(rated) / len(rated), 1) if rated else None,
    }


def attendance_report_xlsx(tenant, days: int, teacher=None) -> bytes:
    from openpyxl import Workbook

    rep = attendance_report(tenant, days, teacher)
    wb = Workbook()
    _sheet(
        wb,
        "الحضور",
        ["الطالب", "المجموعة", "حاضر", "متأخر", "غائب", "بعذر", "عدد الحصص", "نسبة الحضور %"],
        [
            [
                x["student"],
                x["group"],
                x["present"],
                x["late"],
                x["absent"],
                x["excused"],
                x["sessions"],
                x["rate"],
            ]
            for x in rep["students"]
        ],
        first=True,
    )
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()
