"""Logic audit B regressions: invoice cancel, admissions archive,
exam past-start validation, Arabic money in backend text."""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import ParentChild
from apps.assessments.models import Assessment, AssessmentQuestion, AssessmentTarget
from apps.audit.models import AuditLog
from apps.fees.models import FeeCharge, FeePayment
from apps.notifications.models import Notification
from apps.school_ops.models import AdmissionApplication

from .conftest import login_as
from .factories import (
    AssessmentFactory,
    EnrollmentFactory,
    GradeFactory,
    GroupFactory,
    QuestionBankFactory,
    QuestionFactory,
    UserFactory,
)
from .test_at_risk import _client

pytestmark = pytest.mark.django_db


def _fees_world():
    group = GroupFactory()
    tenant = group.tenant
    owner = UserFactory(tenant=tenant, role="OWNER")
    kid = EnrollmentFactory(group=group).student
    parent = UserFactory(tenant=tenant, role="PARENT", phone="01005550002")
    ParentChild.objects.create(tenant=tenant, parent=parent, student=kid, is_primary=True)
    return group, tenant, owner, kid, parent


def _charge(tenant, kid, amount="100", paid=None):
    charge = FeeCharge.objects.create(
        tenant=tenant, student=kid, title="رسوم اختبار",
        amount=Decimal(amount), due_date=timezone.localdate() + timedelta(days=7),
    )
    if paid:
        FeePayment.objects.create(
            tenant=tenant, charge=charge, amount=Decimal(paid),
            paid_on=timezone.localdate(),
        )
    return charge


def test_cancel_unpaid_invoice_excludes_balances_and_parent_view():
    _group, tenant, owner, kid, parent = _fees_world()
    charge = _charge(tenant, kid)
    client = _client(owner)
    # Reason is mandatory.
    assert client.post(
        f"/api/v1/fees/charges/{charge.id}/cancel/", {}, format="json"
    ).status_code == 400
    resp = client.post(
        f"/api/v1/fees/charges/{charge.id}/cancel/",
        {"reason": "أُنشئت بالخطأ"}, format="json",
    )
    assert resp.status_code == 200, resp.data
    assert resp.data["status"] == "CANCELLED"
    assert resp.data["remaining"] == "0"
    charge.refresh_from_db()
    assert charge.is_cancelled and charge.cancel_reason == "أُنشئت بالخطأ"
    assert AuditLog.objects.filter(
        tenant=tenant, action="fee_charge.cancelled", object_id=str(charge.id)
    ).exists()
    # Summary excludes it; parent no longer sees it; admin filter finds it.
    summary = client.get("/api/v1/fees/summary/").data
    assert summary["billed"] == "0" and summary["cancelled_count"] == 1
    assert _client(parent).get("/api/v1/fees/my/?page=1").data["count"] == 0
    assert _client(parent).get(
        f"/api/v1/fees/charges/{charge.id}/invoice/"
    ).status_code == 404
    listed = client.get("/api/v1/fees/charges/?status=CANCELLED&page=1").data
    assert listed["count"] == 1
    # No payment on a cancelled invoice; double cancel rejected.
    assert client.post(
        f"/api/v1/fees/charges/{charge.id}/payments/",
        {"amount": "10"}, format="json",
    ).status_code == 400
    assert client.post(
        f"/api/v1/fees/charges/{charge.id}/cancel/",
        {"reason": "مرة أخرى"}, format="json",
    ).status_code == 400


def test_cancel_paid_invoice_requires_explicit_confirmation_and_keeps_payments():
    _group, tenant, owner, kid, _parent = _fees_world()
    charge = _charge(tenant, kid, paid="100")
    client = _client(owner)
    blocked = client.post(
        f"/api/v1/fees/charges/{charge.id}/cancel/",
        {"reason": "بند مكرر"}, format="json",
    )
    assert blocked.status_code == 400
    assert blocked.data["code"] == "confirm_paid_void"
    assert "١٠٠" in blocked.data["detail"]  # Arabic numerals, not 100.00
    resp = client.post(
        f"/api/v1/fees/charges/{charge.id}/cancel/",
        {"reason": "بند مكرر", "confirm_paid_void": True}, format="json",
    )
    assert resp.status_code == 200, resp.data
    # Payment record preserved for audit; collected excludes the void.
    assert FeePayment.objects.filter(charge=charge).count() == 1
    summary = client.get("/api/v1/fees/summary/").data
    assert summary["collected"] == "0" and summary["outstanding"] == "0"
    invoice = client.get(f"/api/v1/fees/charges/{charge.id}/invoice/").data
    assert invoice["status"] == "CANCELLED"
    assert len(invoice["payments"]) == 1


