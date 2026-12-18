"""Identity redesign: optional email, phone/student_code login,
activation/reset links for email-less users, and the security
properties that must not weaken (throttling, no enumeration,
single-use expiring links, tenant isolation, privilege boundaries).
"""

import re
from urllib.parse import parse_qs, urlparse

import pytest
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from rest_framework.test import APIClient

from apps.accounts.identity import normalize_phone, resolve_user_by_identifier
from apps.accounts.models import User
from apps.audit.models import AuditLog

from .conftest import login_as
from .factories import TenantFactory, UserFactory

pytestmark = pytest.mark.django_db

STRONG = "StrongPass123!"


def owner_client(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    return tenant, owner, login_as(api_client, owner)


def create_user(client, payload):
    resp = client.post("/api/v1/users/", payload, format="json")
    assert resp.status_code == 201, resp.data
    return resp


def confirm_link(client, url, password=STRONG):
    params = parse_qs(urlparse(url).query)
    return client.post(
        "/api/v1/auth/password-reset/confirm/",
        {
            "uidb64": params["uidb64"][0],
            "token": params["token"][0],
            "new_password": password,
        },
        format="json",
    )


def login(identifier, password=STRONG, *, clear_throttle=True, **extra):
    """Fresh client login; clears throttle buckets unless the test is
    specifically about throttling."""
    if clear_throttle:
        cache.clear()
    client = APIClient()
    resp = client.post(
        "/api/v1/auth/login/",
        {"identifier": identifier, "password": password},
        format="json",
        **extra,
    )
    return client, resp


# ---------------------------------------------------------------------------
# Phone normalization / resolution units
# ---------------------------------------------------------------------------


def test_normalize_phone_variants():
    assert normalize_phone("+20 100-123-4567") == "+201001234567"
    assert normalize_phone("(0100) 123 4567") == "01001234567"
    assert normalize_phone("٠١٠٠١٢٣٤٥٦٧") == "01001234567"  # Arabic-Indic
    assert normalize_phone("") == ""
    assert normalize_phone(None) == ""


def test_create_user_without_email_and_superuser_requires_email():
    tenant = TenantFactory()
    user = User.objects.create_user(email=None, tenant=tenant, role="STUDENT")
    assert user.email is None
    assert user.student_code.startswith("STU-")
    assert str(user) == user.student_code
    with pytest.raises(ValueError):
        User.objects.create_superuser(email=None, password=STRONG)


# ---------------------------------------------------------------------------
# Student: no email, no phone — code is the identity
# ---------------------------------------------------------------------------


def test_student_no_email_create_activate_and_code_login(api_client, mailoutbox):
    tenant, owner, client = owner_client(api_client)
    resp = create_user(
        client,
        {"role": "STUDENT", "first_name": "Mona", "parent_phone": "0100 999 8888"},
    )
    data = resp.data
    assert data["email"] is None
    assert data["phone"] == ""
    assert re.fullmatch(r"STU-[0-9A-F]{10}", data["student_code"])
    assert data["parent_phone"] == "01009998888"  # normalized
    assert data["password_setup_pending"] is True
    assert data["invitation_url"]  # always returned for WhatsApp sharing
    assert len(mailoutbox) == 0  # no email -> no mail attempted

    # Cannot log in before activation (unusable password), generic error.
    _, resp_login = login(data["student_code"])
    assert resp_login.status_code == 401

    # Weak password rejected by policy; link still usable afterwards.
    weak = confirm_link(api_client, data["invitation_url"], password="aaaaaaaaaa")
    assert weak.status_code == 400
    ok = confirm_link(api_client, data["invitation_url"])
    assert ok.status_code == 200, ok.data
    assert AuditLog.objects.filter(action="user.account_activated").exists()

    # Single-use: the same link is dead now.
    reuse = confirm_link(api_client, data["invitation_url"], password="AnotherPass123!")
    assert reuse.status_code == 400

    # Login by student_code (case-insensitive) and via legacy email field.
    student_client, resp_login = login(data["student_code"].lower())
    assert resp_login.status_code == 200, resp_login.data
    assert "access" in resp_login.data and "refresh" not in resp_login.data
    student_client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp_login.data['access']}")
    me = student_client.get("/api/v1/auth/me/")
    assert me.data["email"] is None
    assert me.data["student_code"] == data["student_code"]
    assert me.data["tenant"]["id"] == str(tenant.id)

    cache.clear()
    legacy = APIClient().post(
        "/api/v1/auth/login/",
        {"email": data["student_code"], "password": STRONG},
        format="json",
    )
    assert legacy.status_code == 200


