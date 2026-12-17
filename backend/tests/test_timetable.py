import pytest

from apps.accounts.models import ParentChild

from .factories import (
    CourseFactory,
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherUserFactory,
    UserFactory,
)
from .test_at_risk import _client

pytestmark = pytest.mark.django_db
URL = "/api/v1/timetable/"


def _setup():
    g = GroupFactory()
    t = g.tenant
    course = CourseFactory(tenant=t, grade=g.grade, academic_year=g.academic_year)
    teacher = TeacherUserFactory(tenant=t)
    owner = UserFactory(tenant=t, role="OWNER")
    return g, t, course, teacher, owner


def _body(g, course, teacher, **kw):
    d = {"group": str(g.id), "course": str(course.id), "teacher": str(teacher.id),
         "weekday": 0, "start_time": "09:00", "end_time": "10:00", "room": "A1"}  # fmt: skip
    d.update(kw)
    return d


def test_create_and_conflicts():
    g, t, course, teacher, owner = _setup()
    c = _client(owner)
    assert c.post(URL, _body(g, course, teacher), format="json").status_code == 201
    # same teacher, overlapping
    r = c.post(
        URL,
        _body(
            GroupFactory(tenant=t), course, teacher, start_time="09:30", end_time="10:30", room="B"
        ),
        format="json",
    )
    assert r.status_code == 400 and "المعلم" in str(r.json())
    # same group, other teacher, overlapping
    r = c.post(
        URL,
        _body(
            g, course, TeacherUserFactory(tenant=t), start_time="09:30", end_time="10:30", room="B"
        ),
        format="json",
    )
    assert r.status_code == 400 and "المجموعة" in str(r.json())
    # same room
    r = c.post(
        URL, _body(GroupFactory(tenant=t), course, TeacherUserFactory(tenant=t)), format="json"
    )
    assert r.status_code == 400 and "القاعة" in str(r.json())
    # touching ends and other weekday are fine
    assert (
        c.post(
            URL, _body(g, course, teacher, start_time="10:00", end_time="11:00"), format="json"
        ).status_code
        == 201
    )
    assert c.post(URL, _body(g, course, teacher, weekday=1), format="json").status_code == 201
    # bad time range
    assert c.post(URL, _body(g, course, teacher, weekday=2, start_time="11:00", end_time="10:00"), format="json").status_code == 400  # fmt: skip


def test_update_ignores_self_and_roles_and_scoping():
    g, t, course, teacher, owner = _setup()
    c = _client(owner)
    sid = c.post(URL, _body(g, course, teacher), format="json").json()["id"]
    assert c.patch(f"{URL}{sid}/", {"room": "A2"}, format="json").status_code == 200
    # teacher sees only own, cannot write
    other = TeacherUserFactory(tenant=t)
    assert _client(other).get(URL).status_code == 200
    assert (
        _client(teacher).post(URL, _body(g, course, teacher, weekday=3), format="json").status_code
        == 403
    )
    # student in the group sees it; unrelated student doesn't; parent via child
    st = EnrollmentFactory(group=g).student

    def ids(u):
        j = _client(u).get(URL).json()
        return [x["id"] for x in (j["results"] if isinstance(j, dict) else j)]

    assert ids(teacher) == [sid]
    assert ids(st) == [sid]
    assert ids(StudentUserFactory(tenant=t)) == []
    assert ids(other) == []
    parent = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=parent, student=st)
    assert ids(parent) == [sid]


def test_cross_tenant_ids_rejected():
    g, t, course, teacher, owner = _setup()
    g2, t2, course2, teacher2, owner2 = _setup()
    r = _client(owner).post(URL, _body(g2, course, teacher), format="json")
    assert r.status_code == 400
    r = _client(owner).post(URL, _body(g, course2, teacher), format="json")
    assert r.status_code == 400
    r = _client(owner).post(URL, _body(g, course, teacher2), format="json")
    assert r.status_code == 400


def test_suggest_returns_conflict_free_balanced_slots():
    g, t, course, teacher, owner = _setup()
    c = _client(owner)
    # busy: Saturday(5) 08:00-14:00 fully booked for this teacher -> no suggestions on Saturday
    for h in range(8, 14):
        c.post(
            URL,
            _body(
                GroupFactory(tenant=t),
                course,
                teacher,
                weekday=5,
                start_time=f"{h:02d}:00",
                end_time=f"{h + 1:02d}:00",
                room="",
            ),
            format="json",
        )
    r = c.get(f"{URL}suggest/?group={g.id}&teacher={teacher.id}&minutes=45")
    assert r.status_code == 200
    s = r.json()
    assert s and all(x["weekday"] != 5 for x in s)
    # every suggestion is really accepted by the create endpoint (no conflicts)
    first = s[0]
    assert (
        c.post(
            URL,
            _body(
                g,
                course,
                teacher,
                weekday=first["weekday"],
                start_time=first["start_time"],
                end_time=first["end_time"],
                room="",
            ),
            format="json",
        ).status_code
        == 201
    )
    # not for teachers / other roles; other tenant's group 404
    assert (
        _client(teacher).get(f"{URL}suggest/?group={g.id}&teacher={teacher.id}").status_code == 403
    )
    g2, *_ = _setup()
    assert c.get(f"{URL}suggest/?group={g2.id}&teacher={teacher.id}").status_code == 404
