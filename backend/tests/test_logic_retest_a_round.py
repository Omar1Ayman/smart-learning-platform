"""Logic retest A round: duplicate student/guardian reuse, dashboard
attempts, attendance unmarked/cancel/tenant timezone."""

import pytest
from django.utils import timezone

from apps.accounts.models import ParentChild, User
from apps.attendance.models import AttendanceRecord, AttendanceSession
from apps.dashboard.services import student_dashboard
from apps.exam_engine.models import ExamAttempt

from .conftest import login_as
from .factories import (
    AcademicYearFactory,
    AssessmentFactory,
    EnrollmentFactory,
    GroupFactory,
    TenantFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db

GUARDIAN_PHONE = "01005550923"


def _create_student(client, first, last="منطق", phone="01005550924"):
    return client.post(
        "/api/v1/users/",
        {
            "role": "STUDENT",
            "first_name": first,
            "last_name": last,
            "phone": phone,
            "parent_name": "ولي منطق",
            "parent_phone": GUARDIAN_PHONE,
        },
        format="json",
    )


def test_exact_duplicate_student_rejected_and_sibling_reuses_guardian(api_client):
    tenant = TenantFactory()
    admin = UserFactory(tenant=tenant, role="ADMIN")
    client = login_as(api_client, admin)

    first = _create_student(client, "إعادة")
    assert first.status_code == 201, first.data
    assert first.data["guardian_link_status"] == "created_and_linked"
    guardians = User.objects.filter(tenant=tenant, role="PARENT", phone=GUARDIAN_PHONE)
    assert guardians.count() == 1
    guardian = guardians.get()
    assert ParentChild.objects.filter(parent=guardian).count() == 1

    # Exact repeat: same name + guardian + student phone -> rejected,
    # nothing created (student phone uniqueness also fires).
    repeat = _create_student(client, "إعادة")
    assert repeat.status_code == 400, repeat.data
    assert User.objects.filter(tenant=tenant, role="STUDENT").count() == 1

    # Same identity without the student phone: duplicate check fires.
    repeat2 = client.post(
        "/api/v1/users/",
        {
            "role": "STUDENT",
            "first_name": "إعادة",
            "last_name": "منطق",
            "parent_name": "ولي منطق",
            "parent_phone": GUARDIAN_PHONE,
        },
        format="json",
    )
    assert repeat2.status_code == 400, repeat2.data
    assert "مسجل بالفعل" in str(repeat2.data)
    assert User.objects.filter(tenant=tenant, role="STUDENT").count() == 1

    # Sibling: different name/phone, same guardian -> succeeds, linked
    # to the SAME guardian account, no duplicate guardian.
    sibling = _create_student(client, "أخت", phone="01005550925")
    assert sibling.status_code == 201, sibling.data
    assert sibling.data["guardian_link_status"] == "linked_existing"
    assert User.objects.filter(tenant=tenant, role="PARENT").count() == 1
    assert ParentChild.objects.filter(parent=guardian).count() == 2


def test_delete_student_reports_guardian_kept_for_siblings(api_client):
    tenant = TenantFactory()
    admin = UserFactory(tenant=tenant, role="ADMIN")
    client = login_as(api_client, admin)
    _create_student(client, "إعادة")
    sibling = _create_student(client, "أخت", phone="01005550925")
    guardian = User.objects.get(tenant=tenant, role="PARENT")

    resp = client.delete(f"/api/v1/users/{sibling.data['id']}/")
    assert resp.status_code == 200, resp.data
    assert resp.data["guardian_deactivated"] == 0
    assert resp.data["guardian_kept"] == 1
    assert "مرتبطًا بطلاب آخرين" in resp.data["detail"]
    guardian.refresh_from_db()
    assert guardian.is_active


def test_dashboard_upcoming_carries_attempts_and_latest(api_client):
    tenant = TenantFactory()
    year = AcademicYearFactory(tenant=tenant)
    group = GroupFactory(tenant=tenant, academic_year=year)
    student = UserFactory(tenant=tenant, role="STUDENT")
    EnrollmentFactory(tenant=tenant, student=student, group=group, academic_year=year)
    assessment = AssessmentFactory(
        tenant=tenant, status="PUBLISHED", max_attempts=1,
        starts_at=timezone.now() - timezone.timedelta(hours=1),
        ends_at=timezone.now() + timezone.timedelta(days=1),
    )
    from apps.assessments.models import AssessmentTarget

    AssessmentTarget.objects.create(
        tenant=tenant, assessment=assessment,
        target_type="GROUP", group=group,
    )
    ExamAttempt.objects.create(
        tenant=tenant, assessment=assessment, student=student,
        status=ExamAttempt.Status.GRADED,
        submitted_at=timezone.now(), score=10, max_score=10,
    )
    data = student_dashboard(tenant, student)
    row = next(a for a in data["upcoming"] if a["id"] == assessment.id)
    assert row["attempts_used"] == 1
    assert row["my_attempts_used"] == 1
    assert row["has_in_progress_attempt"] is False
    assert row["latest_attempt"]["status"] == "GRADED"


def _open_session_with_records(tenant):
    group = GroupFactory(tenant=tenant)
    group.academic_year.activate()
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    session = AttendanceSession.objects.create(
        tenant=tenant, group=group, teacher=teacher,
        date=timezone.localdate(timezone=tenant.tzinfo),
        start_time="14:43", end_time="15:28",
        status=AttendanceSession.Status.OPEN,
    )
    present = UserFactory(tenant=tenant, role="STUDENT")
    unmarked = UserFactory(tenant=tenant, role="STUDENT")
    AttendanceRecord.objects.create(
        tenant=tenant, session=session, student=present,
        status="PRESENT", check_in_method="MANUAL",
    )
    AttendanceRecord.objects.create(
        tenant=tenant, session=session, student=unmarked,
        status="ABSENT", check_in_method="AUTO",
    )
    return session, present, unmarked


def test_unmarked_is_not_absent_until_close(api_client):
    tenant = TenantFactory()
    admin = UserFactory(tenant=tenant, role="ADMIN")
    session, _present, unmarked = _open_session_with_records(tenant)
    client = login_as(api_client, admin)

    resp = client.get(f"/api/v1/attendance/sessions/{session.id}/")
    assert resp.status_code == 200, resp.data
    assert resp.data["absent_count"] == 0
    assert resp.data["unmarked_count"] == 1
    assert resp.data["present_count"] == 1

    records = client.get(f"/api/v1/attendance/sessions/{session.id}/records/")
    rows = records.data["results"] if isinstance(records.data, dict) else records.data
    row = next(r for r in rows if str(r["student"]) == str(unmarked.id))
    assert row["display_status"] == "UNMARKED"
    assert row["is_unmarked"] is True


def test_cancel_open_session_does_not_mark_absent(api_client):
    tenant = TenantFactory()
    admin = UserFactory(tenant=tenant, role="ADMIN")
    session, _present, unmarked = _open_session_with_records(tenant)
    client = login_as(api_client, admin)

    resp = client.post(
        f"/api/v1/attendance/sessions/{session.id}/cancel/",
        {"reason": "جلسة بالخطأ"}, format="json",
    )
    assert resp.status_code == 200, resp.data
    assert resp.data["status"] == "CANCELLED"
    assert "جلسة بالخطأ" in resp.data["notes"]
    record = AttendanceRecord.objects.get(session=session, student=unmarked)
    assert record.check_in_method == "AUTO"
    assert record.marked_by_id is None
    # Cancelled session counts nobody absent.
    detail = client.get(f"/api/v1/attendance/sessions/{session.id}/")
    assert detail.data["absent_count"] == 0
    assert detail.data["unmarked_count"] == 1


def test_tenant_timezone_default_and_validation():
    tenant = TenantFactory()
    assert tenant.timezone_name == "Africa/Cairo"
    tenant.settings = {"general_policy": {"timezone": "Asia/Riyadh"}}
    assert tenant.timezone_name == "Asia/Riyadh"
    tenant.settings = {"general_policy": {"timezone": "Not/AZone"}}
    assert tenant.timezone_name == "Africa/Cairo"
