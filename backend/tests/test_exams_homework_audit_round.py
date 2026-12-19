"""Exams/homework audit round: logic, security and copy-key regressions."""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.accounts.models import ParentChild
from apps.assessments.models import AssessmentQuestion
from apps.exam_engine.models import AttemptAnswer, ExamAttempt
from apps.exam_engine.services import reopen_attempt
from apps.platform_admin.copy_texts import DEFAULT_COPY_TEXTS
from apps.school_ops.models import Homework

from .conftest import login_as
from .factories import (
    AcademicYearFactory,
    AssessmentFactory,
    EnrollmentFactory,
    GroupFactory,
    QuestionBankFactory,
    QuestionFactory,
    StudentUserFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def _exam_setup():
    group = GroupFactory()
    tenant = group.tenant
    AcademicYearFactory(tenant=tenant, status="ACTIVE")
    owner = UserFactory(tenant=tenant, role="OWNER")
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    other_teacher = UserFactory(tenant=tenant, role="TEACHER")
    student = StudentUserFactory(tenant=tenant)
    assessment = AssessmentFactory(
        tenant=tenant, status="PUBLISHED", created_by=teacher
    )
    bank = QuestionBankFactory(tenant=tenant, created_by=teacher)
    question = QuestionFactory(bank=bank, tenant=tenant, approved=True)
    AssessmentQuestion.objects.create(
        tenant=tenant, assessment=assessment, question=question, order=1
    )
    attempt = ExamAttempt.objects.create(
        tenant=tenant, assessment=assessment, student=student,
        attempt_number=1, status="GRADED",
        question_order=[str(question.id)], score=Decimal("10"),
        max_score=Decimal("10"), submitted_at=timezone.now(),
    )
    AttemptAnswer.objects.create(
        tenant=tenant, attempt=attempt, question=question,
        text_answer="إجابة", awarded_points=Decimal("10"), is_correct=True,
    )
    return locals()


def test_reopen_after_answer_reveal_clears_answers(api_client):
    s = _exam_setup()
    reopen_attempt(s["attempt"], extended_minutes=30)
    assert s["attempt"].status == "IN_PROGRESS"
    assert not s["attempt"].answers.exists()


def test_voided_attempt_does_not_reveal_correct_answer(api_client):
    s = _exam_setup()
    s["attempt"].status = "VOIDED"
    s["attempt"].save(update_fields=["status"])
    client = login_as(api_client, s["student"])
    result = client.get(f"/api/v1/attempts/{s['attempt'].id}/result/")
    assert result.status_code == 200
    assert result.data["answers"][0]["correct_option_text"] == ""
    assert result.data["answers"][0]["is_correct"] is None


def test_other_teacher_cannot_reopen_or_void_attempt(api_client):
    s = _exam_setup()
    client = login_as(api_client, s["other_teacher"])
    # Visible through subject/grade scope or not, destructive actions refuse.
    assert client.post(f"/api/v1/attempts/{s['attempt'].id}/reopen/", {}, format="json").status_code in (403, 404)
    assert client.post(f"/api/v1/attempts/{s['attempt'].id}/void/", {}, format="json").status_code in (403, 404)
    s["attempt"].refresh_from_db()
    assert s["attempt"].status == "GRADED"


def test_published_assessment_critical_settings_locked(api_client):
    s = _exam_setup()
    client = login_as(api_client, s["teacher"])
    response = client.patch(
        f"/api/v1/assessments/{s['assessment'].id}/",
        {"duration_minutes": 5}, format="json",
    )
    assert response.status_code == 403


def test_close_and_archive_assessment(api_client):
    s = _exam_setup()
    client = login_as(api_client, s["teacher"])
    assert client.post(f"/api/v1/assessments/{s['assessment'].id}/close/").status_code == 200
    assert client.post(f"/api/v1/assessments/{s['assessment'].id}/archive/").status_code == 200
    s["assessment"].refresh_from_db()
    assert s["assessment"].status == "ARCHIVED"


def test_archived_question_cannot_be_linked(api_client):
    s = _exam_setup()
    draft = AssessmentFactory(tenant=s["tenant"], status="DRAFT", created_by=s["teacher"])
    s["question"].is_archived = True
    s["question"].save(update_fields=["is_archived"])
    client = login_as(api_client, s["teacher"])
    response = client.post(
        "/api/v1/assessment-questions/",
        {"assessment": str(draft.id), "question": str(s["question"].id), "order": 1},
        format="json",
    )
    assert response.status_code == 400


def test_move_questions_rejects_bad_uuid(api_client):
    s = _exam_setup()
    client = login_as(api_client, s["teacher"])
    response = client.post(
        f"/api/v1/question-banks/{s['bank'].id}/move-questions/",
        {"target_bank": "not-a-uuid"}, format="json",
    )
    assert response.status_code == 400


def _homework_setup():
    group = GroupFactory()
    tenant = group.tenant
    AcademicYearFactory(tenant=tenant, status="ACTIVE")
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    student = StudentUserFactory(tenant=tenant)
    parent = UserFactory(tenant=tenant, role="PARENT")
    EnrollmentFactory(tenant=tenant, student=student, group=group, status="ACTIVE")
    ParentChild.objects.create(tenant=tenant, parent=parent, student=student)
    return locals()


def test_homework_rejects_past_due_and_http_attachment(api_client):
    s = _homework_setup()
    # Teacher needs assignment for create; owner path is covered elsewhere.
    owner = UserFactory(tenant=s["tenant"], role="OWNER")
    client = login_as(api_client, owner)
    past = client.post("/api/v1/homework/", {
        "title": "واجب", "group_id": str(s["group"].id),
        "due_at": (timezone.now() - timedelta(hours=1)).isoformat(),
    }, format="json")
    assert past.status_code == 400
    created = client.post("/api/v1/homework/", {
        "title": "واجب", "group_id": str(s["group"].id),
        "due_at": (timezone.now() + timedelta(days=1)).isoformat(),
    }, format="json")
    assert created.status_code == 201
    student_client = login_as(api_client, s["student"])
    bad = student_client.post(
        f"/api/v1/homework/{created.data['id']}/submit/",
        {"text": "", "attachment_url": "http://example.com/file"}, format="json",
    )
    assert bad.status_code == 400


def test_homework_parent_sees_missing_child_and_grade_rejects_nan(api_client):
    s = _homework_setup()
    hw = Homework.objects.create(
        tenant=s["tenant"], group=s["group"], title="واجب",
        due_at=timezone.now() + timedelta(days=1), status="PUBLISHED",
        created_by=s["teacher"],
    )
    parent_client = login_as(api_client, s["parent"])
    rows = parent_client.get("/api/v1/homework/").data
    assert rows[0]["children"][0]["submitted"] is False

    student_client = login_as(api_client, s["student"])
    sub = student_client.post(
        f"/api/v1/homework/{hw.id}/submit/", {"text": "حل"}, format="json"
    )
    assert sub.status_code == 201
    owner = UserFactory(tenant=s["tenant"], role="OWNER")
    owner_client = login_as(api_client, owner)
    bad = owner_client.post(
        f"/api/v1/homework/{hw.id}/submissions/{sub.data['id']}/grade/",
        {"score": "NaN", "feedback": ""}, format="json",
    )
    assert bad.status_code == 400


def test_homework_status_transitions_are_logical(api_client):
    s = _homework_setup()
    hw = Homework.objects.create(
        tenant=s["tenant"], group=s["group"], title="مسودة",
        due_at=timezone.now() + timedelta(days=1), status="DRAFT",
        created_by=s["teacher"],
    )
    owner = UserFactory(tenant=s["tenant"], role="OWNER")
    client = login_as(api_client, owner)
    assert client.patch(f"/api/v1/homework/{hw.id}/", {"status": "CLOSED"}, format="json").status_code == 400
    assert client.patch(f"/api/v1/homework/{hw.id}/", {"status": "PUBLISHED"}, format="json").status_code == 200


def test_exam_homework_copy_keys_are_owner_editable():
    for key in (
        "exams_title", "exams_staff_subtitle", "exams_student_subtitle",
        "homework_title", "homework_staff_subtitle", "homework_student_subtitle",
        "homework_parent_subtitle", "homework_create_hint",
        "questions_title", "questions_subtitle",
    ):
        assert DEFAULT_COPY_TEXTS[key].strip()
