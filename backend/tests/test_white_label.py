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
    tenant = TenantFactory(); owner = UserFactory(tenant=tenant, role="OWNER")
    c = login_as(api_client, owner)
    assert c.patch("/api/v1/platform/branding/", {"platform_name": "مخترق"}, format="json").status_code == 403
    admin = UserFactory(tenant=None, role="OWNER", is_platform_admin=True)
    c2 = login_as(APIClient(), admin)
    r = c2.patch("/api/v1/platform/branding/", {"platform_name": "منصتي", "primary_color": "#112233", "announcements": [{"title": "خبر", "detail": "اليوم"}]}, format="json")
    assert r.status_code == 200, r.data
    assert anon.get("/api/v1/platform/branding/").data["platform_name"] == "منصتي"
    assert c2.patch("/api/v1/platform/branding/", {"logo_url": "http://x.test/logo.png"}, format="json").status_code == 400
    assert c2.patch("/api/v1/platform/branding/", {"accent_color": "red;evil"}, format="json").status_code == 400

def test_school_branding_requires_pro(api_client):
    tenant = TenantFactory(); owner = UserFactory(tenant=tenant, role="OWNER")
    c = login_as(api_client, owner)
    assert c.get("/api/v1/tenant/branding/").data["custom_branding"] is False
    assert c.patch("/api/v1/tenant/branding/", {"accent_color": "#112233"}, format="json").status_code == 403
    enable_pro_features(tenant)
    r = c.patch("/api/v1/tenant/branding/", {"accent_color": "#112233"}, format="json")
    assert r.status_code == 200 and r.data["accent_color"] == "#112233"
