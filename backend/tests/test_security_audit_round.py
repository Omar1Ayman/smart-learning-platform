"""Security/logic audit round — credential-link exposure + 2FA hardening.

Findings covered:
1. `invitation_url` was serialized for every pending account to anyone
   who could list users — a TEACHER viewing their roster could activate
   (impersonate) a pending student, and an ADMIN could take over a
   pending OWNER/peer ADMIN, bypassing the resend/reset actions'
   privilege check. The serializer now applies the same
   can_issue_credential_link rule.
2. TOTP login codes were replayable within their validity window and
   the twofa_token could mint multiple sessions. Both are single-use.
3. The TOTP secret was stored plaintext; it is now encrypted at rest
   (legacy plaintext rows still verify until migration 0008 runs).
4. Recovery codes carried only ~32 bits of entropy; now 64.
"""

import pyotp
import pytest
from django.test import RequestFactory

from apps.accounts.invitations import can_issue_credential_link
from apps.accounts.models import User
from apps.accounts.serializers import UserSerializer
from apps.accounts.two_factor import (
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_recovery_codes,
    generate_secret,
    verify_totp_code,
)

from .conftest import login_as
from .factories import DEFAULT_TEST_PASSWORD, TenantFactory, UserFactory

pytestmark = pytest.mark.django_db


def _pending_user(tenant, role):
    user = UserFactory(tenant=tenant, role=role)
    user.set_unusable_password()
    user.save(update_fields=["password"])
    return user


def _serialized_invitation_url(actor, target):
    request = RequestFactory().get("/api/v1/users/")
    request.user = actor
    return UserSerializer(target, context={"request": request}).data["invitation_url"]


def test_teacher_cannot_see_pending_student_invitation_url():
    tenant = TenantFactory()
    teacher = UserFactory(tenant=tenant, role=User.Role.TEACHER)
    student = _pending_user(tenant, User.Role.STUDENT)
    assert _serialized_invitation_url(teacher, student) is None


def test_admin_cannot_see_pending_owner_or_peer_admin_invitation_url():
    tenant = TenantFactory()
    admin = UserFactory(tenant=tenant, role=User.Role.ADMIN)
    owner = _pending_user(tenant, User.Role.OWNER)
    peer_admin = _pending_user(tenant, User.Role.ADMIN)
    assert _serialized_invitation_url(admin, owner) is None
    assert _serialized_invitation_url(admin, peer_admin) is None


def test_admin_and_owner_still_get_links_they_may_issue():
    tenant = TenantFactory()
    admin = UserFactory(tenant=tenant, role=User.Role.ADMIN)
    owner = UserFactory(tenant=tenant, role=User.Role.OWNER)
    student = _pending_user(tenant, User.Role.STUDENT)
    pending_admin = _pending_user(tenant, User.Role.ADMIN)
    assert _serialized_invitation_url(admin, student)
    assert _serialized_invitation_url(owner, pending_admin)


def test_can_issue_credential_link_matrix():
    tenant = TenantFactory()
    student = UserFactory(tenant=tenant, role=User.Role.STUDENT)
    parent = UserFactory(tenant=tenant, role=User.Role.PARENT)
    assert not can_issue_credential_link(student, parent)
    assert not can_issue_credential_link(None, parent)
    assert can_issue_credential_link(parent, parent)


def test_users_list_api_hides_invitation_url_from_admin_for_owner(api_client):
    tenant = TenantFactory()
    admin = UserFactory(tenant=tenant, role=User.Role.ADMIN)
    owner = _pending_user(tenant, User.Role.OWNER)
    client = login_as(api_client, admin)
    r = client.get("/api/v1/users/")
    assert r.status_code == 200
    rows = r.data["results"] if isinstance(r.data, dict) else r.data
    owner_row = next(row for row in rows if row["id"] == str(owner.id))
    assert owner_row["invitation_url"] is None
    assert owner_row["password_setup_pending"] is True


def test_totp_secret_encrypted_at_rest_and_legacy_still_verifies():
    secret = generate_secret()
    stored = encrypt_totp_secret(secret)
    assert stored != secret
    assert secret not in stored
    assert decrypt_totp_secret(stored) == secret
    code = pyotp.totp.TOTP(secret).now()
    assert verify_totp_code(stored, code)
    # Legacy plaintext row (pre-migration) keeps working.
    assert verify_totp_code(secret, code)
    # Corrupted encrypted value fails closed.
    assert not verify_totp_code("enc:v1:not-a-token", code)


def test_recovery_codes_have_64_bits_of_entropy():
    codes = generate_recovery_codes()
    assert len(codes) == 8
    for code in codes:
        assert len(code.replace("-", "")) == 16  # 16 hex chars = 64 bits


def _enable_2fa(client):
    data = client.post("/api/v1/auth/2fa/setup/", {"password": DEFAULT_TEST_PASSWORD}, format="json").data
    code = pyotp.totp.TOTP(data["secret"]).now()
    r = client.post("/api/v1/auth/2fa/enable/", {"code": code}, format="json")
    assert r.status_code == 200, r.data
    return data


def test_setup_stores_encrypted_secret(api_client):
    user = UserFactory(password="TestPass123!")
    client = login_as(api_client, user)
    data = _enable_2fa(client)
    user.refresh_from_db()
    assert user.two_factor_secret.startswith("enc:v1:")
    assert data["secret"] not in user.two_factor_secret


def test_totp_login_code_and_token_are_single_use(api_client):
    user = UserFactory(password="TestPass123!")
    client = login_as(api_client, user)
    data = _enable_2fa(client)
    code = pyotp.totp.TOTP(data["secret"]).now()

    def attempt():
        r = api_client.post(
            "/api/v1/auth/login/",
            {"email": user.email, "password": "TestPass123!"},
            format="json",
        )
        token = r.data["twofa_token"]
        return token, api_client.post(
            "/api/v1/auth/login/2fa/",
            {"twofa_token": token, "code": code},
            format="json",
        )

    token, first = attempt()
    assert first.status_code == 200, first.data

    # Replaying the same twofa_token is rejected outright.
    replay = api_client.post(
        "/api/v1/auth/login/2fa/",
        {"twofa_token": token, "code": code},
        format="json",
    )
    assert replay.status_code == 401

    # A fresh token with the same (already spent) TOTP code is rejected.
    _, second = attempt()
    assert second.status_code == 400
