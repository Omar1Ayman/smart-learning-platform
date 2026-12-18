"""Principal report as a PDF (Arabic, right-to-left). OWNER/ADMIN."""

import re
from datetime import date
from functools import lru_cache
from io import BytesIO
from pathlib import Path

import arabic_reshaper
from bidi.algorithm import get_display
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .health import school_health
from .risk import at_risk_students
from .services import admin_reports

FONTS = Path(__file__).parent / "fonts"
_reshaper = arabic_reshaper.ArabicReshaper()


_FONT_URLS = {
    "NotoNaskhArabic-Regular.ttf": "https://github.com/google/fonts/raw/main/ofl/notonaskharabic/NotoNaskhArabic%5Bwght%5D.ttf",
    "NotoNaskhArabic-Bold.ttf": "https://github.com/google/fonts/raw/main/ofl/notonaskharabic/NotoNaskhArabic%5Bwght%5D.ttf",
    "DejaVuSans.ttf": "https://raw.githubusercontent.com/googlefonts/noto-fonts/main/hinted/ttf/NotoSans/NotoSans-Regular.ttf",
}


def _font_path(name: str) -> str:
    """Bundled font if present; otherwise download once to /tmp (serverless-safe)."""
    local = FONTS / name
    if local.exists():
        return str(local)
    import tempfile
    import urllib.request

    cached = Path(tempfile.gettempdir()) / name
    if not cached.exists():
        urllib.request.urlretrieve(_FONT_URLS[name], cached)  # noqa: S310
    return str(cached)


@lru_cache(maxsize=1)
def _register():
    pdfmetrics.registerFont(TTFont("Naskh", _font_path("NotoNaskhArabic-Regular.ttf")))
    pdfmetrics.registerFont(TTFont("DejaVu", _font_path("DejaVuSans.ttf")))
    pdfmetrics.registerFont(TTFont("Naskh-Bold", _font_path("NotoNaskhArabic-Bold.ttf")))


_PUNCT = re.compile(r"([%()\-.])")


def _punct(markup: str) -> str:
    """Noto Naskh has no glyph for % ( ) - so draw those with DejaVu."""
    return _PUNCT.sub(r'<font name="DejaVu">\1</font>', markup)


def ar(text) -> str:
    """Shape and reorder text so it renders correctly right-to-left."""
    if text is None or text == "":
        return "—"
    return get_display(_reshaper.reshape(str(text)))


def _esc(text) -> str:
    return _punct(ar(text).replace("&", "&amp;").replace("<", "&lt;"))


def _fmt(v, suffix=""):
    return "—" if v is None else f"{v}{suffix}"


def principal_report_pdf(tenant, days: int) -> bytes:
    _register()
    rep = admin_reports(tenant, days=days)
    risk = at_risk_students(tenant, days=days, limit=30)
    health = school_health(tenant, days=days)

    title = ParagraphStyle("t", fontName="Naskh-Bold", fontSize=18, alignment=2, leading=26)
    h2 = ParagraphStyle(
        "h", fontName="Naskh-Bold", fontSize=13, alignment=2, leading=20, spaceBefore=12
    )
    body = ParagraphStyle("b", fontName="Naskh", fontSize=10, alignment=2, leading=16)

    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=1.6 * cm,
        rightMargin=1.6 * cm,
        topMargin=1.6 * cm,
        bottomMargin=1.6 * cm,
    )
    story = [
        Paragraph(_esc(f"تقرير المدير: {tenant.name}"), title),
        Paragraph(_esc(f"الفترة: آخر {days} يومًا"), body),
        Paragraph(_punct(date.today().strftime("%Y-%m-%d")), body),
        Spacer(1, 8),
        Paragraph(_esc(f"صحة المدرسة: {_fmt(health['score'])} ({health['label']})"), h2),
    ]

    def table(rows, widths):
        def cell(c):
            # A list is one pre-split line per item: wrapping shaped RTL text
            # would reorder the lines, so long values are split by the caller.
            if isinstance(c, list):
                return Paragraph("<br/>".join(_esc(x) for x in c), body)
            return Paragraph(_esc(c), body)

        t = Table([[cell(c) for c in r] for r in rows], colWidths=widths, repeatRows=1)
        t.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E5E7EB")),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#9CA3AF")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
            )
        )
        return t

    W = A4[0] - 3.2 * cm

    # Columns are listed right-to-left: first logical column sits at the right edge.
    def rtl(rows):
        return [list(reversed(r)) for r in rows]

    ex = rep["exams"]
    story.append(
        table(
            rtl(
                [
                    ["المؤشر", "القيمة"],
                    ["نسبة الحضور", _fmt(rep["attendance"]["overall_rate"], "%")],
                    ["متوسط الدرجات", _fmt(ex["avg_score_pct"], "%")],
                    [
                        "طلاب يحتاجون متابعة",
                        f"{health['students_flagged']} من {health['students_total']}",
                    ],
                    ["بانتظار التصحيح", ex["pending_grading"]],
                    ["معلمون بلا نشاط", rep["teachers"]["inactive"]],
                ]
            ),
            [W * 0.4, W * 0.6],
        )
    )

    story.append(Paragraph(_esc("طلاب يحتاجون متابعة"), h2))
    if risk["students"]:
        rows = [["الطالب", "المجموعة", "المستوى", "الأسباب"]] + [
            [
                s["name"],
                s["group_name"],
                "خطر مرتفع" if s["level"] == "HIGH" else "يحتاج انتباه",
                list(s["reasons"]),
            ]
            for s in risk["students"]
        ]
        story.append(table(rtl(rows), [W * 0.54, W * 0.14, W * 0.14, W * 0.18]))
    else:
        story.append(Paragraph(_esc("لا يوجد طلاب في دائرة الخطر حاليًا."), body))

    story.append(Paragraph(_esc("الحضور حسب المجموعة"), h2))
    groups = rep["attendance"]["by_group"]
    if groups:
        rows = [["المجموعة", "الحصص", "الحضور"]] + [
            [g["group_name"], g["total_sessions"], _fmt(g["avg_present_pct"], "%")] for g in groups
        ]
        story.append(table(rtl(rows), [W * 0.2, W * 0.2, W * 0.6]))
    else:
        story.append(Paragraph(_esc("لا توجد بيانات حضور."), body))

    doc.build(story)
    return buf.getvalue()
