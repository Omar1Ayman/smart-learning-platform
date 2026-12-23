"""Backend ops audit round: homework delete/archive + ordering, announcement
delete, attendance close-confirm/quick-start/canonical rate, student-delete
guardian deactivation, duplicate-phone Arabic errors, Arabic notification
formatting."""

from datetime import UTC, datetime, time, timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import ParentChild, User
from apps.attendance.models import AttendanceRecord, AttendanceSession
from apps.common.utils import arabic_datetime, arabic_number
from apps.messaging.models import Announcement, AnnouncementRecipient
from apps.notifications.models import Notification
from apps.school_ops.models import Homework, HomeworkSubmission
from apps.timetable.models import TimetableSlot

from .conftest import login_as
from .factories import (
    CourseFactory,
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherAssignmentFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def _setup():
    group = GroupFactory()
    tenant = group.tenant
    group.academic_year.activate()
    owner = UserFactory(tenant=tenant, role="OWNER")
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    student = StudentUserFactory(
        tenant=tenant, first_name="طالب", last_name="أول"
    )
    EnrollmentFactory(
        tenant=tenant, student=student, group=group,
        academic_year=group.academic_year, status="ACTIVE",
    )
    return locals()


def _assign(teacher, group):
    course = CourseFactory(
        tenant=group.tenant, grade=group.grade,
        academic_year=group.academic_year,
    )
    assignment = TeacherAssignmentFactory(
        tenant=group.tenant, teacher=teacher, course=course
    )
    assignment.groups.add(group)
    return assignment


def _homework(s, title="واجب", **kw):
    return Homework.objects.create(
        tenant=s["tenant"], group=s["group"], title=title,
        due_at=timezone.now() + timedelta(days=1), status="PUBLISHED",
        created_by=s["teacher"], **kw,
    )


# ------------------------------------------------------------------ homework
def test_homework_delete_without_submissions_hard_deletes(api_client):
    s = _setup()
    hw = _homework(s)
    client = login_as(api_client, s["owner"])
    resp = client.delete(f"/api/v1/homework/{hw.id}/")
    assert resp.status_code == 200, resp.data
    assert resp.data["deleted"] is True and resp.data["archived"] is False
    assert not Homework.objects.filter(id=hw.id).exists()


def test_homework_delete_with_submissions_archives_and_hides(api_client):
    s = _setup()
    hw = _homework(s)
    HomeworkSubmission.objects.create(
        tenant=s["tenant"], homework=hw, student=s["student"], text="حل"
    )
    client = login_as(api_client, s["owner"])
    resp = client.delete(f"/api/v1/homework/{hw.id}/")
    assert resp.status_code == 200, resp.data
    assert resp.data["archived"] is True and resp.data["deleted"] is False
    assert "تسليمات" in resp.data["detail"]
    hw.refresh_from_db()
    assert hw.status == Homework.Status.ARCHIVED
    assert hw.submissions.count() == 1  # retained for records
    assert client.get("/api/v1/homework/").data == []
    assert client.get(f"/api/v1/homework/{hw.id}/").status_code == 404


def test_homework_delete_permissions(api_client):
    s = _setup()
    hw = _homework(s)
    other_teacher = UserFactory(tenant=s["tenant"], role="TEACHER")
    client = login_as(api_client, other_teacher)
    assert client.delete(f"/api/v1/homework/{hw.id}/").status_code == 403
    student_client = login_as(api_client, s["student"])
    assert student_client.delete(f"/api/v1/homework/{hw.id}/").status_code == 403
    # Creator teacher may delete even without a group assignment.
    creator_client = login_as(api_client, s["teacher"])
    assert creator_client.delete(f"/api/v1/homework/{hw.id}/").status_code == 200


def test_homework_list_newest_first(api_client):
    s = _setup()
    first = _homework(s, title="قديم")
    second = _homework(s, title="جديد")
    Homework.objects.filter(id=first.id).update(
        created_at=timezone.now() - timedelta(days=2),
        due_at=timezone.now() + timedelta(hours=1),
    )
    client = login_as(api_client, s["owner"])
    rows = client.get("/api/v1/homework/").data
    assert [r["id"] for r in rows] == [str(second.id), str(first.id)]


def test_arabic_formatters_and_homework_notification_timezone(api_client):
    # 18:00 UTC = 20:00 Africa/Cairo — never notify the UTC hour.
    due = datetime(2026, 12, 24, 18, 0, tzinfo=UTC)
    assert arabic_datetime(due) == "٢٤ ديسمبر ٢٠٢٦، ٨:٠٠ م"
    assert arabic_number("10.00") == "١٠"
    assert arabic_number("8.50") == "٨٫٥"

    s = _setup()
    future_due = (timezone.now() + timedelta(days=3)).replace(
        hour=18, minute=0, second=0, microsecond=0
    )
    client = login_as(api_client, s["owner"])
    resp = client.post("/api/v1/homework/", {
        "title": "واجب", "group_id": str(s["group"].id),
        "due_at": future_due.isoformat(),
    }, format="json")
    assert resp.status_code == 201, resp.data
    note = Notification.objects.filter(user=s["student"], type="HOMEWORK_NEW").get()
    assert note.message == f"الموعد النهائي {arabic_datetime(future_due)}"
    assert "18:00" not in note.message


def test_homework_grade_arabic_numerals(api_client):
    s = _setup()
    hw = _homework(s)
    sub = HomeworkSubmission.objects.create(
        tenant=s["tenant"], homework=hw, student=s["student"], text="حل"
    )
    client = login_as(api_client, s["owner"])
    bad = client.post(
        f"/api/v1/homework/{hw.id}/submissions/{sub.id}/grade/",
        {"score": "11"}, format="json",
    )
    assert bad.status_code == 400
    assert bad.data["detail"] == "الدرجة يجب أن تكون بين ٠ و١٠."
    ok = client.post(
        f"/api/v1/homework/{hw.id}/submissions/{sub.id}/grade/",
        {"score": "8.5"}, format="json",
    )
    assert ok.status_code == 200, ok.data
    note = Notification.objects.filter(
        user=s["student"], type="HOMEWORK_GRADED"
    ).get()
    assert note.message == "الدرجة ٨٫٥ من ١٠"


# -------------------------------------------------------------- announcements
def test_announcement_delete_permissions_and_cleanup(api_client):
    s = _setup()
    client = login_as(api_client, s["owner"])
    created = client.post("/api/v1/messaging/announcements/", {
        "title": "تنبيه", "body": "نص", "audience": "SCHOOL",
    }, format="json")
    assert created.status_code == 201, created.data
    ann_id = created.data["id"]
    assert AnnouncementRecipient.objects.filter(announcement_id=ann_id).exists()
    assert Notification.objects.filter(
        link=f"/messages?announcement={ann_id}"
    ).exists()

    # A recipient who is neither sender nor admin cannot delete.
    student_client = login_as(api_client, s["student"])
    assert student_client.delete(
        f"/api/v1/messaging/announcements/{ann_id}/"
    ).status_code == 403

    # Cross-tenant admin gets 404, not 403 (no existence leak).
    other_group = GroupFactory()
    other_group.academic_year.activate()
    other_owner = UserFactory(tenant=other_group.tenant, role="OWNER")
    other_client = login_as(api_client, other_owner)
    assert other_client.delete(
        f"/api/v1/messaging/announcements/{ann_id}/"
    ).status_code == 404

    owner_client = login_as(api_client, s["owner"])
    resp = owner_client.delete(f"/api/v1/messaging/announcements/{ann_id}/")
    assert resp.status_code == 200, resp.data
    assert resp.data["deleted"] is True
    assert resp.data["notifications_deleted"] >= 1
    assert not Announcement.objects.filter(id=ann_id).exists()
    assert not AnnouncementRecipient.objects.filter(announcement_id=ann_id).exists()
    assert not Notification.objects.filter(
        link=f"/messages?announcement={ann_id}"
    ).exists()


# ---------------------------------------------------------------- attendance
def _open_session(s):
    session = AttendanceSession.objects.create(
        tenant=s["tenant"], group=s["group"], teacher=s["teacher"],
        date=timezone.localdate(), start_time=time(9, 0), end_time=time(9, 45),
        status=AttendanceSession.Status.OPEN, opened_at=timezone.now(),
    )
    return session


def test_attendance_close_requires_confirm_for_unmarked(api_client):
    s = _setup()
    _assign(s["teacher"], s["group"])
    session = _open_session(s)
    AttendanceRecord.objects.create(
        tenant=s["tenant"], session=session, student=s["student"],
        status="ABSENT", check_in_method="AUTO",
    )
    client = login_as(api_client, s["teacher"])
    resp = client.post(f"/api/v1/attendance/sessions/{session.id}/close/", {}, format="json")
    assert resp.status_code == 400, resp.data
    assert resp.data["unmarked_count"] == 1
    assert resp.data["unmarked_students"] == ["طالب أول"]
    session.refresh_from_db()
    assert session.status == AttendanceSession.Status.OPEN

    ok = client.post(
        f"/api/v1/attendance/sessions/{session.id}/close/",
        {"confirm_absent": True}, format="json",
    )
    assert ok.status_code == 200, ok.data
    session.refresh_from_db()
    assert session.status == AttendanceSession.Status.CLOSED


def test_attendance_close_without_unmarked_needs_no_confirm(api_client):
    s = _setup()
    session = _open_session(s)
    AttendanceRecord.objects.create(
        tenant=s["tenant"], session=session, student=s["student"],
        status="PRESENT", check_in_method="MANUAL",
    )
    client = login_as(api_client, s["owner"])
    resp = client.post(f"/api/v1/attendance/sessions/{session.id}/close/", {}, format="json")
    assert resp.status_code == 200, resp.data


def test_quick_start_teacher_via_timetable_uses_actual_time(api_client):
    s = _setup()
    # Teacher known ONLY through a timetable slot (no TeacherAssignment):
    # canonical group resolution must still let them quick-start.
    course = CourseFactory(
        tenant=s["tenant"], grade=s["group"].grade,
        academic_year=s["group"].academic_year,
    )
    TimetableSlot.objects.create(
        tenant=s["tenant"], group=s["group"], course=course,
        teacher=s["teacher"], weekday=timezone.localdate().weekday(),
        start_time=time(8, 0), end_time=time(8, 45),
    )
    before = timezone.localtime()
    client = login_as(api_client, s["teacher"])
    resp = client.post("/api/v1/attendance/sessions/quick-start/", {
        "group": str(s["group"].id),
        # Stale prefilled times from a previous session must be ignored.
        "start_time": "08:00", "end_time": "08:45",
    }, format="json")
    after = timezone.localtime()
    assert resp.status_code == 201, resp.data
    start = time.fromisoformat(resp.data["start_time"])
    end = time.fromisoformat(resp.data["end_time"])
    start_minutes = start.hour * 60 + start.minute
    assert before.hour * 60 + before.minute - 1 <= start_minutes
    assert start_minutes <= after.hour * 60 + after.minute + 1
    if not (start.hour == 23 and start.minute > 14):
        assert (end.hour * 60 + end.minute) - start_minutes == 45


def test_attendance_rate_canonical_student_and_parent(api_client):
    s = _setup()
    parent = UserFactory(tenant=s["tenant"], role="PARENT")
    ParentChild.objects.create(tenant=s["tenant"], parent=parent, student=s["student"])
    # 9 present + 1 absent + 1 excused: canonical 9/(11-1) = 90, not 81.8.
    statuses = ["PRESENT"] * 9 + ["ABSENT", "EXCUSED"]
    for i, status_value in enumerate(statuses):
        session = AttendanceSession.objects.create(
            tenant=s["tenant"], group=s["group"], teacher=s["teacher"],
            date=timezone.localdate() - timedelta(days=i + 1),
            start_time=time(9, 0), end_time=time(9, 45),
            status=AttendanceSession.Status.CLOSED,
        )
        AttendanceRecord.objects.create(
            tenant=s["tenant"], session=session, student=s["student"],
            status=status_value, check_in_method="MANUAL",
        )
    student_client = login_as(api_client, s["student"])
    mine = student_client.get("/api/v1/attendance/my/")
    assert mine.status_code == 200, mine.data
    assert mine.data["summary"]["percentage"] == 90.0
    assert mine.data["summary"]["attended"] == 9
    assert mine.data["summary"]["counted_total"] == 10

    parent_client = login_as(api_client, parent)
    children = parent_client.get("/api/v1/parent/children/")
    assert children.status_code == 200, children.data
    assert children.data[0]["attendance_pct"] == 90.0
    assert children.data[0]["attendance_attended"] == 9
    assert children.data[0]["attendance_counted_total"] == 10


# ------------------------------------------------------- student / guardian
def test_student_delete_deactivates_orphan_guardian_only(api_client):
    s = _setup()
    guardian = UserFactory(tenant=s["tenant"], role="PARENT", phone="01005550923")
    ParentChild.objects.create(tenant=s["tenant"], parent=guardian, student=s["student"])
    sibling = StudentUserFactory(tenant=s["tenant"])
    shared_guardian = UserFactory(tenant=s["tenant"], role="PARENT")
    ParentChild.objects.create(
        tenant=s["tenant"], parent=shared_guardian, student=s["student"]
    )
    ParentChild.objects.create(
        tenant=s["tenant"], parent=shared_guardian, student=sibling
    )
    client = login_as(api_client, s["owner"])
    resp = client.delete(f"/api/v1/users/{s['student'].id}/")
    assert resp.status_code == 200, resp.data
    assert resp.data["guardian_deactivated"] == 1
    guardian.refresh_from_db()
    shared_guardian.refresh_from_db()
    assert guardian.is_active is False
    assert shared_guardian.is_active is True
    assert not User.objects.filter(id=s["student"].id).exists()


def test_duplicate_guardian_phone_arabic_field_error(api_client):
    s = _setup()
    UserFactory(tenant=s["tenant"], role="PARENT", phone="01005550923")
    client = login_as(api_client, s["owner"])
    resp = client.post("/api/v1/users/", {
        "role": "STUDENT", "first_name": "طالب", "last_name": "جديد",
        "phone": "01005550923",
    }, format="json")
    assert resp.status_code == 400, resp.data
    assert "ولي أمر" in str(resp.data) and "phone" in str(resp.data)

    resp = client.post("/api/v1/users/", {
        "role": "STUDENT", "first_name": "طالب", "last_name": "جديد",
        "phone": "01009998877", "parent_phone": "01009998877",
    }, format="json")
    assert resp.status_code == 400, resp.data
    assert "ولي الأمر" in str(resp.data) and "parent_phone" in str(resp.data)
