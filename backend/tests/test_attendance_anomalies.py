from datetime import timedelta

import pytest
from django.utils import timezone

from apps.attendance.models import AttendanceRecord, AttendanceSession

from .factories import EnrollmentFactory, GroupFactory, StudentUserFactory, UserFactory
from .test_at_risk import _attend, _client, _teacher_with_course

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/attendance-anomalies/?days=90"


def test_streak_drop_and_no_false_positive():
    g = GroupFactory()
    t = g.tenant
    teacher = _teacher_with_course(g)
    bad = EnrollmentFactory(group=g).student
    ok = EnrollmentFactory(group=g).student
    excused = EnrollmentFactory(group=g).student
    short = EnrollmentFactory(group=g).student
    # index 0 = yesterday: last 3 absent, earlier all present
    _attend(g, teacher, bad, ["ABSENT"] * 3 + ["PRESENT"] * 5)
    _attend(g, teacher, ok, ["PRESENT"] * 8)
    _attend(g, teacher, excused, ["EXCUSED"] * 6 + ["PRESENT"] * 2)
    _attend(g, teacher, short, ["ABSENT"] * 3)  # too little history to judge
    owner = UserFactory(tenant=t, role="OWNER")
    r = _client(owner).get(URL)
    assert r.status_code == 200
    flagged = {i["student_id"] for i in r.json()["items"]}
    assert str(bad.id) in flagged
    for u in (ok, excused, short):
        assert str(u.id) not in flagged
    kinds = {i["type"] for i in r.json()["items"] if i["student_id"] == str(bad.id)}
    assert "streak" in kinds


def test_weekday_pattern_and_mass_absence_and_teacher_scope():
    g = GroupFactory()
    t = g.tenant
    teacher = _teacher_with_course(g)
    kids = [EnrollmentFactory(group=g).student for _ in range(6)]
    today = timezone.localdate()
    # 6 weekly sessions; on the 3rd one 5 of 6 are absent
    for w in range(6):
        d = today - timedelta(days=7 * (w + 1))
        s = AttendanceSession.objects.create(tenant=t, group=g, teacher=teacher, date=d,
                                             start_time="09:00", end_time="10:00", status="CLOSED")  # fmt: skip
        for i, k in enumerate(kids):
            st = "ABSENT" if (w == 2 and i < 5) else "PRESENT"
            if i == 5 and w in (
                0,
                1,
                3,
            ):  # kid 5: same weekday 3 times (all sessions share a weekday)
                st = "ABSENT"
            AttendanceRecord.objects.create(tenant=t, session=s, student=k, status=st)
    owner = UserFactory(tenant=t, role="OWNER")
    items = _client(owner).get(URL).json()["items"]
    assert any(i["type"] == "mass_absence" for i in items)
    assert any(i["type"] == "weekday" and i["student_id"] == str(kids[5].id) for i in items)
    # a teacher sees student items but no school-wide mass_absence rows
    ti = _client(teacher).get(URL).json()["items"]
    assert ti and all(i["type"] != "mass_absence" for i in ti)
    # other teacher / student / outsider
    assert _client(StudentUserFactory(tenant=t)).get(URL).status_code == 403
    other = _teacher_with_course(GroupFactory(tenant=t))
    assert _client(other).get(URL).json()["items"] == []