# ---------------------------------------------------------------------------
# Teacher / parent: phone-only
# ---------------------------------------------------------------------------


def test_teacher_phone_only_create_and_login(api_client, mailoutbox):
    _, _, client = owner_client(api_client)
    resp = create_user(
        client,
        {"role": "TEACHER", "first_name": "Ahmed", "phone": "+20 100-123-4567"},
    )
    assert resp.data["email"] is None
    assert resp.data["phone"] == "+201001234567"
    assert resp.data["invitation_url"]
    assert len(mailoutbox) == 0
    assert confirm_link(api_client, resp.data["invitation_url"]).status_code == 200

    for identifier in ("+201001234567", "+20 100 123 4567", "+٢٠١٠٠١٢٣٤٥٦٧"):
        _, resp_login = login(identifier)
        assert resp_login.status_code == 200, (identifier, resp_login.data)


def test_parent_phone_login(api_client):
    _, _, client = owner_client(api_client)
    resp = create_user(client, {"role": "PARENT", "first_name": "Fatma", "phone": "01005554444"})
    assert confirm_link(api_client, resp.data["invitation_url"]).status_code == 200
    _, resp_login = login("0100-555-4444")
    assert resp_login.status_code == 200
    assert resolve_user_by_identifier("01005554444").role == "PARENT"


def test_staff_roles_require_phone_or_email(api_client):
    _, _, client = owner_client(api_client)
    for role in ("TEACHER", "ADMIN", "PARENT"):
        resp = client.post("/api/v1/users/", {"role": role, "first_name": "X"}, format="json")
        assert resp.status_code == 400, (role, resp.data)
        assert "رقم الهاتف أو البريد الإلكتروني" in str(resp.data)


def test_email_login_still_works_case_insensitive(api_client):
    from .factories import DEFAULT_TEST_PASSWORD

    UserFactory(email="Owner@Example.test", role="OWNER")
    cache.clear()
    resp = APIClient().post(
        "/api/v1/auth/login/",
        {"email": "owner@example.TEST", "password": DEFAULT_TEST_PASSWORD},
        format="json",
    )
    assert resp.status_code == 200, resp.data


# ---------------------------------------------------------------------------
# Uniqueness
# ---------------------------------------------------------------------------


def test_duplicate_phone_and_email_rejected(api_client):
    _, _, client = owner_client(api_client)
    create_user(client, {"role": "TEACHER", "phone": "01001112222", "email": "a@example.test"})

    dup_phone = client.post(
        "/api/v1/users/",
        {"role": "PARENT", "phone": "0100 111 2222"},  # same after normalization
        format="json",
    )
    assert dup_phone.status_code == 400
    assert "رقم الهاتف" in str(dup_phone.data)

    dup_email = client.post(
        "/api/v1/users/",
        {"role": "TEACHER", "email": "A@EXAMPLE.test"},
        format="json",
    )
    assert dup_email.status_code == 400
    assert "البريد الإلكتروني" in str(dup_email.data)

    bad_phone = client.post(
        "/api/v1/users/", {"role": "TEACHER", "phone": "123"}, format="json"
    )
    assert bad_phone.status_code == 400


def test_many_users_can_have_no_email_or_phone(api_client):
    _, _, client = owner_client(api_client)
    for _ in range(3):
        create_user(client, {"role": "STUDENT", "first_name": "S"})
    assert User.objects.filter(email__isnull=True, phone="").count() == 3


# ---------------------------------------------------------------------------
# No enumeration / generic errors
# ---------------------------------------------------------------------------


def test_login_errors_are_generic_and_identical(api_client):
    active = UserFactory(email="real@example.test", role="TEACHER")
    inactive = UserFactory(email="off@example.test", role="TEACHER", is_active=False)
    pending = User.objects.create_user(
        email="pending@example.test", tenant=active.tenant, role="TEACHER", password=None
    )

    from .factories import DEFAULT_TEST_PASSWORD

    cases = [
        ("nobody@example.test", STRONG),  # unknown identifier
        ("01000000000", STRONG),  # unknown phone
        ("STU-0000000000", STRONG),  # unknown code
        (active.email, "WrongPass123!"),  # wrong password
        (inactive.email, DEFAULT_TEST_PASSWORD),  # inactive
        (pending.email, STRONG),  # password not set yet
    ]
    bodies = []
    for identifier, password in cases:
        _, resp = login(identifier, password=password)
        assert resp.status_code == 401, (identifier, resp.data)
        bodies.append(resp.data)
    assert all(body == bodies[0] for body in bodies), bodies
    assert AuditLog.objects.filter(action="user.login_failed").count() == len(cases)


