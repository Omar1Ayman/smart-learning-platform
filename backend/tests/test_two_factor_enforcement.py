"""Mandatory 2FA for platform admin + tenant OWNERs.

Modes (TWO_FACTOR_ENFORCEMENT): off / grace (default, warn only) /
enforce (block). TWO_FACTOR_ENFORCE_AFTER optionally defers blocking
until a deadline, after which even grace mode blocks.
"""

from datetime import timedelta

import pyotp
import pytest
from django.test import override_settings
from django.utils import timezone

from apps.accounts.models import User

from .conftest import login_as
from .factories import DEFAULT_TEST_PASSWORD, UserFactory

pytestmark = pytest.mark.django_db

USERS_URL = "/api/v1/users/"  # sensitive: full tenant roster
ME_URL = "/api/v1/auth/me/"
SETUP_URL = "/api/v1/auth/2fa/setup/"
ENABLE_URL = "/api/v1/auth/2fa/enable/"


def _owner():
    return UserFactory(role="OWNER")


def _platform_admin(email="root@platform.test"):
    return User.objects.create_user(
        email=email,
        password=DEFAULT_TEST_PASSWORD,
        is_platform_admin=True,
    )


def _enroll(client):
    """Run the real setup+enable flow; returns after 2FA is on."""
    setup = client.post(SETUP_URL, {"password": DEFAULT_TEST_PASSWORD}, format="json")
    assert setup.status_code == 200, setup.data
    code = pyotp.totp.TOTP(setup.data["secret"]).now()
    enable = client.post(ENABLE_URL, {"code": code, "password": DEFAULT_TEST_PASSWORD}, format="json")
    assert enable.status_code == 200, enable.data


# ---------- enforce mode: blocking + allowlist ----------


@override_settings(TWO_FACTOR_ENFORCEMENT="enforce", TWO_FACTOR_ENFORCE_AFTER="")
def test_owner_without_2fa_blocked_from_sensitive_endpoint(api_client):
    client = login_as(api_client, _owner())
    resp = client.get(USERS_URL)
    assert resp.status_code == 403
    assert resp.data["error"]["detail"]["code"] == "two_factor_required"
    assert resp.data["error"]["detail"]["two_factor_enforcement"] == "enforce"


@override_settings(TWO_FACTOR_ENFORCEMENT="enforce", TWO_FACTOR_ENFORCE_AFTER="")
def test_blocked_owner_can_reach_me_and_enroll(api_client):
    owner = _owner()
    client = login_as(api_client, owner)

    me = client.get(ME_URL)
    assert me.status_code == 200
    assert me.data["two_factor_required"] is True
    assert me.data["two_factor_enforcement"] == "enforce"
    assert me.data["two_factor_enabled"] is False

    # Enrollment itself must stay reachable, and lifts the block.
    _enroll(client)
    owner.refresh_from_db()
    assert owner.two_factor_enabled is True
    assert client.get(USERS_URL).status_code == 200
    me = client.get(ME_URL)
    assert me.data["two_factor_required"] is False
    assert me.data["two_factor_enforcement"] == "off"


