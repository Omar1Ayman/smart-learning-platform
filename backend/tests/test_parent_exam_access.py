"""PARENT exam boundary: follow own child's submitted results only.

A parent must never browse/take exams or see question content before the
child attempts (assessments list/detail/preview/reach, question bank,
start/answer/submit), and must never see another child's attempts.
Own child's SUBMITTED/GRADED result IS allowed via the attempts endpoint
and the parent portal.
"""

from decimal import Decimal

import pytest
from django.utils import timezone

from apps.accounts.models import ParentChild
from apps.assessments.models import AssessmentQuestion
from apps.exam_engine.models import ExamAttempt

from .conftest import login_as
from .factories import (
    AssessmentFactory,
    GroupFactory,
    QuestionBankFactory,
    QuestionFactory,
    StudentUserFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def _setup():
    group = GroupFactory()
    tenant = group.tenant
    child = StudentUserFactory(tenant=tenant)
    other_child = StudentUserFactory(tenant=tenant)
    parent = UserFactory(tenant=tenant, role="PARENT")
    ParentChild.objects.create(
        tenant=tenant,
        parent=parent,
        student=child,
        relationship=ParentChild.Relationship.GUARDIAN,
    )
    assessment = AssessmentFactory(tenant=tenant, status="PUBLISHED")
    bank = QuestionBankFactory(tenant=tenant)
    question = QuestionFactory(bank=bank, tenant=tenant, approved=True)
    AssessmentQuestion.objects.create(
        tenant=tenant, assessment=assessment, question=question, order=1
    )

    def attempt(student, status, number=1):
        return ExamAttempt.objects.create(
            tenant=tenant,
            assessment=assessment,
            student=student,
            attempt_number=number,
            status=status,
            question_order=[str(question.id)],
            score=Decimal("8") if status == "GRADED" else None,
            max_score=Decimal("10"),
            submitted_at=timezone.now() if status in ("GRADED", "SUBMITTED") else None,
        )

    return {
        "tenant": tenant,
        "child": child,
        "other_child": other_child,
        "parent": parent,
        "assessment": assessment,
        "bank": bank,
        "question": question,
        "attempt": attempt,
    }


def test_parent_cannot_browse_exams_or_question_content(api_client):
    s = _setup()
    client = login_as(api_client, s["parent"])
    a, q, bank = s["assessment"], s["question"], s["bank"]

    listing = client.get("/api/v1/assessments/")
    assert listing.status_code == 200
    assert listing.data["count"] == 0
    assert client.get(f"/api/v1/assessments/{a.id}/").status_code == 404
    # Preview leaked the full question list to parents (and students).
    assert client.get(f"/api/v1/assessments/{a.id}/preview/").status_code == 403
    assert client.get(f"/api/v1/assessments/{a.id}/reach/").status_code == 403
    assert client.get(f"/api/v1/assessments/{a.id}/analytics/").status_code == 403
    assert client.get(f"/api/v1/assessments/{a.id}/export_results/").status_code == 403
    # Question bank / exam composition.
    assert client.get("/api/v1/questions/").status_code == 403
    assert client.get(f"/api/v1/questions/{q.id}/").status_code == 403
    assert client.get("/api/v1/question-banks/").status_code == 403
    assert client.get(f"/api/v1/question-banks/{bank.id}/").status_code == 403
    assert client.get("/api/v1/assessment-questions/").status_code == 403
    assert client.get("/api/v1/assessment-targets/").status_code == 403
    # Taking an exam is student-only.
    assert client.post(f"/api/v1/assessments/{a.id}/start/").status_code == 403


def test_parent_sees_own_child_submitted_result_only(api_client):
    s = _setup()
    graded = s["attempt"](s["child"], "GRADED", 1)
    in_progress = s["attempt"](s["child"], "IN_PROGRESS", 2)
    other_graded = s["attempt"](s["other_child"], "GRADED", 1)

    client = login_as(api_client, s["parent"])

    listing = client.get("/api/v1/attempts/")
    assert listing.status_code == 200
    ids = {row["id"] for row in listing.data["results"]}
    assert ids == {str(graded.id)}

    detail = client.get(f"/api/v1/attempts/{graded.id}/")
    assert detail.status_code == 200
    assert detail.data["student_email"] == s["child"].email
    result = client.get(f"/api/v1/attempts/{graded.id}/result/")
    assert result.status_code == 200
    assert result.data["score"] == "8.00"

    # In-progress (pre-submit questions/answers) and other children: hidden.
    assert client.get(f"/api/v1/attempts/{in_progress.id}/").status_code == 404
    assert client.get(f"/api/v1/attempts/{in_progress.id}/result/").status_code == 404
    assert client.get(f"/api/v1/attempts/{other_graded.id}/").status_code == 404
    assert client.get(f"/api/v1/attempts/{other_graded.id}/result/").status_code == 404
    # Writes on any attempt stay student-only.
    assert client.post(f"/api/v1/attempts/{graded.id}/submit/").status_code in (403, 404)
    assert (
        client.post(
            f"/api/v1/attempts/{in_progress.id}/answer/",
            {"question": str(s["question"].id), "text_answer": "42"},
            format="json",
        ).status_code
        == 404
    )
    assert client.get(f"/api/v1/attempts/{graded.id}/grading/").status_code == 403

    # Parent portal: own child summary shows the submitted result, no questions.
    portal = client.get(f"/api/v1/parent/children/{s['child'].id}/")
    assert portal.status_code == 200
    assert [r["attempt_id"] for r in portal.data["recent_attempts"]] == [str(graded.id)]
    assert s["question"].text not in str(portal.data)
    assert client.get(f"/api/v1/parent/children/{s['other_child'].id}/").status_code == 404
