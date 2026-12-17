"""Announcements, owner/admin messages, student attendance/fees,
parent absence excuses + child selectors, teacher gradebook."""

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import ParentChild
from apps.attendance.models import AttendanceRecord, AttendanceSession
from apps.notifications.models import Notification

from .factories import EnrollmentFactory, GroupFactory, TeacherUserFactory, UserFactory
from .test_at_risk import _client, _exam, _teacher_with_course

pytestmark = pytest.mark.django_db
ANN = "/api/v1/messaging/announcements/"


def _world():
    g = GroupFactory()
    t = g.tenant
    teacher = _teacher_with_course(g)
    student = EnrollmentFactory(group=g).student
    other_student = EnrollmentFactory(group=g).student
    parent = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=parent, student=student)
    owner = UserFactory(tenant=t, role="OWNER")
    return g, t, teacher, student, other_student, parent, owner


def test_admin_announcement_school_and_group_audiences():
    g, t, teacher, student, other, parent, owner = _world()
    outsider = UserFactory(role="STUDENT")  # other tenant
    r = _client(owner).post(
        ANN, {"title": "إجازة", "body": "غدًا إجازة", "audience": "SCHOOL"}, format="json"
    )
    assert r.status_code == 201, r.data
    assert r.data["recipient_count"] == 4  # teacher, 2 students, parent (not sender)
    for u in (teacher, student, parent):
        rows = _client(u).get(ANN).json()
        assert [x["title"] for x in rows] == ["إجازة"] and rows[0]["is_recipient"]
    assert _client(outsider).get(ANN).json() == []
    assert Notification.objects.filter(user=student, type="ANNOUNCEMENT").count() == 1
    # read marking is per recipient
    aid = r.data["id"]
    assert _client(student).post(f"{ANN}{aid}/read/").status_code == 200
    assert _client(student).get(ANN).json()[0]["read_at"] is not None
    assert _client(parent).get(ANN).json()[0]["read_at"] is None
    # sender sees it as sent, not as recipient
    mine = _client(owner).get(ANN).json()[0]
    assert mine["mine"] and not mine["is_recipient"]


def test_teacher_announces_only_to_own_groups():
    g, t, teacher, student, other, parent, owner = _world()
    other_group = GroupFactory(tenant=t)
    EnrollmentFactory(group=other_group)
    c = _client(teacher)
    # school-wide is admin-only
    assert c.post(ANN, {"title": "x", "body": "y", "audience": "SCHOOL"}, format="json").status_code == 403
    # other teacher's group
    r = c.post(
        ANN,
        {"title": "x", "body": "y", "audience": "GROUP_ALL", "group_id": str(other_group.id)},
        format="json",
    )
    assert r.status_code == 403
    # own group: students + their parents
    r = c.post(
        ANN,
        {"title": "واجب", "body": "حل ص ٥", "audience": "GROUP_ALL", "group_id": str(g.id)},
        format="json",
    )
    assert r.status_code == 201 and r.data["recipient_count"] == 3
    assert _client(parent).get(ANN).json()[0]["title"] == "واجب"
    # students/parents cannot send; group required for group audiences
    assert _client(student).post(ANN, {"title": "x", "body": "y", "audience": "SCHOOL"}, format="json").status_code == 403
    assert _client(owner).post(ANN, {"title": "x", "body": "y", "audience": "GROUP"}, format="json").status_code == 400
    # cross-tenant group id is 404, never resolved
    g2 = GroupFactory()
    assert _client(owner).post(
        ANN, {"title": "x", "body": "y", "audience": "GROUP", "group_id": str(g2.id)}, format="json"
    ).status_code == 404


