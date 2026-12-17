"""Auto-generated progress summary for one student (rule-based Arabic text, no AI service).

Compares the last 4 weeks with the 4 weeks before them for attendance and exam average, adds
weak topics, and ends with one suggested next step. It is a DRAFT for a teacher to read and
edit; nothing is sent anywhere. Thresholds are estimates."""

from .services import student_weak_areas
from .timeline import student_timeline

RECENT = 4


def _avg(rows, key, weight):
    num = sum((r[key] or 0) * r[weight] for r in rows if r[key] is not None)
    den = sum(r[weight] for r in rows if r[key] is not None)
    return round(num / den, 1) if den else None


MIN_SAMPLE = 3  # sessions/exams needed in BOTH periods before we call a trend


def _count(rows, weight):
    return sum(r[weight] for r in rows)


def _trend(now, before, n_now=MIN_SAMPLE, n_before=MIN_SAMPLE):
    if now is None or before is None or n_now < MIN_SAMPLE or n_before < MIN_SAMPLE:
        return "unknown"
    d = now - before
    if abs(d) < 5:
        return "flat"
    return "up" if d > 0 else "down"


def progress_summary(tenant, student) -> dict:
    tl = student_timeline(tenant, student, weeks=RECENT * 2)
    prev, cur = tl["weeks"][:RECENT], tl["weeks"][RECENT:]
    att_now, att_prev = (
        _avg(cur, "attendance_pct", "sessions"),
        _avg(prev, "attendance_pct", "sessions"),
    )
    ex_now, ex_prev = _avg(cur, "exam_avg", "exams"), _avg(prev, "exam_avg", "exams")
    weak = [a for a in student_weak_areas(tenant, student, days=60)["areas"] if a["weak"]][:3]
    name = f"{student.first_name} {student.last_name}".strip() or "الطالب"

    points = []
    t_att = _trend(att_now, att_prev, _count(cur, "sessions"), _count(prev, "sessions"))
    if att_now is None:
        points.append("لا توجد حصص حضور مسجلة خلال آخر 4 أسابيع.")
    else:
        word = {"up": "تحسّن", "down": "تراجع", "flat": "ثابت تقريبًا", "unknown": ""}[t_att]
        points.append(
            f"الحضور آخر 4 أسابيع {att_now}%" + (f" ({word} عن الفترة السابقة)." if word else ".")
        )
    t_ex = _trend(ex_now, ex_prev, _count(cur, "exams"), _count(prev, "exams"))
    if ex_now is None:
        points.append("لا توجد نتائج امتحانات مصحَّحة خلال آخر 4 أسابيع.")
    else:
        word = {"up": "تحسّن", "down": "تراجع", "flat": "ثابت تقريبًا", "unknown": ""}[t_ex]
        points.append(
            f"متوسط الامتحانات {ex_now}%" + (f" ({word} عن الفترة السابقة)." if word else ".")
        )
    if weak:
        points.append(
            "مواضع تحتاج دعمًا: "
            + "، ".join(f"{a['bank_name']} ({round(a['accuracy'])}%)" for a in weak)
            + "."
        )

    steps = []
    if att_now is not None and att_now < 75:
        steps.append("نقترح التواصل مع ولي الأمر بخصوص انتظام الحضور.")
    if t_ex == "down" or (ex_now is not None and ex_now < 60):
        steps.append(
            "نقترح جلسة مراجعة قصيرة"
            + (f" على {weak[0]['bank_name']}." if weak else " وتحديد المواضع الضعيفة.")
        )
    if not steps:
        if t_att == "up" or t_ex == "up":
            steps.append("أداء في تحسّن، يُستحسن تشجيعه والاستمرار على نفس الوتيرة.")
        else:
            steps.append("لا توجد ملاحظات عاجلة. نستمر في المتابعة.")
    step = " ".join(steps)
    points.append(step)
    return {
        "student_id": str(student.id),
        "student": name,
        "attendance_now": att_now,
        "attendance_before": att_prev,
        "exam_now": ex_now,
        "exam_before": ex_prev,
        "weak_topics": [a["bank_name"] for a in weak],
        "text": f"ملخص تقدّم {name} (آخر 4 أسابيع):\n- " + "\n- ".join(points),
        "draft": True,
    }
