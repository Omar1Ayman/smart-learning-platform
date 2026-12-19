import pytest
from rest_framework.test import APIClient

from .conftest import enable_pro_features, login_as
from .factories import TenantFactory, UserFactory

pytestmark = pytest.mark.django_db

def test_platform_branding_public_and_owner_only(api_client):
    anon = APIClient()
    r = anon.get("/api/v1/platform/branding/")
    assert r.status_code == 200 and r.data["platform_name"]
    assert anon.patch("/api/v1/platform/branding/", {"platform_name": "X"}, format="json").status_code in (401,403)
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    c = login_as(api_client, owner)
    assert c.patch("/api/v1/platform/branding/", {"platform_name": "مخترق"}, format="json").status_code == 403
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    c2 = login_as(APIClient(), admin)
    r = c2.patch("/api/v1/platform/branding/", {"platform_name": "منصتي", "primary_color": "#112233", "announcements": [{"title": "خبر", "detail": "اليوم"}]}, format="json")
    assert r.status_code == 200, r.data
    assert anon.get("/api/v1/platform/branding/").data["platform_name"] == "منصتي"
    assert c2.patch("/api/v1/platform/branding/", {"logo_url": "http://x.test/logo.png"}, format="json").status_code == 400
    assert c2.patch("/api/v1/platform/branding/", {"accent_color": "red;evil"}, format="json").status_code == 400

def test_about_page_copy_defaults_and_owner_edit(api_client):
    anon = APIClient()
    data = anon.get("/api/v1/platform/branding/").data
    # Honest defaults ship out of the box for the public /about page.
    assert data["about_title"] and data["about_intro"]
    assert 1 <= len(data["about_sections"]) <= 8
    assert all(s["title"] and s["body"] for s in data["about_sections"])
    joined = " ".join(s["body"] for s in data["about_sections"])
    assert "٤٩٩" not in joined and "٩٩٩" not in joined  # prices come from editable plans, never hardcoded copy
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    c = login_as(APIClient(), admin)
    r = c.patch("/api/v1/platform/branding/", {
        "about_title": "قصتنا",
        "about_intro": "فقرة أولى.\n\nفقرة ثانية.",
        "about_sections": [
            {"title": "قسمي", "body": "نص القسم"},
            {"title": "", "body": ""},  # blank row is dropped, not an error
        ],
    }, format="json")
    assert r.status_code == 200, r.data
    data = anon.get("/api/v1/platform/branding/").data
    assert data["about_title"] == "قصتنا"
    assert data["about_sections"] == [{"title": "قسمي", "body": "نص القسم"}]
    # Body without a title, and more than 8 sections, are rejected.
    assert c.patch("/api/v1/platform/branding/",
                   {"about_sections": [{"title": "", "body": "بلا عنوان"}]},
                   format="json").status_code == 400
    assert c.patch("/api/v1/platform/branding/",
                   {"about_sections": [{"title": f"ق{i}", "body": "x"} for i in range(9)]},
                   format="json").status_code == 400


