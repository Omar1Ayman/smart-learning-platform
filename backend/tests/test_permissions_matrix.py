"""Permissions matrix regressions (audit 2026-12-23).

Teacher: own exams only, publish always PENDING_REVIEW, targets only
assigned groups/students, questions/banks only assigned subject+grade,
content only own/assigned scope, never full-tenant export.
Parent: own child detail (student id or link id), other child blocked.
Admin: permissions settings section is owner-only.
"""

import pytest

from apps.accounts.models import ParentChild
from apps.assessments.models import Assessment, AssessmentQuestion, AssessmentTarget
from apps.content.models import Content

from .conftest import login_as
from .factories import (
    AssessmentFactory,
    CourseFactory,
    EnrollmentFactory,
    GradeFactory,
    GroupFactory,
    QuestionBankFactory,
    QuestionFactory,
    StudentUserFactory,
    SubjectFactory,
    TeacherAssignmentFactory,
    TeacherUserFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def _complete_exam(teacher, group=None):
    exam = AssessmentFactory(tenant=teacher.tenant, created_by=teacher)
    bank = QuestionBankFactory(tenant=teacher.tenant)
    q = QuestionFactory(bank=bank, tenant=teacher.tenant, approved=True)
    AssessmentQuestion.objects.create(
        tenant=teacher.tenant, assessment=exam, question=q, order=1
    )
    if group is not None:
        AssessmentTarget.objects.create(
            tenant=teacher.tenant, assessment=exam,
            target_type="GROUP", group=group,
        )
    return exam


def _teacher_with_group():
    course = CourseFactory()
    teacher = TeacherUserFactory(tenant=course.tenant)
    group = GroupFactory(grade=course.grade, tenant=course.tenant,
                         academic_year=course.academic_year)
    course.academic_year.status = "ACTIVE"
    course.academic_year.save(update_fields=["status"])
    assignment = TeacherAssignmentFactory(course=course, teacher=teacher)
    assignment.groups.add(group)
    return teacher, course, group


def test_teacher_list_only_own_exams(api_client):
    teacher, _, _ = _teacher_with_group()
    other = TeacherUserFactory(tenant=teacher.tenant)
    mine = AssessmentFactory(tenant=teacher.tenant, created_by=teacher)
    AssessmentFactory(tenant=teacher.tenant, created_by=other,
                      status=Assessment.Status.PUBLISHED)
    AssessmentFactory(tenant=teacher.tenant, created_by=other)
    client = login_as(api_client, teacher)
    resp = client.get("/api/v1/assessments/")
    assert resp.status_code == 200
    rows = resp.data["results"] if isinstance(resp.data, dict) else resp.data
    assert [r["id"] for r in rows] == [str(mine.id)]


def test_teacher_publish_always_pending_review_even_if_policy_on(api_client):
    teacher, _, group = _teacher_with_group()
    tenant = teacher.tenant
    settings = tenant.get_settings()
    settings["exam_policy"]["teachers_can_self_publish"] = True
    tenant.settings = settings
    tenant.save(update_fields=["settings"])
    exam = _complete_exam(teacher, group)
    client = login_as(api_client, teacher)
    resp = client.post(f"/api/v1/assessments/{exam.id}/publish/")
    assert resp.status_code == 200, resp.data
    exam.refresh_from_db()
    assert exam.status == Assessment.Status.PENDING_REVIEW
    # teacher cannot approve own exam
    resp = client.post(f"/api/v1/assessments/{exam.id}/approve/")
    assert resp.status_code in (403, 404)
    exam.refresh_from_db()
    assert exam.status == Assessment.Status.PENDING_REVIEW


def test_teacher_target_scope(api_client):
    teacher, _, group = _teacher_with_group()
    exam = _complete_exam(teacher)
    other_group = GroupFactory(tenant=teacher.tenant)
    client = login_as(api_client, teacher)
    resp = client.post("/api/v1/assessment-targets/", {
        "assessment": str(exam.id), "target_type": "GROUP",
        "group": str(other_group.id),
    }, format="json")
    assert resp.status_code == 403, resp.data
    resp = client.post("/api/v1/assessment-targets/", {
        "assessment": str(exam.id), "target_type": "TENANT",
    }, format="json")
    assert resp.status_code == 403, resp.data
    resp = client.post("/api/v1/assessment-targets/", {
        "assessment": str(exam.id), "target_type": "GROUP",
        "group": str(group.id),
    }, format="json")
    assert resp.status_code in (200, 201), resp.data


def test_teacher_questions_scoped_to_subject_grade(api_client):
    teacher, course, _ = _teacher_with_group()
    other_subject = SubjectFactory(tenant=teacher.tenant)
    my_bank = QuestionBankFactory(tenant=teacher.tenant, subject=course.subject,
                                  grade=course.grade)
    other_bank = QuestionBankFactory(tenant=teacher.tenant, subject=other_subject,
                                     grade=course.grade)
    mine = QuestionFactory(bank=my_bank, tenant=teacher.tenant, approved=True)
    QuestionFactory(bank=other_bank, tenant=teacher.tenant, approved=True)
    client = login_as(api_client, teacher)
    resp = client.get("/api/v1/questions/")
    rows = resp.data["results"] if isinstance(resp.data, dict) else resp.data
    assert [r["id"] for r in rows] == [str(mine.id)]
    resp = client.get("/api/v1/question-banks/")
    rows = resp.data["results"] if isinstance(resp.data, dict) else resp.data
    assert [r["id"] for r in rows] == [str(my_bank.id)]


def test_teacher_content_scope_and_no_school_wide_create(api_client):
    teacher, _, group = _teacher_with_group()
    other = TeacherUserFactory(tenant=teacher.tenant)
    other_group = GroupFactory(tenant=teacher.tenant)
    Content.objects.create(
        tenant=teacher.tenant, title="other draft", content_type="TEXT",
        text_body="x", created_by=other, group=other_group, is_published=False,
    )
    Content.objects.create(
        tenant=teacher.tenant, title="other published other group",
        content_type="TEXT", text_body="x", created_by=other,
        group=other_group, is_published=True,
    )
    mine = Content.objects.create(
        tenant=teacher.tenant, title="mine", content_type="TEXT",
        text_body="x", created_by=teacher, group=group, is_published=False,
    )
    client = login_as(api_client, teacher)
    resp = client.get("/api/v1/content/")
    rows = resp.data["results"] if isinstance(resp.data, dict) else resp.data
    assert [r["id"] for r in rows] == [str(mine.id)]
    resp = client.post("/api/v1/content/", {
        "title": "school wide", "content_type": "TEXT", "text_body": "x",
    }, format="json")
    assert resp.status_code == 403, resp.data


def test_parent_child_detail_own_and_other_blocked(api_client):
    parent = UserFactory(role="PARENT")
    child = StudentUserFactory(tenant=parent.tenant)
    other_child = StudentUserFactory(tenant=parent.tenant)
    link = ParentChild.objects.create(
        tenant=parent.tenant, parent=parent, student=child,
        relationship="FATHER", is_primary=True,
    )
    client = login_as(api_client, parent)
    assert client.get(f"/api/v1/parent/children/{child.id}/").status_code == 200
    assert client.get(f"/api/v1/parent/children/{link.id}/").status_code == 200
    assert client.get(
        f"/api/v1/parent/children/{other_child.id}/"
    ).status_code == 404


def test_admin_cannot_patch_permissions_section(api_client):
    admin = UserFactory(role="ADMIN")
    tenant = admin.tenant
    settings = tenant.get_settings()
    settings["permissions"]["admins_can_manage_settings"] = True
    tenant.settings = settings
    tenant.save(update_fields=["settings"])
    client = login_as(api_client, admin)
    resp = client.patch("/api/v1/tenant/settings/", {
        "permissions": {"admins_can_export_data": True},
    }, format="json")
    assert resp.status_code == 403, resp.data


def test_teacher_never_full_tenant_export(api_client):
    teacher, _, _ = _teacher_with_group()
    settings = teacher.tenant.get_settings()
    settings["permissions"]["teachers_can_export_data"] = True
    teacher.tenant.settings = settings
    teacher.tenant.save(update_fields=["settings"])
    client = login_as(api_client, teacher)
    resp = client.get("/api/v1/tenant/export/")
    assert resp.status_code == 403


def test_teacher_student_list_scoped(api_client):
    teacher, _, group = _teacher_with_group()
    enrolled = EnrollmentFactory(group=group, tenant=teacher.tenant)
    outsider = StudentUserFactory(tenant=teacher.tenant)
    client = login_as(api_client, teacher)
    resp = client.get("/api/v1/users/?role=STUDENT&page_size=200")
    rows = resp.data["results"] if isinstance(resp.data, dict) else resp.data
    ids = {r["id"] for r in rows}
    assert str(enrolled.student_id) in ids
    assert str(outsider.id) not in ids
