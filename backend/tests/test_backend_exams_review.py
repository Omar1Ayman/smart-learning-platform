"""Exam publish-review flow, attempts_used, result-state and report
counts (defects 4/5/6/10b)."""

from decimal import Decimal

import pytest
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from apps.assessments.models import Assessment, AssessmentQuestion, AssessmentTarget
from apps.dashboard.services import admin_reports
from apps.exam_engine.models import ExamAttempt
from apps.exam_engine.result_state import attempt_result
from apps.exam_engine.services import start_attempt
from apps.notifications.models import Notification

from .conftest import enable_pro_features, login_as
from .factories import (
    AssessmentFactory,
    EnrollmentFactory,
    GradeFactory,
    GroupFactory,
    QuestionBankFactory,
    QuestionFactory,
    StudentUserFactory,
    TeacherUserFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def _complete_assessment(teacher, **kwargs):
    assessment = AssessmentFactory(
        tenant=teacher.tenant, created_by=teacher, title="اختبار منطق ٢٣", **kwargs
    )
    bank = QuestionBankFactory(tenant=teacher.tenant)
    question = QuestionFactory(bank=bank, tenant=teacher.tenant, approved=True)
    AssessmentQuestion.objects.create(
        tenant=teacher.tenant, assessment=assessment, question=question, order=1
    )
    grade = GradeFactory(tenant=teacher.tenant)
    AssessmentTarget.objects.create(
        tenant=teacher.tenant,
        assessment=assessment,
        target_type="GRADE",
        grade=grade,
    )
    return assessment, grade


def _set_self_publish(tenant, value):
    settings = tenant.get_settings()
    settings["exam_policy"]["teachers_can_self_publish"] = value
    tenant.settings = settings
    tenant.save(update_fields=["settings"])


def _attempt(assessment, student, number, status, score=None, max_score="10"):
    return ExamAttempt.objects.create(
        tenant=assessment.tenant,
        assessment=assessment,
        student=student,
        attempt_number=number,
        status=status,
        score=Decimal(score) if score is not None else None,
        max_score=Decimal(max_score),
    )


def test_teacher_publish_goes_pending_then_admin_approves(api_client):
    teacher = TeacherUserFactory()
    owner = UserFactory(tenant=teacher.tenant, role="OWNER")
    assessment, _grade = _complete_assessment(teacher)
    _set_self_publish(teacher.tenant, False)

    client = login_as(api_client, teacher)
    resp = client.post(f"/api/v1/assessments/{assessment.id}/publish/")
    assert resp.status_code == 200, resp.data
    assert resp.data["status"] == "PENDING_REVIEW"
    assessment.refresh_from_db()
    assert assessment.status == Assessment.Status.PENDING_REVIEW
    assert assessment.published_at is None
    # Reviewer was notified.
    assert Notification.objects.filter(user=owner).exists()

    # Teacher cannot approve their own exam.
    resp = client.post(f"/api/v1/assessments/{assessment.id}/approve/")
    assert resp.status_code == 403
    assessment.refresh_from_db()
    assert assessment.status == Assessment.Status.PENDING_REVIEW

    owner_client = login_as(api_client, owner)
    resp = owner_client.post(f"/api/v1/assessments/{assessment.id}/approve/")
    assert resp.status_code == 200, resp.data
    assert resp.data["status"] == "PUBLISHED"
    assessment.refresh_from_db()
    assert assessment.published_at is not None
    # Teacher notified of approval.
    assert Notification.objects.filter(user=teacher).exists()


def test_admin_reject_returns_draft_with_review_note(api_client):
    teacher = TeacherUserFactory()
    owner = UserFactory(tenant=teacher.tenant, role="OWNER")
    assessment, _grade = _complete_assessment(teacher)

    client = login_as(api_client, teacher)
    assert client.post(f"/api/v1/assessments/{assessment.id}/publish/").status_code == 200

    # Teacher cannot reject either.
    assert client.post(f"/api/v1/assessments/{assessment.id}/reject/").status_code == 403

    owner_client = login_as(api_client, owner)
    resp = owner_client.post(
        f"/api/v1/assessments/{assessment.id}/reject/",
        {"reason": "راجع توزيع الدرجات"},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert resp.data["status"] == "DRAFT"
    assert resp.data["review_note"] == "راجع توزيع الدرجات"
    assessment.refresh_from_db()
    assert assessment.status == Assessment.Status.DRAFT
    assert Notification.objects.filter(user=teacher).exists()


def test_teacher_direct_publish_when_setting_on(api_client):
    teacher = TeacherUserFactory()
    assessment, _grade = _complete_assessment(teacher)
    _set_self_publish(teacher.tenant, True)

    client = login_as(api_client, teacher)
    resp = client.post(f"/api/v1/assessments/{assessment.id}/publish/")
    assert resp.status_code == 200, resp.data
    assert resp.data["status"] == "PUBLISHED"


def test_student_does_not_see_pending_review_and_edit_returns_draft(api_client):
    teacher = TeacherUserFactory()
    assessment, grade = _complete_assessment(teacher)
    group = GroupFactory(tenant=teacher.tenant, grade=grade)
    group.academic_year.status = "ACTIVE"
    group.academic_year.save(update_fields=["status"])
    student = StudentUserFactory(tenant=teacher.tenant)
    EnrollmentFactory(
        tenant=teacher.tenant, group=group, student=student,
        academic_year=group.academic_year,
    )

    client = login_as(api_client, teacher)
    assert client.post(f"/api/v1/assessments/{assessment.id}/publish/").status_code == 200

    student_client = login_as(APIClient(), student)
    resp = student_client.get("/api/v1/assessments/")
    assert resp.status_code == 200, resp.data
    rows = resp.data["results"] if isinstance(resp.data, dict) else resp.data
    assert str(assessment.id) not in {str(r["id"]) for r in rows}

    # Editing while pending withdraws it from review back to DRAFT.
    resp = client.patch(
        f"/api/v1/assessments/{assessment.id}/",
        {"title": "اختبار منطق ٢٤"},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert resp.data["status"] == "DRAFT"


def test_attempts_used_counts_in_progress_and_exhausted_message(api_client):
    teacher = TeacherUserFactory()
    assessment, grade = _complete_assessment(teacher, max_attempts=2)
    assessment.status = Assessment.Status.PUBLISHED
    assessment.save(update_fields=["status"])
    group = GroupFactory(tenant=teacher.tenant, grade=grade)
    student = StudentUserFactory(tenant=teacher.tenant)
    EnrollmentFactory(
        tenant=teacher.tenant, group=group, student=student,
        academic_year=group.academic_year,
    )
    _attempt(assessment, student, 1, "GRADED", score="10")
    _attempt(assessment, student, 2, "IN_PROGRESS")

    client = login_as(api_client, student)
    resp = client.get("/api/v1/assessments/")
    rows = resp.data["results"] if isinstance(resp.data, dict) else resp.data
    row = next(r for r in rows if str(r["id"]) == str(assessment.id))
    assert row["my_attempts_used"] == 2
    assert row["has_in_progress_attempt"] is True

    # Exhausted: no in-progress to resume, all attempts consumed.
    ExamAttempt.objects.filter(student=student, status="IN_PROGRESS").update(
        status="EXPIRED"
    )
    with pytest.raises(ValidationError) as exc:
        start_attempt(assessment, student, teacher.tenant)
    assert "استخدمت كل محاولاتك" in str(exc.value.detail)


def test_result_state_graded_without_passing_score_and_awaiting():
    teacher = TeacherUserFactory()
    assessment, grade = _complete_assessment(teacher)  # passing_score=None
    student = StudentUserFactory(tenant=teacher.tenant)

    graded = _attempt(assessment, student, 1, "GRADED", score="10")
    result = attempt_result(graded)
    assert result == {
        "percentage": 100.0,
        "is_passed": None,
        "grading_state": "GRADED",
    }

    submitted = _attempt(assessment, student, 2, "SUBMITTED", score="10")
    result = attempt_result(submitted)
    assert result["percentage"] is None
    assert result["is_passed"] is None
    assert result["grading_state"] == "AWAITING_GRADING"


def test_analytics_and_report_counts_sum_to_total(api_client):
    teacher = TeacherUserFactory()
    owner = UserFactory(tenant=teacher.tenant, role="OWNER")
    enable_pro_features(teacher.tenant)
    assessment, _grade = _complete_assessment(teacher)  # no passing_score
    student = StudentUserFactory(tenant=teacher.tenant)
    _attempt(assessment, student, 1, "IN_PROGRESS")
    _attempt(assessment, student, 2, "SUBMITTED", score="10")
    _attempt(assessment, student, 3, "GRADED", score="10")
    _attempt(assessment, student, 4, "EXPIRED", score="5")
    _attempt(assessment, student, 5, "VOIDED")

    client = login_as(api_client, owner)
    resp = client.get(f"/api/v1/assessments/{assessment.id}/analytics/")
    assert resp.status_code == 200, resp.data
    summary = resp.data["summary"]
    assert summary["total_attempts"] == 5
    assert (
        summary["in_progress"]
        + summary["awaiting_grading"]
        + summary["completed"]
        + summary["voided"]
        == summary["total_attempts"]
    )
    assert summary["completed"] == 2
    assert summary["awaiting_grading"] == 1
    # Graded 100% + expired 50% -> 75; no threshold -> pass_rate None,
    # never a fake 0%.
    assert summary["avg_percentage"] == 75.0
    assert summary["pass_rate"] is None

    exams = admin_reports(teacher.tenant, days=7)["exams"]
    assert (
        exams["in_progress"]
        + exams["awaiting_grading"]
        + exams["completed"]
        + exams["voided"]
        == exams["total_attempts"]
    )
    assert exams["pending_grading"] == exams["awaiting_grading"]


def test_title_min_length_arabic_indic_numeral(api_client):
    owner = UserFactory(role="OWNER")
    client = login_as(api_client, owner)

    resp = client.post(
        "/api/v1/assessments/",
        {"title": "اختبار منطق ٢٣", "assessment_type": "QUIZ"},
        format="json",
    )
    assert resp.status_code == 201, resp.data

    resp = client.post(
        "/api/v1/assessments/",
        {"title": "اب", "assessment_type": "QUIZ"},
        format="json",
    )
    assert resp.status_code == 400
    assert "٣" in str(resp.data)