def test_password_reset_request_generic_and_identifier_based(api_client, mailoutbox):
    _, _, client = owner_client(api_client)
    # Teacher with phone + email: reset by phone mails the email.
    resp = create_user(
        client,
        {"role": "TEACHER", "phone": "01007776666", "email": "teach@example.test"},
    )
    mailoutbox.clear()
    cache.clear()
    r1 = APIClient().post(
        "/api/v1/auth/password-reset/", {"identifier": "01007776666"}, format="json"
    )
    assert r1.status_code == 200
    assert len(mailoutbox) == 1
    assert mailoutbox[0].to == ["teach@example.test"]

    # Email-less student by code: same generic body, no mail.
    student = create_user(client, {"role": "STUDENT", "first_name": "NoMail"})
    mailoutbox.clear()
    cache.clear()
    r2 = APIClient().post(
        "/api/v1/auth/password-reset/",
        {"identifier": student.data["student_code"]},
        format="json",
    )
    assert r2.status_code == 200
    assert r2.data == r1.data
    assert "مسؤول المدرسة" in r2.data["detail"]
    assert len(mailoutbox) == 0

    # Unknown identifier: identical response.
    cache.clear()
    r3 = APIClient().post(
        "/api/v1/auth/password-reset/", {"identifier": "ghost@example.test"}, format="json"
    )
    assert r3.status_code == 200
    assert r3.data == r1.data
    assert len(mailoutbox) == 0


# ---------------------------------------------------------------------------
# Resend invitation / admin reset link
# ---------------------------------------------------------------------------


def test_resend_invitation_for_email_less_user(api_client, mailoutbox):
    _, _, client = owner_client(api_client)
    created = create_user(client, {"role": "STUDENT", "first_name": "Re"})
    user_id = created.data["id"]
    mailoutbox.clear()
    resp = client.post(f"/api/v1/users/{user_id}/resend-invitation/", {}, format="json")
    assert resp.status_code == 200, resp.data
    assert resp.data["invitation_url"]
    assert len(mailoutbox) == 0
    assert confirm_link(api_client, resp.data["invitation_url"]).status_code == 200
    # After activation, resend-invitation refuses (reset link is the path).
    again = client.post(f"/api/v1/users/{user_id}/resend-invitation/", {}, format="json")
    assert again.status_code == 400


def test_admin_reset_password_link_flow_and_session_revocation(api_client):
    _, _, client = owner_client(api_client)
    created = create_user(client, {"role": "TEACHER", "phone": "01003332222"})
    assert confirm_link(api_client, created.data["invitation_url"]).status_code == 200

    teacher_client, resp_login = login("01003332222")
    assert resp_login.status_code == 200
    old_refresh_cookie = resp_login.cookies["refresh_token"].value

    resp = client.post(
        f"/api/v1/users/{created.data['id']}/reset-password-link/", {}, format="json"
    )
    assert resp.status_code == 200, resp.data
    assert resp.data["invitation_url"]
    assert AuditLog.objects.filter(action="user.reset_link_issued").exists()

    assert (
        confirm_link(api_client, resp.data["invitation_url"], password="NewStrongPass123!").status_code
        == 200
    )
    # Single-use + old password dead + new password works.
    assert confirm_link(api_client, resp.data["invitation_url"]).status_code == 400
    _, old = login("01003332222", password=STRONG)
    assert old.status_code == 401
    _, new = login("01003332222", password="NewStrongPass123!")
    assert new.status_code == 200

    # Pre-reset refresh cookie is revoked.
    stale = APIClient()
    stale.cookies["refresh_token"] = old_refresh_cookie
    cache.clear()
    assert stale.post("/api/v1/auth/refresh/", {}, format="json").status_code == 401


