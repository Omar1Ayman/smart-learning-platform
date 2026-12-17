"""Regression tests for the 2026-12-17 backend security audit fixes."""

import pytest
from django.core import mail
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.accounts.models import UserSession
from apps.tenants.models import Tenant

from .conftest import login_as
from .factories import UserFactory
from .test_password_reset import _extract_reset_url

pytestmark = pytest.mark.django_db


def test_password_reset_revokes_existing_refresh_session(api_client):
    user = UserFactory(email="revoke@example.test")
    client = login_as(api_client, user)
    assert UserSession.objects.filter(user=user, revoked_at__isnull=True).exists()

    mail.outbox = []
    client.post("/api/v1/auth/password-reset/", {"email": user.email}, format="json")
    uidb64, token = _extract_reset_url(mail.outbox[0].body)
    resp = client.post(
        "/api/v1/auth/password-reset/confirm/",
        {"uidb64": uidb64, "token": token, "new_password": "NewStrongPass123!"},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert not UserSession.objects.filter(user=user, revoked_at__isnull=True).exists()
    # The pre-reset refresh cookie must no longer mint access tokens.
    assert client.post("/api/v1/auth/refresh/", {}, format="json").status_code == 401


def test_signup_rejects_common_password(api_client):
    resp = api_client.post(
        "/api/v1/auth/signup/",
        {
            "tenant_name": "Weak Center",
            "owner_email": "weak@example.test",
            "owner_password": "password123",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert not Tenant.objects.filter(name="Weak Center").exists()


def test_signup_creates_tracked_session(api_client):
    resp = api_client.post(
        "/api/v1/auth/signup/",
        {
            "tenant_name": "Tracked Center",
            "owner_email": "tracked@example.test",
            "owner_password": "StrongPass123!",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.data
    assert resp.data["session_id"]
    assert UserSession.objects.filter(id=resp.data["session_id"]).exists()


def test_public_school_get_does_not_create_demo_tenant(api_client):
    resp = api_client.get("/api/v1/public/school/nile-international/")
    assert resp.status_code == 404
    assert not Tenant.objects.filter(slug="nile-international").exists()


@pytest.mark.parametrize("command", ["seed_demo_data", "reset_and_seed"])
def test_demo_seed_refused_when_debug_off(command, settings, monkeypatch):
    settings.DEBUG = False
    monkeypatch.delenv("ALLOW_DEMO_SEED", raising=False)
    with pytest.raises(CommandError):
        call_command(command)


def test_django_admin_not_exposed_when_debug_off(api_client, settings):
    # Test settings run DEBUG=False and DJANGO_ADMIN_ENABLED is unset,
    # so /admin/ must not resolve (platform has its own /platform UI).
    assert settings.DEBUG is False
    assert api_client.get("/admin/").status_code == 404


def test_throttle_num_proxies_and_reset_timeout(settings):
    assert settings.REST_FRAMEWORK["NUM_PROXIES"] == 1
    assert settings.PASSWORD_RESET_TIMEOUT == 60 * 60


def test_login_throttle_blocks_after_five_attempts(api_client):
    codes = [
        api_client.post(
            "/api/v1/auth/login/",
            {"email": "nobody@example.test", "password": "WrongPass123!"},
            format="json",
        ).status_code
        for _ in range(7)
    ]
    assert codes[:5] == [401] * 5
    assert codes[5:] == [429, 429]
