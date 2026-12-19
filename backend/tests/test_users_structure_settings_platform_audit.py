"""Users/structure/settings/platform-admin audit regressions.

These tests cover logic that was previously only enforced (or merely
described) in the frontend: role creation, session revocation, structure
detail visibility, cascade-delete guards, strict settings, platform
lifecycle/email rules, parent-link auditing, and student import limits.
"""

import pytest
from rest_framework.test import APIClient

from apps.academics.models import AcademicYear, Grade, Stage
from apps.accounts.models import ParentChild, User
from apps.audit.models import AuditLog
from apps.people.models import Enrollment, TeacherAssignment
from apps.platform_admin.copy_texts import DEFAULT_COPY_TEXTS
from apps.platform_admin.models import PlatformBranding
from apps.tenant_ops.services import import_students, validate_student_rows
from apps.tenants.models import DemoRequest, Tenant

from .conftest import login_as
from .factories import (
    AcademicYearFactory,
    CourseFactory,
    GradeFactory,
    GroupFactory,
    StageFactory,
    StudentUserFactory,
    TeacherUserFactory,
    TenantFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def platform_client():
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    return login_as(APIClient(), admin)


def test_admin_cannot_create_another_admin_but_owner_can(api_client):
    tenant = TenantFactory()
    admin = UserFactory(tenant=tenant, role="ADMIN")
    owner = UserFactory(tenant=tenant, role="OWNER")
    payload = {
        "role": "ADMIN",
        "first_name": "Second",
        "last_name": "Admin",
        "phone": "01005550199",
    }

    denied = login_as(api_client, admin).post("/api/v1/users/", payload, format="json")
    assert denied.status_code == 403
    assert not User.objects.filter(tenant=tenant, phone="+201005550199").exists()

    allowed = login_as(APIClient(), owner).post("/api/v1/users/", payload, format="json")
    assert allowed.status_code == 201, allowed.data


def test_user_cannot_deactivate_self_and_deactivation_revokes_refresh(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    teacher = TeacherUserFactory(tenant=tenant)

    teacher_client = login_as(APIClient(), teacher)
    refresh_cookie = teacher_client.cookies.get("refresh_token")
    assert refresh_cookie is not None

    owner_client = login_as(api_client, owner)
    self_deactivate = owner_client.patch(
        f"/api/v1/users/{owner.id}/", {"is_active": False}, format="json"
    )
    assert self_deactivate.status_code == 403

    deactivate = owner_client.patch(
        f"/api/v1/users/{teacher.id}/", {"is_active": False}, format="json"
    )
    assert deactivate.status_code == 200
    refresh = teacher_client.post("/api/v1/auth/refresh/", {}, format="json")
    assert refresh.status_code in (401, 403)


def test_structure_details_are_staff_only(api_client):
    tenant = TenantFactory()
    stage = StageFactory(tenant=tenant)
    grade = GradeFactory(tenant=tenant, stage=stage)
    course = CourseFactory(grade=grade)
    student = StudentUserFactory(tenant=tenant)
    parent = UserFactory(tenant=tenant, role="PARENT")

    for user in (student, parent):
        client = login_as(APIClient(), user)
        assert client.get(f"/api/v1/stages/{stage.id}/detail/").status_code == 403
        assert client.get(f"/api/v1/grades/{grade.id}/detail/").status_code == 403
        assert client.get(f"/api/v1/courses/{course.id}/detail/").status_code == 403


def test_referenced_structure_cannot_be_cascade_deleted(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    stage = StageFactory(tenant=tenant)
    grade = GradeFactory(tenant=tenant, stage=stage)
    empty_stage = StageFactory(tenant=tenant)
    client = login_as(api_client, owner)

    blocked = client.delete(f"/api/v1/stages/{stage.id}/")
    assert blocked.status_code == 409
    assert Stage.objects.filter(id=stage.id).exists()
    assert Grade.objects.filter(id=grade.id).exists()

    bulk_blocked = client.post(
        "/api/v1/stages/bulk_delete/", {"ids": [str(stage.id)]}, format="json"
    )
    assert bulk_blocked.status_code == 400
    assert Stage.objects.filter(id=stage.id).exists()

    allowed = client.delete(f"/api/v1/stages/{empty_stage.id}/")
    assert allowed.status_code == 204


def test_academic_validation_returns_arabic_400_not_database_500(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    stage = StageFactory(tenant=tenant, name="الابتدائية")
    client = login_as(api_client, owner)

    duplicate = client.post(
        "/api/v1/stages/", {"name": " الابتدائية ", "order": 2}, format="json"
    )
    assert duplicate.status_code == 400
    assert "مرحلة" in str(duplicate.data)

    bad_year = client.post(
        "/api/v1/academic-years/",
        {"name": "2026/2027", "start_date": "2026-09-01", "end_date": "2026-08-01"},
        format="json",
    )
    assert bad_year.status_code == 400
    assert "نهاية" in str(bad_year.data)

    grade = GradeFactory(tenant=tenant, stage=stage)
    year = AcademicYearFactory(tenant=tenant)
    zero_capacity = client.post(
        "/api/v1/groups/",
        {
            "grade": str(grade.id),
            "academic_year": str(year.id),
            "name": "أ",
            "capacity": 0,
        },
        format="json",
    )
    assert zero_capacity.status_code == 400
    assert "سعة" in str(zero_capacity.data)


def test_enrollment_capacity_inactive_student_and_duplicate_assignment(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    grade = GradeFactory(tenant=tenant)
    year = AcademicYearFactory(tenant=tenant)
    group = GroupFactory(grade=grade, academic_year=year, capacity=1)
    first = StudentUserFactory(tenant=tenant)
    second = StudentUserFactory(tenant=tenant)
    Enrollment.objects.create(
        tenant=tenant,
        student=first,
        group=group,
        academic_year=year,
        status=Enrollment.Status.ACTIVE,
    )
    client = login_as(api_client, owner)

    full = client.post(
        "/api/v1/enrollments/",
        {"student": str(second.id), "group": str(group.id)},
        format="json",
    )
    assert full.status_code == 400
    assert "ممتلئة" in str(full.data)

    inactive = StudentUserFactory(tenant=tenant, is_active=False)
    roomy_group = GroupFactory(grade=grade, academic_year=year, capacity=10)
    inactive_response = client.post(
        "/api/v1/enrollments/",
        {"student": str(inactive.id), "group": str(roomy_group.id)},
        format="json",
    )
    assert inactive_response.status_code == 400
    assert "موقوف" in str(inactive_response.data)

    teacher = TeacherUserFactory(tenant=tenant)
    course = CourseFactory(grade=grade, academic_year=year)
    TeacherAssignment.objects.create(tenant=tenant, teacher=teacher, course=course)
    duplicate = client.post(
        "/api/v1/teacher-assignments/",
        {"teacher": str(teacher.id), "course": str(course.id), "groups": []},
        format="json",
    )
    assert duplicate.status_code == 400
    assert "بالفعل" in str(duplicate.data)


def test_teacher_reads_only_own_assignments(api_client):
    tenant = TenantFactory()
    teacher = TeacherUserFactory(tenant=tenant)
    other = TeacherUserFactory(tenant=tenant)
    own = TeacherAssignment.objects.create(
        tenant=tenant, teacher=teacher, course=CourseFactory(tenant=tenant)
    )
    TeacherAssignment.objects.create(
        tenant=tenant, teacher=other, course=CourseFactory(tenant=tenant)
    )

    response = login_as(api_client, teacher).get("/api/v1/teacher-assignments/")
    assert response.status_code == 200
    assert [row["id"] for row in response.data["results"]] == [str(own.id)]


def test_parent_link_create_delete_are_audited_and_bad_student_id_is_400(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    parent = UserFactory(tenant=tenant, role="PARENT")
    student = StudentUserFactory(tenant=tenant)
    client = login_as(api_client, owner)

    created = client.post(
        "/api/v1/admin/parent-links/",
        {
            "parent": str(parent.id),
            "student": str(student.id),
            "relationship": "FATHER",
            "is_primary": True,
        },
        format="json",
    )
    assert created.status_code == 201, created.data
    link = ParentChild.objects.get(parent=parent, student=student)
    assert AuditLog.objects.filter(action="parent_link.created").exists()

    bad = client.get("/api/v1/admin/parent-links/?student=not-a-uuid")
    assert bad.status_code == 400

    deleted = client.delete(f"/api/v1/admin/parent-links/{link.id}/")
    assert deleted.status_code == 204
    assert AuditLog.objects.filter(action="parent_link.deleted").exists()


def test_tenant_settings_reject_unknown_keys(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    client = login_as(api_client, owner)

    response = client.patch(
        "/api/v1/tenant/settings/",
        {"exam_policy": {"force_fullscreen": True, "unknown_switch": True}},
        format="json",
    )
    assert response.status_code == 400
    assert "unknown_switch" in str(response.data)


def test_platform_tenant_activation_must_go_through_billing():
    tenant = TenantFactory(status=Tenant.Status.SUSPENDED)
    client = platform_client()

    response = client.post(
        f"/api/v1/platform/tenants/{tenant.id}/update_status/",
        {"status": "ACTIVE"},
        format="json",
    )
    assert response.status_code == 400
    tenant.refresh_from_db()
    assert tenant.status == Tenant.Status.SUSPENDED


def test_platform_owner_password_reset_and_user_deactivation_revoke_sessions():
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    teacher = TeacherUserFactory(tenant=tenant)
    owner_client = login_as(APIClient(), owner)
    teacher_client = login_as(APIClient(), teacher)
    client = platform_client()

    reset = client.post(
        f"/api/v1/platform/tenants/{tenant.id}/reset_owner_password/",
        {"new_password": "StrongerPass2026!"},
        format="json",
    )
    assert reset.status_code == 200, reset.data
    assert owner_client.post("/api/v1/auth/refresh/", {}, format="json").status_code in (
        401,
        403,
    )

    deactivate = client.patch(
        f"/api/v1/platform/users/{teacher.id}/status/",
        {"is_active": False},
        format="json",
    )
    assert deactivate.status_code == 200, deactivate.data
    assert teacher_client.post("/api/v1/auth/refresh/", {}, format="json").status_code in (
        401,
        403,
    )


def test_platform_email_contact_and_from_are_separate_and_config_is_validated():
    branding = PlatformBranding.load()
    branding.contact_email = "contact@example.com"
    branding.smtp_from_email = "sender@example.com"
    branding.save()
    client = platform_client()

    response = client.patch(
        "/api/v1/platform/email-settings/",
        {"smtp_from_email": "new-sender@example.com"},
        format="json",
    )
    assert response.status_code == 200, response.data
    assert response.data["contact_email"] == "contact@example.com"
    assert response.data["smtp_from_email"] == "new-sender@example.com"

    private_host = client.patch(
        "/api/v1/platform/email-settings/",
        {"smtp_host": "127.0.0.1"},
        format="json",
    )
    assert private_host.status_code == 400

    incomplete_enable = client.patch(
        "/api/v1/platform/email-settings/",
        {"smtp_enabled": True, "smtp_host": "smtp.gmail.com", "smtp_username": ""},
        format="json",
    )
    assert incomplete_enable.status_code == 400


def test_demo_request_decline_requires_reason_and_legal_transition():
    demo = DemoRequest.objects.create(
        school_name="مدرسة الاختبار",
        contact_name="مسؤول",
        email="demo@example.com",
        phone="01005550101",
        status=DemoRequest.Status.CONTACTED,
    )
    client = platform_client()

    backwards = client.post(
        f"/api/v1/platform/demo-requests/{demo.id}/update_status/",
        {"status": "NEW"},
        format="json",
    )
    assert backwards.status_code == 400

    no_reason = client.post(
        f"/api/v1/platform/demo-requests/{demo.id}/update_status/",
        {"status": "DECLINED", "decline_reason": ""},
        format="json",
    )
    assert no_reason.status_code == 400

    declined = client.post(
        f"/api/v1/platform/demo-requests/{demo.id}/update_status/",
        {"status": "DECLINED", "decline_reason": "خارج النطاق الحالي"},
        format="json",
    )
    assert declined.status_code == 200, declined.data


def test_student_import_email_optional_capacity_ambiguity_and_existing_student():
    tenant = TenantFactory()
    year = AcademicYearFactory(tenant=tenant, status=AcademicYear.Status.ACTIVE)
    grade_a = GradeFactory(tenant=tenant)
    grade_b = GradeFactory(tenant=tenant)
    group_a = GroupFactory(grade=grade_a, academic_year=year, name="أ", capacity=1)
    GroupFactory(grade=grade_b, academic_year=year, name="أ", capacity=10)

    ambiguous = validate_student_rows(
        tenant,
        year,
        [{"first_name": "أحمد", "last_name": "محمد", "group_name": "أ"}],
    )
    assert ambiguous[0]["status"] == "error"
    assert "grade_name" in ambiguous[0]["errors"][0]

    rows = [
        {
            "first_name": "أحمد",
            "last_name": "محمد",
            "group_name": "أ",
            "grade_name": grade_a.name,
        },
        {
            "first_name": "فاطمة",
            "last_name": "علي",
            "group_name": "أ",
            "grade_name": grade_a.name,
        },
    ]
    analysis = validate_student_rows(tenant, year, rows)
    assert analysis[0]["status"] == "valid"
    assert analysis[1]["status"] == "error"
    assert "ممتلئة" in analysis[1]["errors"][0]

    result = import_students(tenant, year, analysis[:1])
    assert result["created_students"] == 1
    imported = User.objects.get(tenant=tenant, first_name="أحمد")
    assert imported.email is None
    assert imported.student_code
    assert Enrollment.objects.filter(student=imported, group=group_a).exists()

    existing = StudentUserFactory(tenant=tenant, email="existing@example.com", first_name="Existing", last_name="Student")
    roomy = GroupFactory(grade=grade_b, academic_year=year, name="ب", capacity=10)
    existing_analysis = validate_student_rows(
        tenant,
        year,
        [
            {
                "email": "existing@example.com",
                "first_name": existing.first_name,
                "last_name": existing.last_name,
                "group_name": roomy.name,
                "grade_name": grade_b.name,
            }
        ],
    )
    assert existing_analysis[0]["status"] == "valid", existing_analysis
    assert existing_analysis[0]["existing_student_id"] == str(existing.id)
    existing_result = import_students(tenant, year, existing_analysis)
    assert existing_result["created_students"] == 0
    assert existing_result["created_enrollments"] == 1


def test_new_white_label_copy_keys_exist():
    for key in (
        "users_team_title",
        "users_students_subtitle",
        "structure_groups_title",
        "settings_data_subtitle",
        "platform_users_title",
        "platform_billing_subtitle",
        "platform_audit_title",
        "platform_demo_subtitle",
        "platform_settings_subtitle",
    ):
        assert DEFAULT_COPY_TEXTS[key].strip()
