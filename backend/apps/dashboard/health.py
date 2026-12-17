"""One-glance school health summary for the principal (OWNER/ADMIN).

Score 0-100 = weighted mean of the parts that have data:
  attendance rate (40%), exam average (30%), share of students NOT flagged at risk,
  scaled so 50% flagged = 0 (30%). Parts without data are left out and the rest
  are re-weighted, so a new school is never punished for missing data.
"""

from .risk import at_risk_students
from .services import admin_reports

WEIGHTS = {"attendance": 0.4, "exams": 0.3, "risk": 0.3}


def _label(score):
    if score is None:
        return "لا توجد بيانات كافية"
    if score >= 80:
        return "ممتاز"
    if score >= 65:
        return "جيد"
    if score >= 50:
        return "يحتاج تحسين"
    return "حرج"


def school_health(tenant, days: int = 30) -> dict:
    rep = admin_reports(tenant, days=days)
    risk = at_risk_students(tenant, days=days, limit=500)
    total = risk["total_students"]
    flagged = risk.get("high_count", 0) + risk.get("medium_count", 0)
    flagged_pct = round(100.0 * flagged / total, 1) if total else None

    parts = {
        "attendance": rep["attendance"]["overall_rate"],
        "exams": rep["exams"]["avg_score_pct"],
        "risk": max(0.0, 100.0 - 2 * flagged_pct) if flagged_pct is not None else None,
    }
    used = {k: v for k, v in parts.items() if v is not None}
    wsum = sum(WEIGHTS[k] for k in used)
    score = round(sum(WEIGHTS[k] * v for k, v in used.items()) / wsum, 1) if used else None

    notes = []
    if rep["attendance"]["overall_rate"] is not None and rep["attendance"]["overall_rate"] < 80:
        notes.append("نسبة الحضور أقل من 80%")
    if risk.get("high_count"):
        notes.append(f"{risk['high_count']} طالب في خطر مرتفع")
    elif flagged:
        notes.append(f"{flagged} طالب يحتاجون متابعة")
    if rep["exams"]["pending_grading"]:
        notes.append(f"{rep['exams']['pending_grading']} محاولة بانتظار التصحيح")
    if rep["teachers"]["inactive"]:
        notes.append(f"{rep['teachers']['inactive']} معلم بلا نشاط في الفترة")

    return {
        "days": days,
        "score": score,
        "label": _label(score),
        "attendance_rate": rep["attendance"]["overall_rate"],
        "exam_avg": rep["exams"]["avg_score_pct"],
        "students_total": total,
        "students_flagged": flagged,
        "flagged_pct": flagged_pct,
        "pending_grading": rep["exams"]["pending_grading"],
        "inactive_teachers": rep["teachers"]["inactive"],
        "notes": notes,
    }


def parent_gaps(tenant, limit: int = 100) -> dict:
    """Students with no linked parent, and parent accounts with no linked child."""
    from apps.accounts.models import ParentChild, User
    from apps.people.models import Enrollment

    linked_students = ParentChild.objects.filter(tenant=tenant).values("student_id")
    linked_parents = ParentChild.objects.filter(tenant=tenant).values("parent_id")
    students = list(
        Enrollment.objects.for_tenant(tenant)
        .filter(status=Enrollment.Status.ACTIVE)
        .exclude(student_id__in=linked_students)
        .values("student_id", "student__first_name", "student__last_name", "group__name")
        .order_by("student__first_name")
    )
    parents = list(
        User.objects.filter(tenant=tenant, role="PARENT", is_active=True)
        .exclude(id__in=linked_parents)
        .values("id", "first_name", "last_name", "email")
    )
    return {
        "students_without_parent_count": len(students),
        "students_without_parent": [
            {
                "student_id": str(s["student_id"]),
                "name": " ".join(
                    x for x in (s["student__first_name"], s["student__last_name"]) if x
                ),
                "group_name": s["group__name"],
            }
            for s in students[:limit]
        ],
        "parents_without_child": [
            {
                "parent_id": str(p["id"]),
                "name": " ".join(x for x in (p["first_name"], p["last_name"]) if x),
                "email": p["email"],
            }
            for p in parents[:limit]
        ],
    }
