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


def _url(s):
    return f"/api/v1/dashboard/students/{s.id}/timeline/"


def test_timeline_buckets_and_events():
    group = GroupFactory()
    t = group.tenant
    teacher = TeacherUserFactory(tenant=t)
    s = EnrollmentFactory(group=group).student
    _attend(group, teacher, s, ["PRESENT", "ABSENT", "LATE"])
    _exam(t, s, 4)
    owner = UserFactory(tenant=t, role="OWNER")
    data = _client(owner).get(_url(s)).data
    assert len(data["weeks"]) == 12
    assert sum(w["sessions"] for w in data["weeks"]) == 3
    assert sum(w["exams"] for w in data["weeks"]) == 1
    kinds = {e["kind"] for e in data["events"]}
    assert {"ABSENT", "LATE", "EXAM"} <= kinds


def test_teacher_scope_and_tenant_isolation_and_roles():
    g1, g2 = GroupFactory(), GroupFactory()
    mine = EnrollmentFactory(group=g1).student
    other_tenant = EnrollmentFactory(group=g2).student
    teacher = _teacher_with_course(g1)
    assert _client(teacher).get(_url(mine)).status_code == 200
    assert _client(teacher).get(_url(other_tenant)).status_code == 404
    owner = UserFactory(tenant=g1.tenant, role="OWNER")
    assert _client(owner).get(_url(other_tenant)).status_code == 404
    assert _client(StudentUserFactory(tenant=g1.tenant)).get(_url(mine)).status_code == 403
    assert APIClient().get(_url(mine)).status_code in (401, 403)
