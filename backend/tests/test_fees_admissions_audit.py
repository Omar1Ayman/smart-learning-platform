"""Focused audit regressions for fees + admissions (local, no deploy)."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import ParentChild, User
from apps.fees.models import FeeCharge
from apps.notifications.models import Notification
from apps.school_ops.models import AdmissionApplication

from .factories import (
    EnrollmentFactory,
    GradeFactory,
    GroupFactory,
    StudentUserFactory,
    UserFactory,
)
from .test_at_risk import _client

pytestmark = pytest.mark.django_db


def _owner_world(currency="SAR"):
    group = GroupFactory()
    tenant = group.tenant
    tenant.settings = {
        **(tenant.settings or {}),
        "finance_policy": {"currency": currency},
    }
    tenant.save(update_fields=["settings", "updated_at"])
    owner = UserFactory(tenant=tenant, role="OWNER")
    return group, tenant, owner


def test_fees_currency_notifications_reminders_and_query_validation():
    group, tenant, owner = _owner_world()
    kid = EnrollmentFactory(group=group).student
    parent = UserFactory(tenant=tenant, role="PARENT", phone="01005550001")
    ParentChild.objects.create(tenant=tenant, parent=parent, student=kid, is_primary=True)
    past = (timezone.localdate() - timedelta(days=2)).isoformat()
    client = _client(owner)
    response = client.post(
        "/api/v1/fees/charges/",
        {
            "title": "رسوم الفصل",
            "amount": "100",
            "due_date": past,
            "student_id": str(kid.id),
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    note = Notification.objects.get(user=parent, type="FEE_DUE")
    assert "100.00 SAR" in note.message
    draft = client.get("/api/v1/fees/reminders/").data["drafts"][0]
    assert draft["currency"] == "SAR"
    assert "100.00 SAR" in draft["message"]
    assert client.get("/api/v1/fees/charges/?status=NOPE").status_code == 400
    assert client.get("/api/v1/fees/charges/?student=not-a-uuid").status_code == 400
    assert _client(parent).get("/api/v1/fees/my/?status=NOPE").status_code == 400


def test_fees_do_not_charge_inactive_students_and_invoice_hides_existence():
    group, tenant, owner = _owner_world()
    active = EnrollmentFactory(group=group).student
    inactive = EnrollmentFactory(group=group).student
    inactive.is_active = False
    inactive.save(update_fields=["is_active"])
    future = (timezone.localdate() + timedelta(days=7)).isoformat()
    client = _client(owner)
    response = client.post(
        "/api/v1/fees/charges/",
        {
            "title": "نشاط",
            "amount": "50",
            "due_date": future,
            "group_id": str(group.id),
        },
        format="json",
    )
    assert response.status_code == 201 and response.data["created"] == 1
    charge = FeeCharge.objects.get(tenant=tenant)
    assert charge.student_id == active.id
    assert client.post(
        "/api/v1/fees/charges/",
        {
            "title": "نشاط آخر",
            "amount": "50",
            "due_date": future,
            "student_id": str(inactive.id),
        },
        format="json",
    ).status_code == 400
    other = StudentUserFactory(tenant=tenant)
    assert _client(other).get(
        f"/api/v1/fees/charges/{charge.id}/invoice/"
    ).status_code == 404


def test_admission_public_validation_grade_and_phone_status():
    group, tenant, _owner = _owner_world()
    anon = APIClient()
    url = f"/api/v1/admissions/apply/{tenant.slug}/"
    for payload in (
        {"student_name": ["x"], "guardian_name": "ولي", "guardian_phone": "01001234567"},
        {
            "student_name": "طالب",
            "guardian_name": "ولي",
            "guardian_phone": "123",
        },
        {
            "student_name": "طالب",
            "guardian_name": "ولي",
            "guardian_phone": "01001234567",
            "guardian_email": "not-an-email",
        },
        {
            "student_name": "طالب",
            "guardian_name": "ولي",
            "guardian_phone": "01001234567",
            "desired_grade_id": "not-a-uuid",
        },
    ):
        assert anon.post(url, payload, format="json").status_code == 400, payload

    other_grade = GradeFactory(tenant=tenant, stage=group.grade.stage)
    mismatch = anon.post(
        url,
        {
            "student_name": "طالب",
            "guardian_name": "ولي الأمر",
            "guardian_phone": "+20 100 123 4567",
            "desired_grade_id": str(other_grade.id),
            "desired_group_id": str(group.id),
        },
        format="json",
    )
    assert mismatch.status_code == 400

    created = anon.post(
        url,
        {
            "student_name": "طالب جديد",
            "guardian_name": "ولي الأمر",
            "guardian_phone": "+20 100 123 4567",
            "desired_grade": group.grade.name,
        },
        format="json",
    )
    assert created.status_code == 201, created.data
    app = AdmissionApplication.objects.get(tenant=tenant)
    assert app.desired_grade_id == group.grade_id
    assert app.guardian_phone == "+201001234567"
    status = anon.get(
        "/api/v1/admissions/status/",
        {"code": created.data["tracking_code"], "phone": "01001234567"},
    )
    assert status.status_code == 200 and status.data["status"] == "NEW"


def test_admission_convert_links_guardian_and_locks_status():
    group, tenant, owner = _owner_world()
    app = AdmissionApplication.objects.create(
        tenant=tenant,
        student_name="طالب مقبول",
        guardian_name="ولي الأمر",
        guardian_phone="01001234567",
        guardian_email="guardian@example.test",
        desired_grade=group.grade,
        desired_group=group,
        status=AdmissionApplication.Status.ACCEPTED,
    )
    client = _client(owner)
    converted = client.post(f"/api/v1/admissions/{app.id}/convert/", {}, format="json")
    assert converted.status_code == 201, converted.data
    assert converted.data["parent_link_status"] == "created_and_linked"
    parent = User.objects.get(pk=converted.data["parent_id"])
    student = User.objects.get(pk=converted.data["converted_student_id"])
    assert parent.role == User.Role.PARENT and parent.tenant_id == tenant.id
    assert not parent.has_usable_password()
    assert ParentChild.objects.filter(
        tenant=tenant, parent=parent, student=student, is_primary=True
    ).exists()
    assert client.patch(
        f"/api/v1/admissions/{app.id}/", {"status": "REJECTED"}, format="json"
    ).status_code == 400
    assert client.patch(
        f"/api/v1/admissions/{app.id}/",
        {"admin_notes": ["ليست نصًا"]},
        format="json",
    ).status_code == 400


def test_admission_convert_respects_capacity_and_identity_conflict():
    group, tenant, owner = _owner_world()
    group.capacity = 1
    group.save(update_fields=["capacity"])
    EnrollmentFactory(group=group)
    full = AdmissionApplication.objects.create(
        tenant=tenant,
        student_name="طالب الانتظار",
        guardian_name="ولي الأمر",
        guardian_phone="01009998877",
        desired_grade=group.grade,
        desired_group=group,
        status=AdmissionApplication.Status.ACCEPTED,
    )
    client = _client(owner)
    assert client.post(
        f"/api/v1/admissions/{full.id}/convert/", {}, format="json"
    ).status_code == 409
    full.refresh_from_db()
    assert full.converted_student_id is None

    conflict_owner = UserFactory(role="TEACHER", phone="01007776655")
    conflict = AdmissionApplication.objects.create(
        tenant=tenant,
        student_name="طالب آخر",
        guardian_name="ولي آخر",
        guardian_phone=conflict_owner.phone,
        status=AdmissionApplication.Status.ACCEPTED,
    )
    converted = client.post(
        f"/api/v1/admissions/{conflict.id}/convert/", {}, format="json"
    )
    assert converted.status_code == 201, converted.data
    assert converted.data["parent_link_status"] == "manual_review"
    assert converted.data["parent_id"] is None
    assert not ParentChild.objects.filter(
        student_id=converted.data["converted_student_id"]
    ).exists()


def test_admission_admin_search_pagination_and_transition_validation():
    _group, tenant, owner = _owner_world()
    for i in range(3):
        AdmissionApplication.objects.create(
            tenant=tenant,
            student_name=f"طالب {i}",
            guardian_name="ولي الأمر",
            guardian_phone=f"0100123456{i}",
        )
    client = _client(owner)
    page = client.get("/api/v1/admissions/?q=طالب 1&page=1&page_size=1")
    assert page.status_code == 200
    assert page.data["count"] == 1 and page.data["results"][0]["student_name"] == "طالب 1"
    assert client.get("/api/v1/admissions/?status=NOPE").status_code == 400
    rejected = AdmissionApplication.objects.filter(tenant=tenant).first()
    rejected.status = AdmissionApplication.Status.REJECTED
    rejected.save(update_fields=["status"])
    assert client.patch(
        f"/api/v1/admissions/{rejected.id}/", {"status": "ACCEPTED"}, format="json"
    ).status_code == 400
    assert client.patch(
        f"/api/v1/admissions/{rejected.id}/",
        {"status": "UNDER_REVIEW"},
        format="json",
    ).status_code == 200