def test_overpayment_and_notification_use_arabic_money():
    _group, tenant, owner, kid, parent = _fees_world()
    client = _client(owner)
    created = client.post(
        "/api/v1/fees/charges/",
        {
            "title": "نشاط", "amount": "60",
            "due_date": (timezone.localdate() + timedelta(days=3)).isoformat(),
            "student_id": str(kid.id),
        },
        format="json",
    )
    assert created.status_code == 201, created.data
    note = Notification.objects.get(user=parent, type="FEE_DUE")
    assert "٦٠ ج.م." in note.message
    assert "60.00" not in note.message and "EGP" not in note.message
    charge = FeeCharge.objects.get(tenant=tenant)
    over = client.post(
        f"/api/v1/fees/charges/{charge.id}/payments/",
        {"amount": "61"}, format="json",
    )
    assert over.status_code == 400
    assert "٦٠ ج.م." in over.data["detail"]


def test_archive_rejected_admission_hides_list_and_tracking():
    group = GroupFactory()
    tenant = group.tenant
    owner = UserFactory(tenant=tenant, role="OWNER")
    app = AdmissionApplication.objects.create(
        tenant=tenant, student_name="طالب مرفوض", guardian_name="ولي الأمر",
        guardian_phone="01001234567",
        status=AdmissionApplication.Status.REJECTED,
    )
    open_app = AdmissionApplication.objects.create(
        tenant=tenant, student_name="طالب جديد", guardian_name="ولي الأمر",
        guardian_phone="01001234568",
    )
    client = _client(owner)
    # Open applications cannot be archived away.
    assert client.delete(f"/api/v1/admissions/{open_app.id}/").status_code == 400
    resp = client.delete(f"/api/v1/admissions/{app.id}/")
    assert resp.status_code == 200, resp.data
    assert resp.data["status"] == "ARCHIVED"
    app.refresh_from_db()
    assert app.status == AdmissionApplication.Status.ARCHIVED
    assert AuditLog.objects.filter(
        tenant=tenant, action="admission.archived", object_id=str(app.id)
    ).exists()
    listed = client.get("/api/v1/admissions/?page=1").data
    assert [r["id"] for r in listed["results"]] == [str(open_app.id)]
    archived = client.get("/api/v1/admissions/?status=ARCHIVED&page=1").data
    assert archived["count"] == 1
    # Public tracking: honest not-found for the archived code.
    anon = APIClient()
    assert anon.get(
        "/api/v1/admissions/status/",
        {"code": app.tracking_code, "phone": "01001234567"},
    ).status_code == 404
    # Re-applying after archive is not blocked as a duplicate.
    again = anon.post(
        f"/api/v1/admissions/apply/{tenant.slug}/",
        {
            "student_name": "طالب مرفوض", "guardian_name": "ولي الأمر",
            "guardian_phone": "01001234567",
        },
        format="json",
    )
    assert again.status_code == 201, again.data


def _complete_assessment(owner, **kwargs):
    assessment = AssessmentFactory(tenant=owner.tenant, **kwargs)
    bank = QuestionBankFactory(tenant=owner.tenant)
    question = QuestionFactory(bank=bank, tenant=owner.tenant, approved=True)
    AssessmentQuestion.objects.create(
        tenant=owner.tenant, assessment=assessment, question=question, order=1
    )
    grade = GradeFactory(tenant=owner.tenant)
    AssessmentTarget.objects.create(
        tenant=owner.tenant, assessment=assessment,
        target_type="GRADE", grade=grade,
    )
    return assessment