def test_owner_admin_can_read_and_reply_in_threads_but_not_start():
    g, t, teacher, student, other, parent, owner = _world()
    tid = _client(parent).post(
        "/api/v1/messaging/threads/",
        {"user_id": str(teacher.id), "student_id": str(student.id), "body": "مرحبا"},
        format="json",
    ).json()["thread_id"]
    co = _client(owner)
    assert [x["id"] for x in co.get("/api/v1/messaging/threads/").json()] == [tid]
    detail = co.get(f"/api/v1/messaging/threads/{tid}/").json()
    assert detail["messages"][0]["body"] == "مرحبا"
    # admin reading does not consume the teacher's unread state
    assert _client(teacher).get("/api/v1/messaging/threads/").json()[0]["unread"] == 1
    assert co.post(f"/api/v1/messaging/threads/{tid}/", {"body": "من الإدارة"}, format="json").status_code == 201
    assert Notification.objects.filter(user=teacher, title="رسالة جديدة").count() == 2
    assert Notification.objects.filter(user=parent, title="رسالة جديدة").count() == 1
    # starting a new thread stays teacher<->parent
    assert co.post(
        "/api/v1/messaging/threads/",
        {"user_id": str(teacher.id), "student_id": str(student.id), "body": "x"},
        format="json",
    ).status_code == 403
    # other tenant's owner sees nothing
    assert _client(UserFactory(role="OWNER")).get(f"/api/v1/messaging/threads/{tid}/").status_code == 404


def _session(group, teacher, student, status, days_ago=1):
    s = AttendanceSession.objects.create(
        tenant=group.tenant, group=group, teacher=teacher,
        date=timezone.localdate() - timedelta(days=days_ago),
        start_time="09:00", end_time="10:00", status="CLOSED",
    )
    return AttendanceRecord.objects.create(
        tenant=group.tenant, session=s, student=student, status=status
    )


def test_student_my_attendance_and_fees_and_parent_child_selector():
    g, t, teacher, student, other, parent, owner = _world()
    _session(g, teacher, student, "PRESENT", 2)
    _session(g, teacher, student, "ABSENT", 1)
    _session(g, teacher, other, "PRESENT", 1)
    mine = _client(student).get("/api/v1/attendance/my/").json()
    assert mine["summary"]["total"] == 2 and mine["summary"]["percentage"] == 50.0
    assert _client(teacher).get("/api/v1/attendance/my/").status_code == 403
    # parent must name a linked child
    assert _client(parent).get("/api/v1/attendance/my/").status_code == 400
    assert _client(parent).get(f"/api/v1/attendance/my/?student={other.id}").status_code == 404
    assert _client(parent).get(f"/api/v1/attendance/my/?student={student.id}").json()["summary"]["total"] == 2

    future = (timezone.localdate() + timedelta(days=7)).isoformat()
    co = _client(owner)
    for sid, amt in ((student.id, "100"), (other.id, "200")):
        co.post("/api/v1/fees/charges/", {"title": "رسوم", "amount": amt, "due_date": future, "student_id": str(sid)}, format="json")
    assert [r["amount"] for r in _client(student).get("/api/v1/fees/my/").json()] == ["100.00"]
    assert [r["student_id"] for r in _client(parent).get("/api/v1/fees/my/").json()] == [str(student.id)]
    assert _client(parent).get(f"/api/v1/fees/my/?student={other.id}").json() == []
    assert _client(teacher).get("/api/v1/fees/my/").status_code == 403


def test_parent_absence_excuse_flow_and_approval_excuses_records():
    g, t, teacher, student, other, parent, owner = _world()
    rec = _session(g, teacher, student, "ABSENT", 1)
    day = (timezone.localdate() - timedelta(days=1)).isoformat()
    body = {"student_id": str(student.id), "date_from": day, "date_to": day, "reason": "مرض"}
    # unlinked child / reversed range / duplicate pending
    assert _client(parent).post("/api/v1/attendance/excuses/", {**body, "student_id": str(other.id)}, format="json").status_code == 404
    assert _client(parent).post("/api/v1/attendance/excuses/", {**body, "date_to": "2020-01-01"}, format="json").status_code == 400
    r = _client(parent).post("/api/v1/attendance/excuses/", body, format="json")
    assert r.status_code == 201, r.data
    assert _client(parent).post("/api/v1/attendance/excuses/", body, format="json").status_code == 400
    assert Notification.objects.filter(user=owner, title="عذر غياب جديد").count() == 1
    assert Notification.objects.filter(user=teacher, title="عذر غياب جديد").count() == 1
    # student cannot submit; unrelated teacher cannot review
    assert _client(student).get("/api/v1/attendance/excuses/").status_code == 403
    stranger = TeacherUserFactory(tenant=t)
    eid = r.data["id"]
    assert _client(stranger).get("/api/v1/attendance/excuses/").json() == []
    assert _client(stranger).post(f"/api/v1/attendance/excuses/{eid}/review/", {"status": "APPROVED"}, format="json").status_code == 403
    # own teacher approves -> record becomes EXCUSED, parent notified, no re-review
    out = _client(teacher).post(f"/api/v1/attendance/excuses/{eid}/review/", {"status": "APPROVED", "note": "سلامته"}, format="json")
    assert out.status_code == 200 and out.data["records_excused"] == 1
    rec.refresh_from_db()
    assert rec.status == "EXCUSED"
    assert _client(parent).get("/api/v1/attendance/excuses/").json()[0]["status"] == "APPROVED"
    assert Notification.objects.filter(user=parent, title="تم قبول عذر الغياب").count() == 1
    assert _client(owner).post(f"/api/v1/attendance/excuses/{eid}/review/", {"status": "REJECTED"}, format="json").status_code == 400


