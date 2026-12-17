"""Regression tests for bugs found by living the full exam journey
against the live API on 2026-12-17 (TEST-EXAM tenant: all 4 question
types, points_override, retake, timer expiry, cross-tenant probes).

Each test names the lived failure it pins down.
"""

from decimal import Decimal

import pytest
from django.utils import timezone

from apps.assessments.models import AssessmentQuestion, AssessmentTarget
from apps.questions.models import Question

from .conftest import login_as
from .factories import (
    AssessmentFactory,
    EnrollmentFactory,
    GroupFactory,
    QuestionBankFactory,
    QuestionFactory,
    StudentUserFactory,
    TeacherUserFactory,
)

pytestmark = pytest.mark.django_db


def _setup(passing_score="75.00", max_attempts=2):
    """MCQ(2) + SHORT(3) + ESSAY(question 5, override 4) = max 9."""
    group = GroupFactory()
    tenant = group.tenant
    student = StudentUserFactory(tenant=tenant)
    teacher = TeacherUserFactory(tenant=tenant)
    EnrollmentFactory(
        tenant=tenant, student=student, group=group, academic_year=group.academic_year
    )
    assessment = AssessmentFactory(
        tenant=tenant,
        status="PUBLISHED",
        duration_minutes=30,
        max_attempts=max_attempts,
        passing_score=Decimal(passing_score),
        created_by=teacher,
    )
    AssessmentTarget.objects.create(
        tenant=tenant, assessment=assessment, target_type="GROUP", group=group
    )
    bank = QuestionBankFactory(tenant=tenant)
    mcq = QuestionFactory(
        bank=bank, tenant=tenant, question_type=Question.QuestionType.MCQ,
        points="2.00", approved=True, created_by=teacher,
    )
    correct = mcq.options.create(tenant=tenant, text="4", is_correct=True, order=1)
    mcq.options.create(tenant=tenant, text="3", is_correct=False, order=2)
    short = QuestionFactory(
        bank=bank, tenant=tenant, question_type=Question.QuestionType.SHORT_ANSWER,
        points="3.00", accepted_answers=["Cairo"], approved=True, created_by=teacher,
    )
    essay = QuestionFactory(
        bank=bank, tenant=tenant, question_type=Question.QuestionType.ESSAY,
        points="5.00", approved=True, created_by=teacher,
    )
    AssessmentQuestion.objects.create(
        tenant=tenant, assessment=assessment, question=mcq, order=1
    )
    AssessmentQuestion.objects.create(
        tenant=tenant, assessment=assessment, question=short, order=2
    )
    AssessmentQuestion.objects.create(
        tenant=tenant, assessment=assessment, question=essay, order=3,
        points_override="4.00",
    )
    return student, teacher, assessment, mcq, correct, short, essay


def _start(client, assessment):
    resp = client.post(f"/api/v1/assessments/{assessment.id}/start/")
    assert resp.status_code == 201, resp.data
    return resp.data


def _answer(client, attempt_id, question, chosen=None, text=""):
    return client.post(
        f"/api/v1/attempts/{attempt_id}/answer/",
        {
            "question": str(question.id),
            "chosen_option": str(chosen.id) if chosen else None,
            "text_answer": text,
        },
        format="json",
    )


def test_student_and_teacher_see_override_points_not_bank_points(api_client):
    """Lived: essay worth 4 via override displayed as 5 to both the
    student (exam page) and the teacher (grading cap), while the total
    silently used 4."""
    student, teacher, assessment, mcq, correct, short, essay = _setup()
    client = login_as(api_client, student)
    start = _start(client, assessment)
    assert start["max_score"] == "9.00"
    shown = {q["id"]: q["points"] for q in start["questions"]}
    assert shown[str(essay.id)] == "4.00"

    _answer(client, start["id"], essay, text="الماء أساس الحياة")
    client.post(f"/api/v1/attempts/{start['id']}/submit/")

    teacher_client = login_as(api_client, teacher)
    grading = teacher_client.get(f"/api/v1/attempts/{start['id']}/grading/")
    assert grading.status_code == 200, grading.data
    assert grading.data["essay_answers"][0]["max_points"] == "4.00"


def test_clearing_short_answer_actually_clears_it(api_client):
    """Lived: clearing a SHORT_ANSWER returned 400 and the old answer
    was graded anyway (UI blank, server kept 'Cairo' = +3)."""
    student, teacher, assessment, mcq, correct, short, essay = _setup()
    client = login_as(api_client, student)
    attempt_id = _start(client, assessment)["id"]
    assert _answer(client, attempt_id, mcq, correct).status_code == 200
    assert _answer(client, attempt_id, short, text="Cairo").status_code == 200
    cleared = _answer(client, attempt_id, short, text="")
    assert cleared.status_code == 200, cleared.data

    submit = client.post(f"/api/v1/attempts/{attempt_id}/submit/")
    assert submit.data["score"] == "2.00"  # MCQ only; cleared short = 0


