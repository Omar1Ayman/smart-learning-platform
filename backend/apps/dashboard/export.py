"""Principal report as an Excel workbook (OWNER/ADMIN)."""

from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from .risk import at_risk_students
from .services import admin_reports

_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r", "|", "%")


def _cell(v):
    """Neutralise spreadsheet formula injection in user-controlled text."""
    if isinstance(v, str) and v.lstrip(" \t\r\n")[:1] in _FORMULA_PREFIXES:
        return "'" + v
    return v


def _sheet(wb, title, headers, rows, first=False):
    ws = wb.active if first else wb.create_sheet()
    ws.title = title
    ws.sheet_view.rightToLeft = True
    ws.append(headers)
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="1F2B4F")
        c.alignment = Alignment(horizontal="center")
    for r in rows:
        ws.append([_cell(x) for x in r])
    for i, h in enumerate(headers, 1):
        width = max([len(str(h))] + [len(str(r[i - 1])) for r in rows[:200]]) + 3
        ws.column_dimensions[get_column_letter(i)].width = min(width, 50)
    ws.freeze_panes = "A2"
    return ws


def principal_report_xlsx(tenant, days: int) -> bytes:
    rep = admin_reports(tenant, days=days)
    risk = at_risk_students(tenant, days=days, limit=500)
    wb = Workbook()

    ex = rep["exams"]
    _sheet(
        wb,
        "ملخص",
        ["المؤشر", "القيمة"],
        [
            ["الفترة (أيام)", days],
            ["نسبة الحضور %", rep["attendance"]["overall_rate"]],
            ["عدد الطلاب", risk["total_students"]],
            ["طلاب خطر مرتفع", risk["high_count"]],
            ["طلاب يحتاجون انتباه", risk["medium_count"]],
            ["محاولات الامتحانات", ex["total_attempts"]],
            ["متوسط الدرجات %", ex["avg_score_pct"]],
            ["بانتظار التصحيح", ex["pending_grading"]],
            ["معلمون نشطون", rep["teachers"]["active"]],
            ["معلمون غير نشطين", rep["teachers"]["inactive"]],
        ],
        first=True,
    )
    _sheet(
        wb,
        "طلاب يحتاجون متابعة",
        ["الطالب", "المجموعة", "المستوى", "الدرجة", "متوسط الدرجات %", "الأسباب"],
        [
            [
                s["name"],
                s["group_name"],
                "خطر مرتفع" if s["level"] == "HIGH" else "يحتاج انتباه",
                s["score"],
                s["avg_percentage"],
                " | ".join(s["reasons"]),
            ]
            for s in risk["students"]
        ],
    )
    _sheet(
        wb,
        "الحضور حسب المجموعة",
        ["المجموعة", "الحصص", "الحضور %"],
        [
            [g["group_name"], g["total_sessions"], g["avg_present_pct"]]
            for g in rep["attendance"]["by_group"]
        ],
    )
    _sheet(
        wb,
        "نشاط المعلمين",
        ["المعلم", "امتحانات", "محتوى", "حصص", "تصحيح معلق", "النشاط"],
        [
            [
                t["name"],
                t["assessments_created"],
                t["content_uploaded"],
                t["sessions_taught"],
                t["grading_pending"],
                t["activity"],
            ]
            for t in rep["teachers"]["by_teacher"]
        ],
    )
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()
