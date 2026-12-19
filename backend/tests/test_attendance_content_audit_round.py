"""Attendance/timetable/content/messages/notifications audit round.

Root fixes: parent content scope, scan gate, manual-mark enrollment,
session history guards, quick-start validation, timetable consistency,
notification input hardening, excuse closed-only.
"""

import pytest
from django.utils import timezone

from apps.accounts.models import ParentChild
from apps.attendance.models import AbsenceExcuse, AttendanceRecord, AttendanceSession
from apps.content.models import Content
from apps.notifications.models import Notification
from apps.notifications.services import notify
from apps.platform_admin.copy_texts import DEFAULT_COPY_TEXTS

from .conftest import login_as
from .factories import (
    AcademicYearFactory,
    CourseFactory,
    EnrollmentFactory,
    GroupFactory,
    TenantFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def _content(tenant, **kw):
    kw.setdefault("title", "مادة")
    kw.setdefault("content_type", Content.ContentType.TEXT)
    kw.setdefault("text_body", "نص")
    return Content.objects.create(tenant=tenant, **kw)


def test_parent_sees_only_linked_child_published_clean_content(api_client):
    tenant = TenantFactory()
    year = AcademicYearFactory(tenant=tenant)
    group = GroupFactory(tenant=tenant, academic_year=year)
    other_group = GroupFactory(tenant=tenant, academic_year=year)
    child = UserFactory(tenant=tenant, role="STUDENT")
    EnrollmentFactory(tenant=tenant, student=child, group=group, academic_year=year)
    parent = UserFactory(tenant=tenant, role="PARENT")
    ParentChild.objects.create(tenant=tenant, parent=parent, student=child)
    visible = _content(tenant, group=group)
    _content(tenant, group=group, is_published=False)  # draft
    _content(tenant, group=other_group)  # another group
    _content(tenant, group=group, scan_status=Content.ScanStatus.INFECTED)

    client = login_as(api_client, parent)
    resp = client.get("/api/v1/content/")
    assert resp.status_code == 200
    assert [r["id"] for r in resp.data["results"]] == [str(visible.id)]


def test_student_does_not_see_pending_scan_content(api_client):
    tenant = TenantFactory()
    year = AcademicYearFactory(tenant=tenant)
    group = GroupFactory(tenant=tenant, academic_year=year)
    student = UserFactory(tenant=tenant, role="STUDENT")
    EnrollmentFactory(tenant=tenant, student=student, group=group, academic_year=year)
    _content(tenant, group=group, scan_status=Content.ScanStatus.PENDING)
    client = login_as(api_client, student)
    assert client.get("/api/v1/content/").data["count"] == 0


def _session(tenant, group, teacher, status=AttendanceSession.Status.OPEN):
    return AttendanceSession.objects.create(
        tenant=tenant, group=group, teacher=teacher,
        date=timezone.localdate(), start_time="08:00", end_time="09:00",
        status=status,
    )


def test_manual_mark_rejects_student_outside_group(api_client):
    tenant = TenantFactory()
    group = GroupFactory(tenant=tenant)
    admin = UserFactory(tenant=tenant, role="ADMIN")
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    outsider = UserFactory(tenant=tenant, role="STUDENT")
    group.academic_year.activate()
    session = _session(tenant, group, teacher)
    client = login_as(api_client, admin)
    resp = client.post(
        f"/api/v1/attendance/sessions/{session.id}/mark-manual/",
        {"student": str(outsider.id), "status": "PRESENT"}, format="json",
    )
    assert resp.status_code == 400
    assert not AttendanceRecord.objects.filter(session=session, student=outsider).exists()


def test_closed_session_cannot_be_patched_or_deleted(api_client):
    tenant = TenantFactory()
    group = GroupFactory(tenant=tenant)
    admin = UserFactory(tenant=tenant, role="ADMIN")
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    session = _session(tenant, group, teacher, AttendanceSession.Status.CLOSED)
    client = login_as(api_client, admin)
    assert client.patch(
        f"/api/v1/attendance/sessions/{session.id}/",
        {"notes": "تعديل"}, format="json",
    ).status_code == 403
    assert client.delete(f"/api/v1/attendance/sessions/{session.id}/").status_code == 403
    assert AttendanceSession.objects.filter(id=session.id).exists()


def test_quick_start_rejects_bad_mode_and_late_value(api_client):
    tenant = TenantFactory()
    group = GroupFactory(tenant=tenant)
    admin = UserFactory(tenant=tenant, role="ADMIN")
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    group.academic_year.activate()
    client = login_as(api_client, admin)
    for payload in (
        {"group": str(group.id), "teacher": str(teacher.id), "mode": "BOGUS"},
        {"group": str(group.id), "teacher": str(teacher.id),
         "late_threshold_minutes": "abc"},
        {"group": str(group.id), "teacher": str(teacher.id),
         "date": "2999-01-01"},
    ):
        resp = client.post("/api/v1/attendance/sessions/quick-start/", payload, format="json")
        assert resp.status_code == 400, payload


def test_timetable_rejects_course_from_other_grade_and_room_conflict_case(api_client):
    tenant = TenantFactory()
    year = AcademicYearFactory(tenant=tenant)
    group = GroupFactory(tenant=tenant, academic_year=year)
    other_group = GroupFactory(tenant=tenant, academic_year=year)
    admin = UserFactory(tenant=tenant, role="ADMIN")
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    teacher2 = UserFactory(tenant=tenant, role="TEACHER")
    course = CourseFactory(tenant=tenant, grade=group.grade, academic_year=year)
    wrong_course = CourseFactory(tenant=tenant, grade=other_group.grade, academic_year=year)
    client = login_as(api_client, admin)
    base = {"group": str(group.id), "teacher": str(teacher.id), "weekday": 0,
            "start_time": "08:00", "end_time": "09:00", "room": " Room 1 "}
    resp = client.post("/api/v1/timetable/", {**base, "course": str(wrong_course.id)}, format="json")
    assert resp.status_code == 400
    resp = client.post("/api/v1/timetable/", {**base, "course": str(course.id)}, format="json")
    assert resp.status_code == 201, resp.data
    assert resp.data["room"] == "Room 1"
    resp = client.post(
        "/api/v1/timetable/",
        {**base, "group": str(other_group.id), "teacher": str(teacher2.id),
         "course": str(wrong_course.id), "room": "room 1"},
        format="json",
    )
    assert resp.status_code == 400  # same room, different case/spacing


def test_notifications_hardening(api_client):
    user = UserFactory()
    n = notify(user, "SYSTEM", "x" * 400, "y" * 3000)
    assert len(n.title) == 255 and len(n.message) == 2000
    client = login_as(api_client, user)
    resp = client.post(
        "/api/v1/notifications/bulk_delete/",
        {"ids": ["not-a-uuid", str(n.id)]}, format="json",
    )
    assert resp.status_code == 200 and resp.data["deleted"] == 1
    resp = client.patch(
        "/api/v1/notifications/preferences/", {"in_app": "false"}, format="json"
    )
    assert resp.status_code == 400
    assert not Notification.objects.filter(id=n.id).exists()


def test_excuse_approval_only_excuses_closed_sessions(api_client):
    tenant = TenantFactory()
    group = GroupFactory(tenant=tenant)
    admin = UserFactory(tenant=tenant, role="ADMIN")
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    student = UserFactory(tenant=tenant, role="STUDENT")
    parent = UserFactory(tenant=tenant, role="PARENT")
    today = timezone.localdate()
    open_session = _session(tenant, group, teacher, AttendanceSession.Status.OPEN)
    AttendanceRecord.objects.create(
        tenant=tenant, session=open_session, student=student,
        status=AttendanceRecord.Status.ABSENT,
    )
    excuse = AbsenceExcuse.objects.create(
        tenant=tenant, parent=parent, student=student,
        date_from=today, date_to=today, reason="مرض",
    )
    client = login_as(api_client, admin)
    resp = client.post(
        f"/api/v1/attendance/excuses/{excuse.id}/review/",
        {"status": "APPROVED"}, format="json",
    )
    assert resp.status_code == 200
    assert resp.data["records_excused"] == 0
    assert AttendanceRecord.objects.get(session=open_session).status == "ABSENT"


def test_new_copy_keys_present():
    for key in (
        "attendance_title", "timetable_create_hint", "content_reader_subtitle",
        "messages_announcement_hint", "notifications_subtitle",
    ):
        assert DEFAULT_COPY_TEXTS[key]
