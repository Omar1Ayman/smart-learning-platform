"""Parent attendance history must stay linked-child scoped and final-only."""

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import ParentChild
from apps.attendance.models import AttendanceRecord, AttendanceSession

from .conftest import login_as
from .factories import GroupFactory, StudentUserFactory, TeacherUserFactory, UserFactory

pytestmark = pytest.mark.django_db


def test_parent_sees_only_linked_child_attendance_from_closed_sessions(api_client):
    group = GroupFactory()
    student = StudentUserFactory(tenant=group.tenant)
    unrelated_student = StudentUserFactory(tenant=group.tenant)
    parent = UserFactory(tenant=group.tenant, role="PARENT")
    unrelated_parent = UserFactory(tenant=group.tenant, role="PARENT")
    teacher = TeacherUserFactory(tenant=group.tenant)
    ParentChild.objects.create(
        tenant=group.tenant,
        parent=parent,
        student=student,
        relationship=ParentChild.Relationship.GUARDIAN,
    )

    closed_session = AttendanceSession.objects.create(
        tenant=group.tenant,
        group=group,
        teacher=teacher,
        date=timezone.localdate(),
        start_time="09:00",
        end_time="10:00",
        status=AttendanceSession.Status.CLOSED,
    )
    open_session = AttendanceSession.objects.create(
        tenant=group.tenant,
        group=group,
        teacher=teacher,
        date=timezone.localdate(),
        start_time="10:00",
        end_time="11:00",
        status=AttendanceSession.Status.OPEN,
    )
    AttendanceRecord.objects.create(
        tenant=group.tenant,
        session=closed_session,
        student=student,
        status=AttendanceRecord.Status.PRESENT,
    )
    AttendanceRecord.objects.create(
        tenant=group.tenant,
        session=open_session,
        student=student,
        status=AttendanceRecord.Status.ABSENT,
    )
    for days_ago in range(1, 21):
        past_session = AttendanceSession.objects.create(
            tenant=group.tenant,
            group=group,
            teacher=teacher,
            date=timezone.localdate() - timedelta(days=days_ago),
            start_time="09:00",
            end_time="10:00",
            status=AttendanceSession.Status.CLOSED,
        )
        AttendanceRecord.objects.create(
            tenant=group.tenant,
            session=past_session,
            student=student,
            status=AttendanceRecord.Status.PRESENT,
        )
    AttendanceRecord.objects.create(
        tenant=group.tenant,
        session=closed_session,
        student=unrelated_student,
        status=AttendanceRecord.Status.ABSENT,
    )

    client = login_as(api_client, parent)
    children_response = client.get("/api/v1/parent/children/")
    detail_response = client.get(f"/api/v1/parent/children/{student.id}/")

    assert children_response.status_code == 200
    assert len(children_response.data) == 1
    assert children_response.data[0]["id"] == str(student.id)
    assert children_response.data[0]["attendance_pct"] == 100.0
    assert children_response.data[0]["attendance_total_sessions"] == 21
    assert detail_response.status_code == 200
    assert len(detail_response.data["recent_attendance"]) == 20
    assert detail_response.data["attendance"]["total_sessions"] == 21
    assert detail_response.data["recent_attendance"][0]["status"] == "PRESENT"

    unrelated_client = login_as(api_client, unrelated_parent)
    denied_response = unrelated_client.get(f"/api/v1/parent/children/{student.id}/")
    assert denied_response.status_code == 404