def test_teacher_gradebook_roster_scope_and_matrix():
    g, t, teacher, student, other, parent, owner = _world()
    other_group = GroupFactory(tenant=t)
    EnrollmentFactory(group=other_group)
    _session(g, teacher, student, "PRESENT", 1)
    _exam(t, student, 8)
    _exam(t, student, 6)
    data = _client(teacher).get("/api/v1/teacher/gradebook/").json()
    assert [x["id"] for x in data["groups"]] == [str(g.id)]
    row = next(s for s in data["students"] if s["student_id"] == str(student.id))
    assert row["attendance"]["percentage"] == 100.0
    assert row["exams"] == {"graded": 2, "avg_percentage": 70.0}
    assert sorted(row["cells"].values()) == [60.0, 80.0]
    assert len(data["assessments"]) == 2
    # cannot open another group; student/parent blocked; admin sees all
    assert _client(teacher).get(f"/api/v1/teacher/gradebook/?group={other_group.id}").status_code == 404
    assert _client(student).get("/api/v1/teacher/gradebook/").status_code == 403
    assert len(_client(owner).get("/api/v1/teacher/gradebook/").json()["groups"]) == 2


def test_timetable_parent_child_selector():
    from apps.timetable.models import TimetableSlot

    from .factories import CourseFactory

    g, t, teacher, student, other, parent, owner = _world()
    g2 = GroupFactory(tenant=t, grade=g.grade, academic_year=g.academic_year)
    sibling = EnrollmentFactory(group=g2).student
    ParentChild.objects.create(tenant=t, parent=parent, student=sibling)
    course = CourseFactory(tenant=t, grade=g.grade, academic_year=g.academic_year)
    for grp, wd in ((g, 0), (g2, 1)):
        TimetableSlot.objects.create(
            tenant=t, group=grp, course=course, teacher=teacher, weekday=wd,
            start_time="09:00", end_time="09:45",
        )
    cp = _client(parent)
    assert len(cp.get("/api/v1/timetable/").json()) == 2
    only = cp.get(f"/api/v1/timetable/?student={sibling.id}").json()
    assert [s["group"] for s in only] == [str(g2.id)]
    assert cp.get(f"/api/v1/timetable/?student={other.id}").json() == []


def test_create_student_with_parent_contact_and_staff_rejected():
    g, t, teacher, student, other, parent, owner = _world()
    co = _client(owner)
    r = co.post("/api/v1/users/", {
        "email": "new-student@example.test", "role": "STUDENT",
        "first_name": "جديد", "last_name": "طالب",
        "parent_name": "ولي", "parent_email": "dad@example.test", "parent_phone": "0100",
    }, format="json")
    assert r.status_code == 201, r.data
    from apps.accounts.models import User
    created = User.objects.get(email="new-student@example.test")
    assert created.parent_email == "dad@example.test" and created.last_name == "طالب"
    r = co.post("/api/v1/users/", {
        "email": "new-teacher@example.test", "role": "TEACHER",
        "first_name": "معلم", "parent_email": "dad@example.test",
    }, format="json")
    assert r.status_code == 400
