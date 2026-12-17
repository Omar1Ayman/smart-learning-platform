import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.exam_engine.models import AttemptAnswer, ExamAttempt

from .factories import (
    AssessmentFactory,
    QuestionBankFactory,
    QuestionFactory,
    StudentUserFactory,
    TeacherUserFactory,
    TenantFactory,
)

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/student/weak-areas/"


def _attempt(tenant, student, results, bank):
    assessment = AssessmentFactory(tenant=tenant, status="PUBLISHED")
    attempt = ExamAttempt.objects.create(
        tenant=tenant,
        assessment=assessment,
        student=student,
        status="GRADED",
        max_score=len(results),
        score=sum(results),
        is_passed=False,
        submitted_at=timezone.now(),
    )
    for ok in results:
        q = QuestionFactory(bank=bank)
        AttemptAnswer.objects.create(
            tenant=tenant, attempt=attempt, question=q, is_correct=bool(ok), awarded_points=int(ok)
        )
    return attempt


def _client(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


def test_weak_bank_is_flagged_and_sorted_first():
    tenant = TenantFactory()
    student = StudentUserFactory(tenant=tenant)
    weak = QuestionBankFactory(tenant=tenant, name="Algebra")
    strong = QuestionBankFactory(tenant=tenant, name="Geometry")
    _attempt(tenant, student, [1, 0, 0, 0], weak)
    _attempt(tenant, student, [1, 1, 1, 0], strong)

    data = _client(student).get(URL).data
    assert [a["bank_name"] for a in data["areas"]] == ["Algebra", "Geometry"]
    assert data["areas"][0]["weak"] is True and data["areas"][0]["accuracy"] == 25.0
    assert data["areas"][1]["weak"] is False
    assert data["weak_count"] == 1
    assert len(data["most_missed"]) == 4


def test_small_sample_is_reported_but_not_flagged():
    tenant = TenantFactory()
    student = StudentUserFactory(tenant=tenant)
    bank = QuestionBankFactory(tenant=tenant)
    _attempt(tenant, student, [0, 0], bank)
    data = _client(student).get(URL).data
    assert data["areas"][0]["accuracy"] == 0.0
    assert data["areas"][0]["weak"] is False


def test_only_own_answers_are_counted():
    tenant = TenantFactory()
    me = StudentUserFactory(tenant=tenant)
    other = StudentUserFactory(tenant=tenant)
    bank = QuestionBankFactory(tenant=tenant)
    _attempt(tenant, other, [0, 0, 0, 0], bank)
    assert _client(me).get(URL).data["areas"] == []


def test_staff_and_anonymous_are_rejected():
    tenant = TenantFactory()
    assert _client(TeacherUserFactory(tenant=tenant)).get(URL).status_code == 403
    assert APIClient().get(URL).status_code == 401