@override_settings(TWO_FACTOR_ENFORCEMENT="enforce", TWO_FACTOR_ENFORCE_AFTER="")
def test_blocked_owner_can_logout_and_change_password(api_client):
    client = login_as(api_client, _owner())
    # Wrong current password proves the endpoint was reached (400 from
    # the view, not a 403 from enforcement).
    resp = client.post(
        "/api/v1/auth/change-password/",
        {
            "current_password": "not-the-password",
            "new_password": "AnotherPass123!",
            "confirm_password": "AnotherPass123!",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert client.post("/api/v1/auth/logout/").status_code == 204


@override_settings(TWO_FACTOR_ENFORCEMENT="enforce", TWO_FACTOR_ENFORCE_AFTER="")
def test_platform_admin_without_2fa_blocked(api_client):
    client = login_as(api_client, _platform_admin())
    resp = client.get("/api/v1/platform/tenants/")
    assert resp.status_code == 403
    assert resp.data["error"]["detail"]["code"] == "two_factor_required"
    # ...but can still read me and enroll.
    assert client.get(ME_URL).status_code == 200
    _enroll(client)
    assert client.get("/api/v1/platform/tenants/").status_code == 200


# ---------- grace / off / deadline: no blocking ----------


@override_settings(TWO_FACTOR_ENFORCEMENT="grace", TWO_FACTOR_ENFORCE_AFTER="")
def test_owner_without_2fa_not_blocked_in_grace_but_warned(api_client):
    client = login_as(api_client, _owner())
    assert client.get(USERS_URL).status_code == 200
    me = client.get(ME_URL)
    assert me.data["two_factor_required"] is True
    assert me.data["two_factor_enforcement"] == "grace"


@override_settings(TWO_FACTOR_ENFORCEMENT="off", TWO_FACTOR_ENFORCE_AFTER="")
def test_owner_without_2fa_not_blocked_or_warned_when_off(api_client):
    client = login_as(api_client, _owner())
    assert client.get(USERS_URL).status_code == 200
    me = client.get(ME_URL)
    assert me.data["two_factor_required"] is False
    assert me.data["two_factor_enforcement"] == "off"


def test_default_mode_is_grace(api_client):
    # No override: the shipped default must never lock owners out on
    # deploy, but must surface the requirement.
    client = login_as(api_client, _owner())
    assert client.get(USERS_URL).status_code == 200
    me = client.get(ME_URL)
    assert me.data["two_factor_required"] is True
    assert me.data["two_factor_enforcement"] == "grace"


@override_settings(
    TWO_FACTOR_ENFORCEMENT="grace",
    TWO_FACTOR_ENFORCE_AFTER=(timezone.now() - timedelta(days=1)).isoformat(),
)
def test_grace_blocks_after_deadline_passes(api_client):
    client = login_as(api_client, _owner())
    assert client.get(USERS_URL).status_code == 403
    me = client.get(ME_URL)
    assert me.data["two_factor_enforcement"] == "enforce"
    assert me.data["two_factor_enforce_after"] is not None


@override_settings(
    TWO_FACTOR_ENFORCEMENT="enforce",
    TWO_FACTOR_ENFORCE_AFTER=(timezone.now() + timedelta(days=7)).date().isoformat(),
)
def test_enforce_deferred_until_deadline(api_client):
    client = login_as(api_client, _owner())
    assert client.get(USERS_URL).status_code == 200
    me = client.get(ME_URL)
    assert me.data["two_factor_required"] is True
    assert me.data["two_factor_enforcement"] == "grace"


# ---------- who is NOT blocked ----------


@override_settings(TWO_FACTOR_ENFORCEMENT="enforce", TWO_FACTOR_ENFORCE_AFTER="")
@pytest.mark.parametrize("role", ["ADMIN", "TEACHER"])
def test_admin_and_teacher_without_2fa_not_blocked(api_client, role):
    client = login_as(api_client, UserFactory(role=role))
    assert client.get(USERS_URL).status_code == 200
    me = client.get(ME_URL)
    assert me.data["two_factor_required"] is False
    assert me.data["two_factor_enforcement"] == "off"


@override_settings(TWO_FACTOR_ENFORCEMENT="enforce", TWO_FACTOR_ENFORCE_AFTER="")
def test_owner_with_2fa_enabled_not_blocked(api_client):
    owner = _owner()
    # Enroll under grace, then the enforce override applies to the
    # already-authenticated client (enforcement reads settings live).
    with override_settings(TWO_FACTOR_ENFORCEMENT="grace"):
        client = login_as(api_client, owner)
        _enroll(client)
    assert client.get(USERS_URL).status_code == 200


# ---------- login payload + public endpoints + disable guard ----------


@override_settings(TWO_FACTOR_ENFORCEMENT="enforce", TWO_FACTOR_ENFORCE_AFTER="")
def test_login_response_reports_requirement(api_client):
    owner = _owner()
    resp = api_client.post(
        "/api/v1/auth/login/",
        {"email": owner.email, "password": DEFAULT_TEST_PASSWORD},
        format="json",
    )
    assert resp.status_code == 200
    assert "access" in resp.data
    assert resp.data["two_factor_required"] is True
    assert resp.data["two_factor_enforcement"] == "enforce"


@override_settings(TWO_FACTOR_ENFORCEMENT="enforce", TWO_FACTOR_ENFORCE_AFTER="")
def test_public_endpoints_not_broken_for_blocked_owner(api_client):
    client = login_as(api_client, _owner())
    # AllowAny + authentication_classes=[] public plans list.
    assert client.get("/api/v1/billing/plans/").status_code == 200
    # AllowAny branding GET runs default auth but is safe-method exempt.
    assert client.get("/api/v1/platform/branding/").status_code == 200
    # Password reset request stays reachable (generic 200).
    resp = client.post(
        "/api/v1/auth/password-reset/",
        {"identifier": "nobody@example.test"},
        format="json",
    )
    assert resp.status_code == 200


@override_settings(TWO_FACTOR_ENFORCEMENT="grace", TWO_FACTOR_ENFORCE_AFTER="")
def test_mandated_owner_cannot_disable_2fa(api_client):
    owner = _owner()
    client = login_as(api_client, owner)
    setup = client.post(SETUP_URL, {"password": DEFAULT_TEST_PASSWORD}, format="json")
    secret = setup.data["secret"]
    code = pyotp.totp.TOTP(secret).now()
    assert client.post(ENABLE_URL, {"code": code, "password": DEFAULT_TEST_PASSWORD}, format="json").status_code == 200

    resp = client.post(
        "/api/v1/auth/2fa/disable/",
        {
            "password": DEFAULT_TEST_PASSWORD,
            "code": pyotp.totp.TOTP(secret).now(),
        },
        format="json",
    )
    assert resp.status_code == 403
    owner.refresh_from_db()
    assert owner.two_factor_enabled is True
