"""Single source of truth for how an attempt's result reads.

Every surface (student result, parent portal, teacher analytics,
dashboard, reports) must agree on three things:

- ``percentage`` — the FINAL percentage, or ``None`` while grading is
  not finished. A SUBMITTED attempt may already carry a partial
  auto-graded ``score`` (e.g. every MCQ correct, one essay pending);
  showing that as "١٠٠٪ — غير مصححة" is the contradiction this module
  exists to prevent.
- ``is_passed`` — True/False only when grading is finished AND the
  assessment defines a passing threshold. ``None`` therefore means
  "no pass/fail verdict", which is NOT the same as "not graded yet":
  a GRADED attempt on an exam without ``passing_score`` has
  ``is_passed=None`` and ``grading_state="GRADED"``. Pass rates must
  use only attempts whose ``is_passed`` is not None as denominator,
  otherwise such exams report a fake ٠٪ pass rate.
- ``grading_state`` — one of IN_PROGRESS / AWAITING_GRADING / GRADED /
  EXPIRED / VOIDED, so clients never infer grading from ``is_passed``.

Completed = GRADED or EXPIRED (an expired attempt that was auto-graded
on expiry carries a score; one that could not be graded has
``score=None`` and therefore ``percentage=None``).
"""

# Statuses that consume one of the student's allowed attempts.
# VOIDED deliberately does not: it is the staff escape hatch for a
# technical failure and must not eat a retry.
CONSUMED_ATTEMPT_STATUSES = ("IN_PROGRESS", "SUBMITTED", "GRADED", "EXPIRED")

COMPLETED_ATTEMPT_STATUSES = ("GRADED", "EXPIRED")

_GRADING_STATE_BY_STATUS = {
    "IN_PROGRESS": "IN_PROGRESS",
    "SUBMITTED": "AWAITING_GRADING",
    "GRADED": "GRADED",
    "EXPIRED": "EXPIRED",
    "VOIDED": "VOIDED",
}


def grading_state(attempt) -> str:
    return _GRADING_STATE_BY_STATUS.get(attempt.status, attempt.status)


def result_percentage(attempt):
    """Final percentage (0-100, 2dp) or None when not final yet."""
    if attempt.status not in COMPLETED_ATTEMPT_STATUSES:
        return None
    if attempt.score is None or not attempt.max_score:
        return None
    return round(float(attempt.score) / float(attempt.max_score) * 100.0, 2)


def result_is_passed(attempt):
    """Pass/fail verdict, or None when there is none to give."""
    percentage = result_percentage(attempt)
    if percentage is None:
        return None
    passing = attempt.assessment.passing_score
    if passing is None:
        return None
    return percentage >= float(passing)


def attempt_result(attempt) -> dict:
    return {
        "percentage": result_percentage(attempt),
        "is_passed": result_is_passed(attempt),
        "grading_state": grading_state(attempt),
    }


def attempt_status_counts(attempts_qs) -> dict:
    """Mutually exclusive attempt buckets that sum to the total.

    ``completed`` is GRADED + EXPIRED; ``awaiting_grading`` is SUBMITTED
    only (it is not also counted inside ``completed`` — that double
    count is what made report buckets sum to more than the total).
    """
    from django.db.models import Count, Q

    row = attempts_qs.aggregate(
        total=Count("id"),
        in_progress=Count("id", filter=Q(status="IN_PROGRESS")),
        awaiting_grading=Count("id", filter=Q(status="SUBMITTED")),
        completed=Count("id", filter=Q(status__in=COMPLETED_ATTEMPT_STATUSES)),
        voided=Count("id", filter=Q(status="VOIDED")),
    )
    return {key: row[key] or 0 for key in row}
