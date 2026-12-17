import pytest

from apps.accounts.models import ParentChild
from apps.notifications.models import Notification

from .factories import EnrollmentFactory, GroupFactory, StudentUserFactory, UserFactory
from .test_at_risk import _client, _teacher_with_course

pytestmark = pytest.mark.django_db
T = "/api/v1/messaging/threads/"


def _world():
    g = GroupFactory()
    t = g.tenant
    teacher = _teacher_with_course(g)
    st = EnrollmentFactory(group=g).student
    parent = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=parent, student=st)
    return g, t, teacher, st, parent


def test_contacts_flow_read_and_notify():
    g, t, teacher, st, parent = _world()
    cp = _client(parent)
    contacts = cp.get("/api/v1/messaging/contacts/").json()
    assert [c["user_id"] for c in contacts] == [str(teacher.id)]
    r = cp.post(
        T, {"user_id": str(teacher.id), "student_id": str(st.id), "body": "مرحبا"}, format="json"
    )
    assert r.status_code == 201
    tid = r.json()["thread_id"]
    assert Notification.objects.filter(user=teacher, title="رسالة جديدة").count() == 1
    ct = _client(teacher)
    assert ct.get(T).json()[0]["unread"] == 1
    d = ct.get(f"{T}{tid}/").json()
    assert d["messages"][0]["body"] == "مرحبا" and d["messages"][0]["mine"] is False
    assert ct.get(T).json()[0]["unread"] == 0  # read
    assert ct.post(f"{T}{tid}/", {"body": "أهلا"}, format="json").status_code == 201
    assert len(cp.get(f"{T}{tid}/").json()["messages"]) == 2
    # reuse of same thread
    r2 = cp.post(
        T, {"user_id": str(teacher.id), "student_id": str(st.id), "body": "x"}, format="json"
    )
    assert r2.json()["thread_id"] == tid


def test_isolation_and_validation():
    g, t, teacher, st, parent = _world()
    other_parent = UserFactory(tenant=t, role="PARENT")
    other_teacher = _teacher_with_course(GroupFactory(tenant=t))
    # parent cannot message a teacher who doesn't teach the child
    r = _client(parent).post(
        T, {"user_id": str(other_teacher.id), "student_id": str(st.id), "body": "x"}, format="json"
    )
    assert r.status_code == 403
    # unlinked parent cannot message about someone else's child
    r = _client(other_parent).post(
        T, {"user_id": str(teacher.id), "student_id": str(st.id), "body": "x"}, format="json"
    )
    assert r.status_code == 403
    # empty / too long
    c = _client(parent)
    assert (
        c.post(
            T, {"user_id": str(teacher.id), "student_id": str(st.id), "body": "  "}, format="json"
        ).status_code
        == 400
    )
    assert (
        c.post(
            T,
            {"user_id": str(teacher.id), "student_id": str(st.id), "body": "x" * 2001},
            format="json",
        ).status_code
        == 400
    )
    tid = c.post(
        T, {"user_id": str(teacher.id), "student_id": str(st.id), "body": "hi"}, format="json"
    ).json()["thread_id"]
    # outsiders (other parent, other teacher, student, other tenant) get 404/403
    assert _client(other_parent).get(f"{T}{tid}/").status_code == 404
    assert _client(other_teacher).get(f"{T}{tid}/").status_code == 404
    assert _client(StudentUserFactory(tenant=t)).get(T).status_code == 403
    g2, t2, te2, st2, p2 = _world()
    assert _client(te2).get(f"{T}{tid}/").status_code == 404
    # link removed -> cannot send anymore
    ParentChild.objects.filter(parent=parent).delete()
    assert c.post(f"{T}{tid}/", {"body": "x"}, format="json").status_code == 403


def test_send_is_rate_limited():
    from django.core.cache import cache

    cache.clear()
    g, t, teacher, st, parent = _world()
    c = _client(parent)
    body = {"user_id": str(teacher.id), "student_id": str(st.id), "body": "x"}
    codes = [c.post(T, body, format="json").status_code for _ in range(32)]
    assert codes[0] == 201 and codes[-1] == 429
    # reading is not throttled
    assert c.get(T).status_code == 200


def test_contacts_include_whole_grade_teacher_but_not_other_grade():
    from apps.people.models import TeacherAssignment

    from .factories import CourseFactory, GradeFactory, TeacherUserFactory

    g, t, teacher, st, parent = _world()
    whole = TeacherUserFactory(tenant=t)
    TeacherAssignment.objects.create(
        tenant=t,
        teacher=whole,
        course=CourseFactory(tenant=t, grade=g.grade, academic_year=g.academic_year),
    )
    other_grade = TeacherUserFactory(tenant=t)
    TeacherAssignment.objects.create(
        tenant=t,
        teacher=other_grade,
        course=CourseFactory(tenant=t, grade=GradeFactory(tenant=t), academic_year=g.academic_year),
    )
    ids = {c["user_id"] for c in _client(parent).get("/api/v1/messaging/contacts/").json()}
    assert ids == {str(teacher.id), str(whole.id)}


def test_abuse_inputs_rejected():
    g, t, teacher, st, parent = _world()
    base = {"user_id": str(teacher.id), "student_id": str(st.id)}
    for body in ("", "   ", "x" * 200_000):
        r = _client(parent).post(T, {**base, "body": body}, format="json")
        assert r.status_code == 400, (len(body), r.status_code)