def test_exam_past_start_rejected_at_save_and_publish(api_client):
    owner = UserFactory(role="OWNER")
    assessment = _complete_assessment(owner)
    client = login_as(api_client, owner)
    past = (timezone.now() - timedelta(days=22)).isoformat()
    future = (timezone.now() + timedelta(days=1)).isoformat()
    resp = client.patch(
        f"/api/v1/assessments/{assessment.id}/",
        {"starts_at": past, "ends_at": future}, format="json",
    )
    assert resp.status_code == 400, resp.data
    # A draft whose window was set in the past before this validation
    # (direct DB write) still cannot publish or go to review.
    assessment.starts_at = timezone.now() - timedelta(days=22)
    assessment.ends_at = timezone.now() + timedelta(days=1)
    assessment.save(update_fields=["starts_at", "ends_at"])
    resp = client.post(f"/api/v1/assessments/{assessment.id}/publish/")
    assert resp.status_code == 400, resp.data
    assessment.refresh_from_db()
    assert assessment.status == Assessment.Status.DRAFT
    # Future schedule saves and publishes normally.
    resp = client.patch(
        f"/api/v1/assessments/{assessment.id}/",
        {
            "starts_at": (timezone.now() + timedelta(hours=2)).isoformat(),
            "ends_at": future,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert client.post(
        f"/api/v1/assessments/{assessment.id}/publish/"
    ).status_code == 200
    # Editing a published, already-started exam without changing its
    # start stays allowed (unchanged schedule is not re-validated).
    assessment.starts_at = timezone.now() - timedelta(hours=3)
    assessment.save(update_fields=["starts_at"])
    resp = client.patch(
        f"/api/v1/assessments/{assessment.id}/",
        {"starts_at": assessment.starts_at.isoformat(), "title": "عنوان محدّث للامتحان"},
        format="json",
    )
    assert resp.status_code in (200, 400)  # published-edit lock may apply
    if resp.status_code == 400:
        assert "الماضي" not in str(resp.data)


def _platform_admin_client():
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    return _client(admin), admin


def test_white_label_change_reflects_on_public_branding_and_restores():
    client, _admin = _platform_admin_client()
    anon = APIClient()
    original = anon.get("/api/v1/platform/branding/").data["hero_title"]
    changed = client.patch(
        "/api/v1/platform/branding/",
        {
            "hero_title": "عنوان اختبار أبيض جديد",
            "hero_cta_label": "ابدأ الآن",
            "pricing_title": "أسعار اختبار",
            "footer_text": "نص تذييل اختبار",
            "final_cta_title": "دعوة اختبار أخيرة",
        },
        format="json",
    )
    assert changed.status_code == 200, changed.data
    public = anon.get("/api/v1/platform/branding/")
    assert public.status_code == 200
    assert public.data["hero_title"] == "عنوان اختبار أبيض جديد"
    assert public.data["hero_cta_label"] == "ابدأ الآن"
    assert public.data["pricing_title"] == "أسعار اختبار"
    assert public.data["footer_text"] == "نص تذييل اختبار"
    assert public.data["final_cta_title"] == "دعوة اختبار أخيرة"
    assert "no-store" in public.headers.get("Cache-Control", "")
    # A visitor browser holding an expired token must still get the
    # public texts, never a 401 that falls back to defaults.
    stale = APIClient()
    stale.credentials(HTTP_AUTHORIZATION="Bearer expired-or-invalid-token")
    assert stale.get("/api/v1/platform/branding/").status_code == 200
    restored = client.patch(
        "/api/v1/platform/branding/", {"hero_title": original}, format="json"
    )
    assert restored.status_code == 200
    assert anon.get("/api/v1/platform/branding/").data["hero_title"] == original


def test_archive_declined_demo_lead_only():
    from apps.tenants.models import DemoRequest

    client, _admin = _platform_admin_client()
    declined = DemoRequest.objects.create(
        school_name="مدرسة مرفوضة", contact_name="مسؤول",
        email="lead@example.test", phone="01001234567",
        status=DemoRequest.Status.DECLINED, decline_reason="خارج النطاق",
    )
    fresh = DemoRequest.objects.create(
        school_name="مدرسة جديدة", contact_name="مسؤول",
        email="fresh@example.test", phone="01001234568",
    )
    assert client.delete(f"/api/v1/platform/demo-requests/{fresh.id}/").status_code == 400
    resp = client.delete(f"/api/v1/platform/demo-requests/{declined.id}/")
    assert resp.status_code == 200, resp.data
    assert resp.data["status"] == "ARCHIVED"
    declined.refresh_from_db()
    assert declined.status == DemoRequest.Status.ARCHIVED
    assert AuditLog.objects.filter(
        action="platform.demo_request_archived", object_id=str(declined.id)
    ).exists()
    listed = client.get("/api/v1/platform/demo-requests/").data
    ids = [r["id"] for r in listed["results"]]
    assert str(declined.id) not in ids and str(fresh.id) in ids
    archived = client.get("/api/v1/platform/demo-requests/?status=ARCHIVED").data
    assert [r["id"] for r in archived["results"]] == [str(declined.id)]


def test_plan_create_accepts_student_limit():
    client, _admin = _platform_admin_client()
    resp = client.post(
        "/api/v1/platform/billing/plans/",
        {
            "key": "audit-limit-plan", "name": "باقة اختبار الحد",
            "description": "", "price_monthly": "100", "price_yearly": "1000",
            "currency": "EGP", "is_active": True, "is_public": False,
            "display_order": 999, "max_students": 250, "max_teachers": 20,
            "features": {},
        },
        format="json",
    )
    assert resp.status_code in (200, 201), resp.data
    assert resp.data["max_students"] == 250
    assert resp.data["max_teachers"] == 20


def test_vercel_api_requirements_match_base():
    """api/requirements.txt is what Vercel installs; a package present
    only in requirements/base.txt crashes production at import time
    (cryptography missing broke SMTP password save with a 500)."""
    from pathlib import Path

    backend = Path(__file__).resolve().parent.parent

    def names(path):
        out = set()
        for line in path.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                out.add(line.split("[")[0].split("=")[0].split(">")[0].split("<")[0].lower())
        return out

    assert names(backend / "requirements" / "base.txt") <= names(
        backend / "api" / "requirements.txt"
    )


def test_smtp_save_persists_enable_and_encrypted_password():
    client, _admin = _platform_admin_client()
    resp = client.patch(
        "/api/v1/platform/email-settings/",
        {"smtp_enabled": True, "smtp_password": "test-app-password"},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert resp.data["smtp_enabled"] is True
    assert resp.data["smtp_password_set"] is True
    assert "test-app-password" not in str(resp.data)
    again = client.get("/api/v1/platform/email-settings/")
    assert again.data["smtp_enabled"] is True
    assert again.data["smtp_password_set"] is True