def test_result_includes_unanswered_questions_in_exam_order(api_client):
    """Lived: answering 2 of 5 questions produced a 2-row result; the
    skipped questions were invisible in the review."""
    student, teacher, assessment, mcq, correct, short, essay = _setup()
    client = login_as(api_client, student)
    attempt_id = _start(client, assessment)["id"]
    _answer(client, attempt_id, mcq, correct)
    submit = client.post(f"/api/v1/attempts/{attempt_id}/submit/")
    assert submit.data["status"] == "GRADED"  # blank essay = 0, not pending

    result = client.get(f"/api/v1/attempts/{attempt_id}/result/")
    assert [a["question"] for a in result.data["answers"]] == [
        str(mcq.id), str(short.id), str(essay.id)
    ]
    unanswered = result.data["answers"][1]
    assert unanswered["is_correct"] is False
    assert unanswered["awarded_points"] == "0.00"
    assert unanswered["max_points"] == "3.00"
    # Wrong short answer now teaches: accepted answer revealed post-submit.
    assert unanswered["correct_option_text"] == "Cairo"


def test_blank_essay_typed_then_deleted_is_zero_not_pending(api_client):
    student, teacher, assessment, mcq, correct, short, essay = _setup()
    client = login_as(api_client, student)
    attempt_id = _start(client, assessment)["id"]
    _answer(client, attempt_id, essay, text="مسودة")
    _answer(client, attempt_id, essay, text="")
    submit = client.post(f"/api/v1/attempts/{attempt_id}/submit/")
    assert submit.data["status"] == "GRADED"
    assert submit.data["score"] == "0.00"


def test_regrading_after_finalize_recomputes_is_passed(api_client):
    """Lived: essay re-graded 3->0 after GRADED dropped the score to
    58% but is_passed stayed True."""
    student, teacher, assessment, mcq, correct, short, essay = _setup()
    client = login_as(api_client, student)
    attempt_id = _start(client, assessment)["id"]
    _answer(client, attempt_id, mcq, correct)
    _answer(client, attempt_id, short, text=" cairo ")
    _answer(client, attempt_id, essay, text="الماء أساس الحياة")
    client.post(f"/api/v1/attempts/{attempt_id}/submit/")

    teacher_client = login_as(api_client, teacher)
    teacher_client.post(
        f"/api/v1/attempts/{attempt_id}/grade_essay/",
        {"question": str(essay.id), "awarded_points": "4.00", "is_correct": True},
        format="json",
    )
    final = teacher_client.post(f"/api/v1/attempts/{attempt_id}/finalize/")
    assert final.data["score"] == "9.00"
    assert final.data["is_passed"] is True

    regraded = teacher_client.post(
        f"/api/v1/attempts/{attempt_id}/grade_essay/",
        {"question": str(essay.id), "awarded_points": "0.00", "is_correct": False},
        format="json",
    )
    assert regraded.data["score"] == "5.00"  # 55.56% < 75%
    assert regraded.data["is_passed"] is False


def test_result_endpoint_auto_finalizes_expired_attempt(api_client):
    """A student whose timer expired without the frontend auto-submit
    must reach their result directly, not a 400."""
    from apps.exam_engine.models import ExamAttempt

    student, teacher, assessment, mcq, correct, short, essay = _setup()
    client = login_as(api_client, student)
    attempt_id = _start(client, assessment)["id"]
    _answer(client, attempt_id, mcq, correct)
    ExamAttempt.objects.filter(id=attempt_id).update(
        started_at=timezone.now() - timezone.timedelta(minutes=31),
        expires_at=timezone.now() - timezone.timedelta(minutes=1),
    )
    result = client.get(f"/api/v1/attempts/{attempt_id}/result/")
    assert result.status_code == 200, result.data
    assert result.data["status"] == "GRADED"
    assert result.data["score"] == "2.00"


def test_can_retry_false_when_window_closed(api_client):
    """Retry CTA must mirror start_attempt: no button that 400s."""
    student, teacher, assessment, mcq, correct, short, essay = _setup()
    client = login_as(api_client, student)
    attempt_id = _start(client, assessment)["id"]
    client.post(f"/api/v1/attempts/{attempt_id}/submit/")
    assessment.ends_at = timezone.now() - timezone.timedelta(hours=1)
    assessment.save(update_fields=["ends_at"])
    result = client.get(f"/api/v1/attempts/{attempt_id}/result/")
    assert result.data["can_retry"] is False
    assert result.data["retry_reason"]


def test_assessment_authoring_validation(api_client):
    """passing_score is a percentage; points_override must be > 0."""
    student, teacher, assessment, mcq, correct, short, essay = _setup()
    client = login_as(api_client, teacher)
    bad_passing = client.post(
        "/api/v1/assessments/",
        {"title": "Bad", "assessment_type": "QUIZ", "passing_score": "150.00"},
        format="json",
    )
    assert bad_passing.status_code == 400
    bad_override = client.post(
        "/api/v1/assessment-questions/",
        {
            "assessment": str(assessment.id),
            "question": str(mcq.id),
            "order": 99,
            "points_override": "-1.00",
        },
        format="json",
    )
    assert bad_override.status_code == 400