def test_school_branding_requires_pro(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    c = login_as(api_client, owner)
    assert c.get("/api/v1/tenant/branding/").data["custom_branding"] is False
    assert c.patch("/api/v1/tenant/branding/", {"accent_color": "#112233"}, format="json").status_code == 403
    enable_pro_features(tenant)
    r = c.patch("/api/v1/tenant/branding/", {"accent_color": "#112233"}, format="json")
    assert r.status_code == 200 and r.data["accent_color"] == "#112233"

def test_expanded_white_label_fields_and_validation(api_client):
    anon = APIClient()
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    c = login_as(APIClient(), admin)
    r = c.patch("/api/v1/platform/branding/", {
        "secondary_color": "#06b6d4", "hero_image_url": "https://cdn.example.com/hero.jpg",
        "hero_cta_label": "ابدأ الآن", "dashboard_welcome": "أهلًا بمديرنا",
        "institution_cards": [{"title": "مدارس", "detail": "إدارة كاملة"}],
        "benefits": [{"title": "سرعة", "detail": "على الجوال"}],
        "social_links": [{"title": "X", "detail": "https://x.com/example"}],
        "pricing_title": "باقاتنا", "footer_text": "نص فوتر مخصص",
    }, format="json")
    assert r.status_code == 200, r.data
    data = anon.get("/api/v1/platform/branding/").data
    assert data["secondary_color"] == "#06B6D4"
    assert data["dashboard_welcome"] == "أهلًا بمديرنا"
    assert data["institution_cards"][0]["title"] == "مدارس"
    assert data["social_links"][0]["detail"].startswith("https://")
    assert c.patch("/api/v1/platform/branding/", {"hero_image_url": "http://x.test/a.jpg"}, format="json").status_code == 400
    assert c.patch("/api/v1/platform/branding/", {"social_links": [{"title": "X", "detail": "javascript:alert(1)"}]}, format="json").status_code == 400
    assert c.patch("/api/v1/platform/branding/", {"secondary_color": "blue"}, format="json").status_code == 400

def test_platform_email_settings_owner_only_and_password_never_exposed(api_client):
    anon = APIClient()
    assert anon.get("/api/v1/platform/email-settings/").status_code in (401, 403)
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    assert login_as(api_client,owner).get("/api/v1/platform/email-settings/").status_code==403
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    c = login_as(APIClient(), admin)
    r = c.get("/api/v1/platform/email-settings/")
    assert r.status_code == 200
    assert r.data["contact_email"]=="oa10003000@gmail.com" and r.data["smtp_host"]=="smtp.gmail.com"
    assert "smtp_password" not in r.data and "smtp_password_encrypted" not in r.data
    r=c.patch("/api/v1/platform/email-settings/",{"smtp_enabled":True,"smtp_password":"app-password-test"},format="json")
    assert r.status_code==200 and r.data["smtp_password_set"] is True and "app-password" not in str(r.data)
    from apps.platform_admin.models import PlatformBranding
    b = PlatformBranding.load()
    assert b.smtp_password_encrypted and "app-password" not in b.smtp_password_encrypted
    assert anon.get("/api/v1/platform/branding/").data["contact_email"]=="oa10003000@gmail.com"


def test_copy_texts_allowlist_validation_and_owner_only(api_client):
    anon = APIClient()
    data = anon.get("/api/v1/platform/branding/").data
    assert data["copy_texts"]["demo_title"]
    assert data["default_currency"] == "EGP"
    assert data["trial_enabled"] is True and data["trial_default_days"] == 15
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    assert login_as(api_client, owner).patch(
        "/api/v1/platform/branding/", {"copy_texts": {"demo_title": "مخترق"}}, format="json"
    ).status_code == 403
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    c = login_as(APIClient(), admin)
    r = c.patch("/api/v1/platform/branding/", {
        "copy_texts": {"demo_title": "اطلب عرض مؤسستك", "auth_login_button": ""},
        "default_currency": "sar", "trial_default_days": 21, "trial_max_days": 30,
    }, format="json")
    assert r.status_code == 200, r.data
    data = anon.get("/api/v1/platform/branding/").data
    assert data["copy_texts"]["demo_title"] == "اطلب عرض مؤسستك"
    assert data["default_currency"] == "SAR" and data["trial_default_days"] == 21
    for payload in (
        {"copy_texts": {"unknown_key": "x"}},
        {"copy_texts": {"demo_title": "<script>alert(1)</script>"}},
        {"copy_texts": {"nav_home": "x" * 61}},
        {"default_currency": "SA"},
        {"trial_default_days": 31, "trial_max_days": 30},
    ):
        assert c.patch("/api/v1/platform/branding/", payload, format="json").status_code == 400, payload


def test_plan_crud_currency_and_trial_policy(api_client):
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    c = login_as(APIClient(), admin)
    r = c.post("/api/v1/platform/billing/plans/", {
        "key": "sar-plan", "name": "باقة الريال", "price_monthly": "199.00",
        "price_yearly": "1990.00", "currency": "sar", "is_active": True,
        "is_public": True, "features": {"custom_branding": True},
    }, format="json")
    assert r.status_code == 201, r.data
    plan_id = r.data["id"]
    assert r.data["currency"] == "SAR"
    r = c.patch(f"/api/v1/platform/billing/plans/{plan_id}/", {"currency": "USD", "price_monthly": "59.00"}, format="json")
    assert r.status_code == 200 and r.data["currency"] == "USD"
    assert c.patch(f"/api/v1/platform/billing/plans/{plan_id}/", {"currency": "US"}, format="json").status_code == 400
    assert c.patch(f"/api/v1/platform/billing/plans/{plan_id}/", {"features": {"api_access": True}}, format="json").status_code == 400
    assert c.delete(f"/api/v1/platform/billing/plans/{plan_id}/").status_code == 204

    # Disabled trial policy blocks new trials at tenant creation and
    # subscription assignment; re-enabling with custom defaults works.
    assert c.patch("/api/v1/platform/branding/", {"trial_enabled": False}, format="json").status_code == 200
    r = c.post("/api/v1/platform/tenants/", {
        "tenant_name": "مدرسة التجربة", "owner_email": "trial-owner@example.com",
        "owner_password": "StrongPass123!", "access_mode": "TRIAL_15", "plan_key": "starter",
    }, format="json")
    assert r.status_code == 400, r.data
    assert c.patch("/api/v1/platform/branding/", {
        "trial_enabled": True, "trial_default_days": 7, "trial_max_days": 10,
    }, format="json").status_code == 200
    r = c.post("/api/v1/platform/tenants/", {
        "tenant_name": "مدرسة التجربة", "owner_email": "trial-owner@example.com",
        "owner_password": "StrongPass123!", "access_mode": "TRIAL_CUSTOM",
        "trial_days": 11, "plan_key": "starter",
    }, format="json")
    assert r.status_code == 400, r.data
    r = c.post("/api/v1/platform/tenants/", {
        "tenant_name": "مدرسة التجربة", "owner_email": "trial-owner@example.com",
        "owner_password": "StrongPass123!", "access_mode": "TRIAL_15", "plan_key": "starter",
    }, format="json")
    assert r.status_code in (200, 201), r.data
    from apps.tenants.models import Tenant
    tenant = Tenant.objects.get(name="مدرسة التجربة")
    assert tenant.status == Tenant.Status.TRIAL
    assert tenant.get_settings()["finance_policy"]["currency"] == tenant.subscription.plan.currency
    # Ending/deleting the trial pauses access and clears trial dates.
    r = c.patch(f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/", {
        "plan_key": "starter", "status": "PAUSED",
    }, format="json")
    assert r.status_code == 200, r.data
    tenant.refresh_from_db()
    assert tenant.status == Tenant.Status.SUSPENDED and tenant.trial_ends_at is None
    assert tenant.subscription.trial_end is None


