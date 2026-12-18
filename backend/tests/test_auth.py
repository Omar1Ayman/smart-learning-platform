import pytest

from apps.accounts.models import User

from .conftest import login_as
from .factories import UserFactory

pytestmark = pytest.mark.django_db


def test_public_signup_is_closed(api_client):
    """No self-signup, no free plan: signup creates nothing, 403."""
    from apps.tenants.models import Tenant

    resp = api_client.post(
        "/api/v1/auth/signup/",
        {
            "tenant_name": "Future Center",
            "owner_email": "owner@future.test",
            "owner_password": "StrongPass123!",
        },
        format="json",
    )
    assert resp.status_code == 403, resp.data
    assert not User.objects.filter(email="owner@future.test").exists()
    assert not Tenant.objects.filter(name="Future Center").exists()


def test_login_then_me_returns_current_user_and_tenant(api_client):
    user = UserFactory(role=User.Role.TEACHER)
    client = login_as(api_client, user)
    resp = client.get("/api/v1/auth/me/")
    assert resp.status_code == 200
    assert resp.data["email"] == user.email
    assert resp.data["role"] == "TEACHER"
    assert resp.data["tenant"]["id"] == str(user.tenant_id)


def test_refresh_requires_cookie_not_body(api_client):
    # No cookie set on this fresh client — refresh must be rejected, not
    # fall back to reading a refresh token from the request body.
    resp = api_client.post("/api/v1/auth/refresh/", {}, format="json")
    assert resp.status_code == 401


def test_refresh_rejects_untrusted_browser_origin(api_client, settings):
    settings.CORS_ALLOWED_ORIGINS = ["https://school.example"]
    user = UserFactory()
    login_as(api_client, user)

    resp = api_client.post(
        "/api/v1/auth/refresh/",
        {},
        format="json",
        HTTP_ORIGIN="https://attacker.example",
    )

    assert resp.status_code == 403


def test_refresh_accepts_configured_browser_origin(api_client, settings):
    settings.CORS_ALLOWED_ORIGINS = ["https://school.example"]
    user = UserFactory()
    login_as(api_client, user)

    resp = api_client.post(
        "/api/v1/auth/refresh/",
        {},
        format="json",
        HTTP_ORIGIN="https://school.example",
    )

    assert resp.status_code == 200, resp.data
    # Reload waterfall: profile ships with refresh, no /auth/me/ needed.
    assert resp.data["user"]["id"] == str(user.id)
    assert resp.data["user"]["role"] == user.role


def test_wrong_password_is_rejected(api_client):
    user = UserFactory()
    resp = api_client.post(
        "/api/v1/auth/login/", {"email": user.email, "password": "not-the-password"}, format="json"
    )
    assert resp.status_code == 401


def test_unauthenticated_request_is_rejected(api_client):
    resp = api_client.get("/api/v1/academic-years/")
    assert resp.status_code == 401
