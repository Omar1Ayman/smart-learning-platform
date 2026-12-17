import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from .factories import (
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherUserFactory,
    UserFactory,
)
from .test_at_risk import _client, _exam

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/school-health/"


def test_empty_school_has_no_score_and_no_crash():
    t = GroupFactory().tenant
    data = _client(UserFactory(tenant=t, role="OWNER")).get(URL).data
    assert data["score"] is None and data["label"] == "لا توجد بيانات كافية"


def test_score_drops_when_students_flagged():
    group = GroupFactory()
    t = group.tenant
    good = EnrollmentFactory(group=group).student
    bad = EnrollmentFactory(group=group).student
    _exam(t, good, 9)
    owner = UserFactory(tenant=t, role="OWNER")
    healthy = _client(owner).get(URL).data
    _exam(t, bad, 1)
    worse = _client(owner).get(URL).data
    assert worse["students_flagged"] == 1
    assert worse["score"] < healthy["score"]
    assert any("متابعة" in n or "خطر" in n for n in worse["notes"])


def test_roles_and_isolation():
    g1, g2 = GroupFactory(), GroupFactory()
    other = EnrollmentFactory(group=g2).student
    _exam(g2.tenant, other, 1)
    assert _client(UserFactory(tenant=g1.tenant, role="OWNER")).get(URL).data["students_total"] == 0
    assert _client(TeacherUserFactory(tenant=g1.tenant)).get(URL).status_code == 403
    assert _client(StudentUserFactory(tenant=g1.tenant)).get(URL).status_code == 403
    assert APIClient().get(URL).status_code in (401, 403)


def test_digest_preview_sends_nothing(capsys, mailoutbox):
    t = GroupFactory().tenant
    call_command("principal_digest_preview", tenant=t.slug)
    assert "ملخص المدير" in capsys.readouterr().out
    assert mailoutbox == []
