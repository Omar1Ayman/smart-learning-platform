"""Wave 16 — dashboard aggregation endpoints."""

import pytest
from django.utils import timezone

from apps.assessments.models import AssessmentTarget
from apps.attendance.models import AttendanceRecord, AttendanceSession
from apps.exam_engine.models import ExamAttempt
from apps.people.models import TeacherAssignment

from .conftest import login_as
from .factories import (
    AcademicYearFactory,
    AssessmentFactory,
    CourseFactory,
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherUserFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


# ---------- Admin ----------


def test_admin_dashboard_returns_metrics(api_client):
    tenant = UserFactory(role="OWNER").tenant
    owner = UserFactory(tenant=tenant, role="OWNER")
    StudentUserFactory(tenant=tenant)
    TeacherUserFactory(tenant=tenant)

    client = login_as(api_client, owner)
    resp = client.get("/api/v1/dashboard/admin/")
    assert resp.status_code == 200
    assert resp.data["metrics"]["total_students"] >= 1
    assert resp.data["metrics"]["total_teachers"] >= 1
    assert len(resp.data["chart"]) == 7  # 7-day series with zeros filled


def test_teacher_cannot_access_admin_dashboard(api_client):
    teacher = TeacherUserFactory()
    client = login_as(api_client, teacher)
    resp = client.get("/api/v1/dashboard/admin/")
    assert resp.status_code == 403


def test_student_cannot_access_admin_dashboard(api_client):
    student = StudentUserFactory()
    client = login_as(api_client, student)
    resp = client.get("/api/v1/dashboard/admin/")
    assert resp.status_code == 403


# ---------- Teacher ----------


def test_teacher_dashboard_counts_only_their_students(api_client):
    group = GroupFactory()
    teacher_a = TeacherUserFactory(tenant=group.tenant)
    teacher_b = TeacherUserFactory(tenant=group.tenant)
    from apps.people.models import TeacherAssignment

    from .factories import CourseFactory

    course = CourseFactory(grade=group.grade, tenant=group.tenant)
    assignment = TeacherAssignment.objects.create(
        tenant=group.tenant, teacher=teacher_a, course=course
    )
    assignment.groups.set([group])

    EnrollmentFactory(group=group, tenant=group.tenant, academic_year=group.academic_year)
    EnrollmentFactory(group=group, tenant=group.tenant, academic_year=group.academic_year)

    client = login_as(api_client, teacher_a)
    resp = client.get("/api/v1/dashboard/teacher/")
    assert resp.status_code == 200
    assert resp.data["metrics"]["my_students"] == 2


def test_teacher_dashboard_whole_grade_scope_is_year_specific(api_client):
    group = GroupFactory()
    previous_year = AcademicYearFactory(tenant=group.tenant)
    previous_year_group = GroupFactory(
        tenant=group.tenant,
        grade=group.grade,
        academic_year=previous_year,
    )
    teacher = TeacherUserFactory(tenant=group.tenant)
    TeacherAssignment.objects.create(
        tenant=group.tenant,
        teacher=teacher,
        course=CourseFactory(
            tenant=group.tenant,
            grade=group.grade,
            academic_year=group.academic_year,
        ),
    )
    current_student = StudentUserFactory(tenant=group.tenant, first_name="Current")
    previous_year_student = StudentUserFactory(tenant=group.tenant, first_name="Previous")
    EnrollmentFactory(group=group, student=current_student, tenant=group.tenant)
    EnrollmentFactory(
        group=previous_year_group,
        student=previous_year_student,
        tenant=group.tenant,
    )
    other_teacher = TeacherUserFactory(tenant=group.tenant)
    for current_group, session_teacher, student, start_time in [
        (group, teacher, current_student, "08:00"),
        (group, teacher, current_student, "09:00"),
        (previous_year_group, other_teacher, previous_year_student, "10:00"),
        (previous_year_group, other_teacher, previous_year_student, "11:00"),
    ]:
        session = AttendanceSession.objects.create(
            tenant=group.tenant,
            group=current_group,
            teacher=session_teacher,
            date=timezone.localdate(),
            start_time=start_time,
            end_time=(f"{int(start_time[:2]) + 1:02d}:{start_time[3:]}"),
            status=AttendanceSession.Status.CLOSED,
        )
        AttendanceRecord.objects.create(
            tenant=group.tenant,
            session=session,
            student=student,
            status=AttendanceRecord.Status.ABSENT,
        )

    client = login_as(api_client, teacher)
    response = client.get("/api/v1/dashboard/teacher/")

    assert response.status_code == 200
    assert response.data["metrics"]["my_students"] == 1
    assert {row["student_name"] for row in response.data["attendance"]["recent_absences"]} == {
        "Current"
    }
    assert response.data["attendance"]["repeated_absences"] == [
        {
            "student_id": str(current_student.id),
            "student_name": "Current",
            "group_id": str(group.id),
            "group_name": group.name,
            "absence_count": 2,
        }
    ]


# ---------- Student ----------


def test_student_dashboard_shows_upcoming_assessments(api_client):
    group = GroupFactory()
    student = StudentUserFactory(tenant=group.tenant)
    EnrollmentFactory(
        tenant=group.tenant, student=student, group=group, academic_year=group.academic_year
    )
    assessment = AssessmentFactory(
        tenant=group.tenant,
        status="PUBLISHED",
        ends_at=timezone.now() + timezone.timedelta(days=7),
    )
    AssessmentTarget.objects.create(
        tenant=group.tenant, assessment=assessment, target_type="GRADE", grade=group.grade
    )

    client = login_as(api_client, student)
    resp = client.get("/api/v1/dashboard/student/")
    assert resp.status_code == 200
    assert resp.data["metrics"]["upcoming_assessments"] == 1
    assert resp.data["upcoming"][0]["title"] == assessment.title


def test_student_dashboard_shows_recent_results(api_client):
    group = GroupFactory()
    student = StudentUserFactory(tenant=group.tenant)
    EnrollmentFactory(
        tenant=group.tenant, student=student, group=group, academic_year=group.academic_year
    )
    assessment = AssessmentFactory(tenant=group.tenant, status="PUBLISHED")
    ExamAttempt.objects.create(
        tenant=group.tenant,
        assessment=assessment,
        student=student,
        status="GRADED",
        max_score=10,
        score=8,
        is_passed=True,
        submitted_at=timezone.now(),
    )

    client = login_as(api_client, student)
    resp = client.get("/api/v1/dashboard/student/")
    assert len(resp.data["recent_results"]) == 1
    assert resp.data["recent_results"][0]["percentage"] == 80.0


def test_student_dashboard_shows_only_own_attendance_from_closed_sessions(api_client):
    group = GroupFactory()
    student = StudentUserFactory(tenant=group.tenant)
    peer = StudentUserFactory(tenant=group.tenant)
    closed = AttendanceSession.objects.create(
        tenant=group.tenant,
        group=group,
        teacher=TeacherUserFactory(tenant=group.tenant),
        date=timezone.localdate(),
        start_time="09:00",
        end_time="10:00",
        status=AttendanceSession.Status.CLOSED,
    )
    open_session = AttendanceSession.objects.create(
        tenant=group.tenant,
        group=group,
        teacher=closed.teacher,
        date=timezone.localdate(),
        start_time="10:00",
        end_time="11:00",
        status=AttendanceSession.Status.OPEN,
    )
    AttendanceRecord.objects.create(
        tenant=group.tenant,
        session=closed,
        student=student,
        status=AttendanceRecord.Status.PRESENT,
    )
    AttendanceRecord.objects.create(
        tenant=group.tenant,
        session=closed,
        student=peer,
        status=AttendanceRecord.Status.ABSENT,
    )
    AttendanceRecord.objects.create(
        tenant=group.tenant,
        session=open_session,
        student=student,
        status=AttendanceRecord.Status.ABSENT,
    )

    client = login_as(api_client, student)
    response = client.get("/api/v1/dashboard/student/")

    assert response.status_code == 200
    assert response.data["attendance"] == {
        "total_sessions": 1,
        "attended": 1,
        "counted_total": 1,
        "attendance_pct": 100.0,
        "present": 1,
        "late": 0,
        "absent": 0,
        "excused": 0,
        "recent": [
            {
                "date": timezone.localdate().isoformat(),
                "start_time": "09:00",
                "group_name": group.name,
                "status": "PRESENT",
            }
        ],
    }


def test_teacher_dashboard_attendance_is_scoped_to_assigned_sessions(api_client):
    group = GroupFactory()
    other_group = GroupFactory(tenant=group.tenant)
    teacher = TeacherUserFactory(tenant=group.tenant)
    other_teacher = TeacherUserFactory(tenant=group.tenant)
    from apps.people.models import TeacherAssignment

    from .factories import CourseFactory

    assignment = TeacherAssignment.objects.create(
        tenant=group.tenant,
        teacher=teacher,
        course=CourseFactory(grade=group.grade, tenant=group.tenant),
    )
    assignment.groups.set([group])
    other_assignment = TeacherAssignment.objects.create(
        tenant=group.tenant,
        teacher=other_teacher,
        course=CourseFactory(grade=other_group.grade, tenant=group.tenant),
    )
    other_assignment.groups.set([other_group])
    student = StudentUserFactory(tenant=group.tenant, first_name="Mona")

    open_session = AttendanceSession.objects.create(
        tenant=group.tenant,
        group=group,
        teacher=teacher,
        date=timezone.localdate(),
        start_time="09:00",
        end_time="10:00",
        status=AttendanceSession.Status.OPEN,
    )
    closed_session = AttendanceSession.objects.create(
        tenant=group.tenant,
        group=group,
        teacher=teacher,
        date=timezone.localdate(),
        start_time="08:00",
        end_time="09:00",
        status=AttendanceSession.Status.CLOSED,
    )
    second_closed_session = AttendanceSession.objects.create(
        tenant=group.tenant,
        group=group,
        teacher=teacher,
        date=timezone.localdate(),
        start_time="07:00",
        end_time="08:00",
        status=AttendanceSession.Status.CLOSED,
    )
    outside_session = AttendanceSession.objects.create(
        tenant=group.tenant,
        group=other_group,
        teacher=other_teacher,
        date=timezone.localdate(),
        start_time="11:00",
        end_time="12:00",
        status=AttendanceSession.Status.CLOSED,
    )
    for session in (open_session, closed_session, second_closed_session, outside_session):
        AttendanceRecord.objects.create(
            tenant=group.tenant,
            session=session,
            student=student,
            status=AttendanceRecord.Status.ABSENT,
        )

    client = login_as(api_client, teacher)
    response = client.get("/api/v1/dashboard/teacher/")

    assert response.status_code == 200
    attendance = response.data["attendance"]
    assert attendance["open_sessions_count"] == 1
    assert attendance["closed_sessions_count"] == 2
    assert attendance["absent_students_count"] == 2
    assert [row["session_id"] for row in attendance["open_sessions"]] == [str(open_session.id)]
    assert {row["session_id"] for row in attendance["recent_absences"]} == {
        str(closed_session.id),
        str(second_closed_session.id),
    }
    assert attendance["repeated_absences"] == [
        {
            "student_id": str(student.id),
            "student_name": "Mona",
            "group_id": str(group.id),
            "group_name": group.name,
            "absence_count": 2,
        }
    ]


def test_dashboard_endpoints_reject_other_roles(api_client):
    """Each role dashboard is server-enforced, not merely hidden in UI."""
    cases = [
        ("PARENT", ["/api/v1/dashboard/admin/", "/api/v1/dashboard/teacher/", "/api/v1/dashboard/student/"]),
        ("STUDENT", ["/api/v1/dashboard/teacher/"]),
        ("TEACHER", ["/api/v1/dashboard/student/"]),
        ("ADMIN", ["/api/v1/dashboard/teacher/", "/api/v1/dashboard/student/"]),
    ]
    for role, urls in cases:
        user = UserFactory(role=role)
        client = login_as(api_client, user)
        for url in urls:
            assert client.get(url).status_code == 403, (role, url)
