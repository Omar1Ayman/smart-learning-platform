from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.attendance.models import AttendanceRecord, AttendanceSession
from apps.exam_engine.models import ExamAttempt

from .factories import (
    AssessmentFactory,
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherUserFactory,
    TenantFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/at-risk/"


def _client(u):
    c = APIClient()
    c.force_authenticate(u)
    return c


def _attend(group, teacher, student, statuses):
    for i, st in enumerate(statuses):
        s = AttendanceSession.objects.create(
            tenant=group.tenant,
            group=group,
            teacher=teacher,
            date=timezone.localdate() - timedelta(days=i + 1),
            start_time="09:00",
            end_time="10:00",
            status=AttendanceSession.Status.CLOSED,
        )
        AttendanceRecord.objects.create(tenant=group.tenant, session=s, student=student, status=st)


def _exam(tenant, student, score, max_score=10, days_ago=1):
    return ExamAttempt.objects.create(
        tenant=tenant,
        assessment=AssessmentFactory(tenant=tenant, status="PUBLISHED"),
        student=student,
        status="GRADED",
        score=score,
        max_score=max_score,
        is_passed=score / max_score >= 0.5,
        submitted_at=timezone.now() - timedelta(days=days_ago),
    )


def test_flags_struggling_student_and_skips_healthy_one():
    group = GroupFactory()
    t = group.tenant
    teacher = TeacherUserFactory(tenant=t)
    bad = EnrollmentFactory(group=group).student
    good = EnrollmentFactory(group=group).student
    _attend(group, teacher, bad, ["ABSENT", "ABSENT", "PRESENT", "ABSENT"])
    _attend(group, teacher, good, ["PRESENT"] * 4)
    _exam(t, bad, 3)
    _exam(t, good, 9)
    owner = UserFactory(tenant=t, role="OWNER")

    data = _client(owner).get(URL).data
    ids = [s["student_id"] for s in data["students"]]
    assert ids == [str(bad.id)]
    assert data["students"][0]["level"] == "HIGH"
    assert len(data["students"][0]["reasons"]) >= 2
    assert data["total_students"] == 2


def test_small_attendance_sample_is_not_flagged():
    group = GroupFactory()
    teacher = TeacherUserFactory(tenant=group.tenant)
    s = EnrollmentFactory(group=group).student
    _attend(group, teacher, s, ["ABSENT", "ABSENT"])
    owner = UserFactory(tenant=group.tenant, role="OWNER")
    assert _client(owner).get(URL).data["students"] == []


def test_trend_drop_adds_points():
    group = GroupFactory()
    t = group.tenant
    s = EnrollmentFactory(group=group).student
    _exam(t, s, 9, days_ago=45)
    _exam(t, s, 6, days_ago=2)
    owner = UserFactory(tenant=t, role="OWNER")
    row = _client(owner).get(URL).data["students"][0]
    assert any("تراجع" in r for r in row["reasons"])


def test_other_tenant_students_never_appear():
    g1, g2 = GroupFactory(), GroupFactory()
    other = EnrollmentFactory(group=g2).student
    _exam(g2.tenant, other, 1)
    owner = UserFactory(tenant=g1.tenant, role="OWNER")
    data = _client(owner).get(URL).data
    assert data["students"] == [] and data["total_students"] == 0


def test_students_and_anonymous_cannot_read():
    t = TenantFactory()
    assert _client(StudentUserFactory(tenant=t)).get(URL).status_code == 403
    assert APIClient().get(URL).status_code in (401, 403)


def _teacher_with_course(group):
    from apps.people.models import TeacherAssignment

    from .factories import CourseFactory

    teacher = TeacherUserFactory(tenant=group.tenant)
    course = CourseFactory(
        tenant=group.tenant, grade=group.grade, academic_year=group.academic_year
    )
    ta = TeacherAssignment.objects.create(tenant=group.tenant, teacher=teacher, course=course)
    ta.groups.add(group)
    return teacher


def test_teacher_sees_only_own_groups_and_draft_is_not_sent(mailoutbox):
    from apps.accounts.models import ParentChild

    g_mine, g_other = GroupFactory(), None
    t = g_mine.tenant
    g_other = GroupFactory(tenant=t)
    mine = EnrollmentFactory(group=g_mine).student
    theirs = EnrollmentFactory(group=g_other).student
    _exam(t, mine, 2)
    _exam(t, theirs, 2)
    parent = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=parent, student=mine, relationship="MOTHER")
    teacher = _teacher_with_course(g_mine)

    rows = _client(teacher).get(URL).data["students"]
    assert [r["student_id"] for r in rows] == [str(mine.id)]

    draft = _client(teacher).get(f"{URL}{mine.id}/parent-draft/")
    assert draft.status_code == 200
    assert draft.data["sent"] is False
    assert draft.data["recipients"][0]["email"] == parent.email
    assert "متوسط الدرجات" in draft.data["body"]
    assert _client(teacher).get(f"{URL}{theirs.id}/parent-draft/").status_code == 404
    assert mailoutbox == []