def test_tenant_finance_currency_setting(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    c = login_as(api_client, owner)
    r = c.patch("/api/v1/tenant/settings/", {"finance_policy": {"currency": "sar"}}, format="json")
    assert r.status_code == 200, r.data
    assert r.data["finance_policy"]["currency"] == "SAR"
    assert c.patch("/api/v1/tenant/settings/", {"finance_policy": {"currency": "SA"}}, format="json").status_code == 400
    teacher = UserFactory(tenant=tenant, role="TEACHER")
    assert login_as(APIClient(), teacher).patch(
        "/api/v1/tenant/settings/", {"finance_policy": {"currency": "USD"}}, format="json"
    ).status_code == 403


def test_dashboard_copy_texts_are_owner_editable(api_client):
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    c = login_as(APIClient(), admin)
    r = c.patch("/api/v1/platform/branding/", {"copy_texts": {
        "dashboard_teacher_pending_title": "تصحيحات معلقة",
        "platform_dashboard_title": "مركز إدارة المنصة",
    }}, format="json")
    assert r.status_code == 200, r.data
    data = APIClient().get("/api/v1/platform/branding/").data
    assert data["copy_texts"]["dashboard_teacher_pending_title"] == "تصحيحات معلقة"
    assert data["copy_texts"]["platform_dashboard_title"] == "مركز إدارة المنصة"