def test_reset_link_expires(api_client):
    user = UserFactory(role="TEACHER")
    expired_ts = default_token_generator._num_seconds(default_token_generator._now()) - (
        settings.PASSWORD_RESET_TIMEOUT + 60
    )
    token = default_token_generator._make_token_with_timestamp(
        user, expired_ts, default_token_generator.secret
    )
    from django.utils.encoding import force_bytes
    from django.utils.http import urlsafe_base64_encode

    resp = api_client.post(
        "/api/v1/auth/password-reset/confirm/",
        {
            "uidb64": urlsafe_base64_encode(force_bytes(user.pk)),
            "token": token,
            "new_password": STRONG,
        },
        format="json",
    )
    assert resp.status_code == 400
    assert settings.PASSWORD_RESET_TIMEOUT == 60 * 60


# ---------------------------------------------------------------------------
# Tenant isolation / privilege escalation
# ---------------------------------------------------------------------------


def test_cross_tenant_user_endpoints_are_404(api_client):
    _, _, client_a = owner_client(api_client)
    tenant_b = TenantFactory()
    victim = UserFactory(tenant=tenant_b, role="STUDENT", email=None, phone="01004445555")

    assert client_a.get(f"/api/v1/users/{victim.id}/").status_code == 404
    assert (
        client_a.patch(f"/api/v1/users/{victim.id}/", {"phone": "01009990000"}, format="json").status_code
        == 404
    )
    assert (
        client_a.post(f"/api/v1/users/{victim.id}/reset-password-link/", {}, format="json").status_code
        == 404
    )
    assert (
        client_a.post(f"/api/v1/users/{victim.id}/resend-invitation/", {}, format="json").status_code
        == 404
    )
    assert client_a.delete(f"/api/v1/users/{victim.id}/").status_code == 404
    victim.refresh_from_db()
    assert victim.phone == "01004445555"


def test_privilege_escalation_on_create_is_blocked(api_client):
    tenant, owner, client = owner_client(api_client)
    other_tenant = TenantFactory()

    # Cannot create OWNER / platform admin; injected flags are ignored.
    resp = client.post(
        "/api/v1/users/",
        {"role": "OWNER", "email": "evil@example.test"},
        format="json",
    )
    assert resp.status_code == 400

    created = create_user(
        client,
        {
            "role": "TEACHER",
            "phone": "01006667777",
            "is_platform_admin": True,
            "is_staff": True,
            "is_superuser": True,
            "tenant": str(other_tenant.id),
        },
    )
    user = User.objects.get(id=created.data["id"])
    assert user.is_platform_admin is False
    assert user.is_staff is False
    assert user.is_superuser is False
    assert user.tenant_id == tenant.id

    # Student/teacher cannot create users or issue reset links.
    for role in ("STUDENT", "TEACHER"):
        actor = UserFactory(tenant=tenant, role=role)
        actor_client = login_as(APIClient(), actor)
        cache.clear()
        assert (
            actor_client.post(
                "/api/v1/users/", {"role": "STUDENT"}, format="json"
            ).status_code
            == 403
        )
        assert (
            actor_client.post(
                f"/api/v1/users/{user.id}/reset-password-link/", {}, format="json"
            ).status_code
            == 403
        )


