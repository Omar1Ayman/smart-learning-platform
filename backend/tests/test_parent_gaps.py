import pytest
from rest_framework.test import APIClient

from apps.accounts.models import ParentChild

from .factories import (
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherUserFactory,
    UserFactory,
)
from .test_at_risk import _client

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/parent-gaps/"


def test_lists_unlinked_students_and_childless_parents_only_for_own_school():
    g1, g2 = GroupFactory(), GroupFactory()
    t = g1.tenant
    linked = EnrollmentFactory(group=g1).student
    lonely = EnrollmentFactory(group=g1).student
    EnrollmentFactory(group=g2)  # other school: must not appear
    mom = UserFactory(tenant=t, role="PARENT")
    spare = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=mom, student=linked, relationship="MOTHER")
    data = _client(UserFactory(tenant=t, role="OWNER")).get(URL).data
    assert [s["student_id"] for s in data["students_without_parent"]] == [str(lonely.id)]
    assert data["students_without_parent_count"] == 1
    assert [p["parent_id"] for p in data["parents_without_child"]] == [str(spare.id)]


def test_roles():
    t = GroupFactory().tenant
    assert _client(TeacherUserFactory(tenant=t)).get(URL).status_code == 403
    assert _client(StudentUserFactory(tenant=t)).get(URL).status_code == 403
    assert APIClient().get(URL).status_code in (401, 403)
