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
    assert "٤٩٩" in joined and "٩٩٩" in joined  # Basic/Pro pricing, no free plan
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
    anon=APIClient(); assert anon.get("/api/v1/platform/email-settings/").status_code in (401,403)
    tenant=TenantFactory(); owner=UserFactory(tenant=tenant,role="OWNER")
    assert login_as(api_client,owner).get("/api/v1/platform/email-settings/").status_code==403
    admin=UserFactory(tenant=None,role="OWNER",is_platform_admin=True); c=login_as(APIClient(),admin)
    r=c.get("/api/v1/platform/email-settings/"); assert r.status_code==200
    assert r.data["contact_email"]=="oa10003000@gmail.com" and r.data["smtp_host"]=="smtp.gmail.com"
    assert "smtp_password" not in r.data and "smtp_password_encrypted" not in r.data
    r=c.patch("/api/v1/platform/email-settings/",{"smtp_enabled":True,"smtp_password":"app-password-test"},format="json")
    assert r.status_code==200 and r.data["smtp_password_set"] is True and "app-password" not in str(r.data)
    from apps.platform_admin.models import PlatformBranding
    b=PlatformBranding.load(); assert b.smtp_password_encrypted and "app-password" not in b.smtp_password_encrypted
    assert anon.get("/api/v1/platform/branding/").data["contact_email"]=="oa10003000@gmail.com"