def test_admin_cannot_take_over_owner_or_peer_admin(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    admin = UserFactory(tenant=tenant, role="ADMIN")
    peer_admin = UserFactory(tenant=tenant, role="ADMIN")
    student = UserFactory(tenant=tenant, role="STUDENT")
    client = login_as(api_client, admin)

    for target in (owner, peer_admin):
        assert (
            client.post(
                f"/api/v1/users/{target.id}/reset-password-link/", {}, format="json"
            ).status_code
            == 403
        )
        assert (
            client.patch(
                f"/api/v1/users/{target.id}/", {"phone": "01001230000"}, format="json"
            ).status_code
            == 403
        )
    # But an admin CAN issue a reset link for a student.
    resp = client.post(f"/api/v1/users/{student.id}/reset-password-link/", {}, format="json")
    assert resp.status_code == 200, resp.data


# ---------------------------------------------------------------------------
# Update phone / search
# ---------------------------------------------------------------------------


def test_update_phone_rules_and_search(api_client):
    _, _, client = owner_client(api_client)
    teacher = create_user(client, {"role": "TEACHER", "phone": "01001110000"})
    other = create_user(client, {"role": "TEACHER", "phone": "01002220000"})

    resp = client.patch(
        f"/api/v1/users/{teacher.data['id']}/",
        {"phone": "0100 333 4444"},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert resp.data["phone"] == "01003334444"

    dup = client.patch(
        f"/api/v1/users/{teacher.data['id']}/", {"phone": "01002220000"}, format="json"
    )
    assert dup.status_code == 400

    # Email-less teacher cannot have their only identifier cleared.
    clear = client.patch(
        f"/api/v1/users/{teacher.data['id']}/", {"phone": ""}, format="json"
    )
    assert clear.status_code == 400

    found = client.get("/api/v1/users/?search=01003334444")
    assert found.status_code == 200
    assert [r["id"] for r in found.data["results"]] == [teacher.data["id"]]
    assert other.data["phone"] == "01002220000"


# ---------------------------------------------------------------------------
# Throttling + JWT tampering
# ---------------------------------------------------------------------------


def test_login_identifier_throttle_across_ips(api_client):
    user = UserFactory(email="victim@example.test", role="TEACHER")
    from .factories import DEFAULT_TEST_PASSWORD

    cache.clear()
    # 10 failed attempts, each from a different IP (per-IP bucket never
    # fills) — the per-identifier bucket must stop the 11th.
    for i in range(10):
        resp = APIClient().post(
            "/api/v1/auth/login/",
            {"identifier": user.email, "password": "WrongPass123!"},
            format="json",
            HTTP_X_FORWARDED_FOR=f"203.0.113.{i + 1}",
        )
        assert resp.status_code == 401, (i, resp.data)
    resp = APIClient().post(
        "/api/v1/auth/login/",
        {"identifier": user.email, "password": DEFAULT_TEST_PASSWORD},
        format="json",
        HTTP_X_FORWARDED_FOR="203.0.113.99",
    )
    assert resp.status_code == 429
    # Retry-After must be present so the UI can state the real wait.
    assert int(resp.headers.get("Retry-After", "0")) > 60


def test_successful_logins_do_not_consume_identifier_throttle(api_client):
    user = UserFactory(email="regular@example.test", role="TEACHER")
    from .factories import DEFAULT_TEST_PASSWORD

    cache.clear()
    for _ in range(12):
        resp = APIClient().post(
            "/api/v1/auth/login/",
            {"identifier": user.email, "password": DEFAULT_TEST_PASSWORD},
            format="json",
        )
        assert resp.status_code == 200, resp.data


def test_login_ip_throttle_applies_to_identifier_login(api_client):
    user = UserFactory(role="STUDENT", email=None)
    cache.clear()
    for i in range(30):
        resp = APIClient().post(
            "/api/v1/auth/login/",
            {"identifier": f"NOPE-{i}", "password": "WrongPass123!"},
            format="json",
        )
        assert resp.status_code == 401
    resp = APIClient().post(
        "/api/v1/auth/login/",
        {"identifier": user.student_code, "password": "WrongPass123!"},
        format="json",
    )
    assert resp.status_code == 429


def test_tampered_jwt_is_rejected(api_client):
    user = UserFactory(role="TEACHER")
    client = login_as(api_client, user)
    token = client._credentials["HTTP_AUTHORIZATION"].split()[1]
    header, payload, signature = token.split(".")
    tampered = f"{header}.{payload}.{'A' * len(signature)}"
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tampered}")
    assert client.get("/api/v1/auth/me/").status_code == 401


def test_search_and_ordering_injection_probes(api_client):
    _, _, client = owner_client(api_client)
    create_user(client, {"role": "STUDENT", "first_name": "Probe"})
    for q in ("' OR '1'='1", "%'; DROP TABLE accounts_user;--", "x' UNION SELECT"):
        resp = client.get("/api/v1/users/", {"search": q})
        assert resp.status_code == 200
        assert resp.data["count"] == 0
    # Ordering is whitelisted; a bogus/injected field is ignored, not executed.
    resp = client.get("/api/v1/users/", {"ordering": "email; DROP TABLE accounts_user"})
    assert resp.status_code == 200
    assert User.objects.exists()


def test_unauthenticated_user_endpoints_rejected(api_client):
    tenant = TenantFactory()
    victim = UserFactory(tenant=tenant, role="STUDENT")
    assert api_client.get("/api/v1/users/").status_code == 401
    assert api_client.get(f"/api/v1/users/{victim.id}/").status_code == 401
    assert (
        api_client.post(
            f"/api/v1/users/{victim.id}/reset-password-link/", {}, format="json"
        ).status_code
        == 401
    )
