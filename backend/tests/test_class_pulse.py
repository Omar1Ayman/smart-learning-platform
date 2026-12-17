import pytest
from rest_framework.test import APIClient

from .factories import (
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherUserFactory,
    UserFactory,
)
from .test_at_risk import _attend, _client, _exam, _teacher_with_course

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/teacher/class-pulse/"


def test_pulse_per_group_scope_and_numbers():
    g_mine = GroupFactory()
    t = g_mine.tenant
    g_other = GroupFactory(tenant=t)
    teacher = _teacher_with_course(g_mine)
    a = EnrollmentFactory(group=g_mine).student
    b = EnrollmentFactory(group=g_mine).student
    EnrollmentFactory(group=g_other)  # not mine
    _attend(g_mine, teacher, a, ["PRESENT", "PRESENT"])
    _attend(g_mine, teacher, b, ["ABSENT", "PRESENT"])
    _exam(t, a, 9)
    _exam(t, b, 2)
    data = _client(teacher).get(URL).data
    assert len(data["groups"]) == 1
    g = data["groups"][0]
    assert g["group_id"] == str(g_mine.id)
    assert g["students"] == 2
    assert g["attendance_pct"] == 75.0
    assert g["exam_avg"] == 55.0
    assert g["flagged"] == 1


def test_pulse_empty_and_roles():
    t = GroupFactory().tenant
    assert _client(TeacherUserFactory(tenant=t)).get(URL).data["groups"] == []
    assert _client(UserFactory(tenant=t, role="OWNER")).get(URL).status_code == 403
    assert _client(StudentUserFactory(tenant=t)).get(URL).status_code == 403
    assert APIClient().get(URL).status_code in (401, 403)
