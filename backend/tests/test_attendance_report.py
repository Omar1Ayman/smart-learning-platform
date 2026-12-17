from io import BytesIO

import pytest
from openpyxl import load_workbook

from .factories import EnrollmentFactory, GroupFactory, StudentUserFactory, UserFactory
from .test_at_risk import _attend, _client, _teacher_with_course

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/attendance-report/"


def test_owner_sees_rates_excused_not_counted_and_xlsx():
    g = GroupFactory()
    t = g.tenant
    teacher = _teacher_with_course(g)
    s = EnrollmentFactory(group=g).student
    _attend(g, teacher, s, ["PRESENT", "LATE", "ABSENT", "EXCUSED"])
    owner = UserFactory(tenant=t, role="OWNER")
    r = _client(owner).get(URL + "?days=30")
    assert r.status_code == 200
    row = r.json()["students"][0]
    assert (row["present"], row["late"], row["absent"], row["excused"]) == (1, 1, 1, 1)
    assert row["rate"] == 66.7  # 2 attended of 3 counted (excused excluded)
    x = _client(owner).get(URL + "?days=30&export=xlsx")
    assert x.status_code == 200
    ws = load_workbook(BytesIO(x.content)).active
    assert ws.max_row == 2


def test_teacher_scope_and_other_roles_denied():
    g, other = GroupFactory(), None
    t = g.tenant
    teacher = _teacher_with_course(g)
    mine = EnrollmentFactory(group=g).student
    other_g = GroupFactory(tenant=t)
    theirs = EnrollmentFactory(group=other_g).student
    _attend(g, teacher, mine, ["PRESENT"])
    _attend(other_g, teacher, theirs, ["ABSENT"])
    rows = _client(teacher).get(URL).json()["students"]
    assert [x["student_id"] for x in rows] == [str(mine.id)]
    assert _client(StudentUserFactory(tenant=t)).get(URL).status_code == 403
