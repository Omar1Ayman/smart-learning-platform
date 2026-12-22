"""Guard + credential tests for the demo seed commands.

Covers: refusal with DEBUG=False unless BOTH opt-ins are present (flag +
environment confirmation), no account/tenant creation or deletion on
refusal, allowance in DEBUG or with the full opt-in, unique generated
passwords printed once, idempotent re-runs printing nothing, explicit
rotation, operator-supplied env passwords never being echoed, and
look-alike (unmarked) tenants never being deleted/re-passworded.
"""

import re
import secrets
from io import StringIO

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.accounts.models import User
from apps.common.seed_guard import (
    DEMO_SEED_ENV_VALUE,
    DEMO_SEED_ENV_VAR,
    SeedCredentials,
    enforce_seed_guard,
)
from apps.tenants.models import Tenant

pytestmark = pytest.mark.django_db

_CREDENTIAL_RE = re.compile(
    r"^SEED_CREDENTIAL role=(\S+) identifier=(\S+) password=(\S+)$", re.M
)

COMMANDS = ["seed_demo_school", "seed_demo_data", "reset_and_seed"]


@pytest.fixture(autouse=True)
def _clean_seed_env(monkeypatch):
    monkeypatch.delenv(DEMO_SEED_ENV_VAR, raising=False)
    monkeypatch.delenv("ALLOW_DEMO_SEED", raising=False)
    for role in ("PLATFORM_ADMIN", "OWNER", "ADMIN", "TEACHER", "STUDENT", "PARENT"):
        monkeypatch.delenv(f"SMART_DEMO_SEED_{role}_PASSWORD", raising=False)


def parse_credentials(output):
    return {
        identifier: password
        for _role, identifier, password in _CREDENTIAL_RE.findall(output)
    }


def run(command, **kwargs):
    out = StringIO()
    call_command(command, stdout=out, **kwargs)
    return out.getvalue()


def full_opt_in(monkeypatch):
    monkeypatch.setenv(DEMO_SEED_ENV_VAR, DEMO_SEED_ENV_VALUE)
    return {"allow_demo_seed": True}


# ----------------------------------------------------------------------
# Guard unit matrix
# ----------------------------------------------------------------------

def test_guard_matrix(settings, monkeypatch):
    settings.DEBUG = False
    with pytest.raises(CommandError):
        enforce_seed_guard(allow_flag=False)
    with pytest.raises(CommandError):  # flag alone is not enough
        enforce_seed_guard(allow_flag=True)
    monkeypatch.setenv(DEMO_SEED_ENV_VAR, DEMO_SEED_ENV_VALUE)
    with pytest.raises(CommandError):  # env alone is not enough
        enforce_seed_guard(allow_flag=False)
    enforce_seed_guard(allow_flag=True)  # double opt-in: allowed
    with pytest.raises(CommandError):  # destructive also needs --confirm
        enforce_seed_guard(allow_flag=True, destructive=True, confirm=False)
    enforce_seed_guard(allow_flag=True, destructive=True, confirm=True)
    monkeypatch.setenv(DEMO_SEED_ENV_VAR, "1")  # bare "1" is not the phrase
    with pytest.raises(CommandError):
        enforce_seed_guard(allow_flag=True)


def test_guard_debug_allows_but_wipe_still_needs_confirm(settings):
    settings.DEBUG = True
    enforce_seed_guard(allow_flag=False)
    with pytest.raises(CommandError):
        enforce_seed_guard(allow_flag=False, destructive=True, wipe=True)
    enforce_seed_guard(allow_flag=False, destructive=True, wipe=True, confirm=True)


# ----------------------------------------------------------------------
# Credential issuance unit behaviour
# ----------------------------------------------------------------------

def test_generated_passwords_are_unique_and_printed_once():
    credentials = SeedCredentials(roles=("OWNER", "TEACHER"))
    passwords = {
        credentials.password_for("TEACHER", f"teacher{i}@example.test")
        for i in range(20)
    }
    assert len(passwords) == 20
    assert all(len(p) >= 16 for p in passwords)
    out = StringIO()
    credentials.print_once(out)
    assert out.getvalue().count("SEED_CREDENTIAL") == 20


def test_env_password_is_used_but_never_echoed(monkeypatch):
    supplied = secrets.token_urlsafe(24)
    monkeypatch.setenv("SMART_DEMO_SEED_OWNER_PASSWORD", supplied)
    credentials = SeedCredentials(roles=("OWNER",))
    assert credentials.password_for("OWNER", "owner@example.test") == supplied
    out = StringIO()
    credentials.print_once(out)
    assert supplied not in out.getvalue()
    assert "password_source=environment" in out.getvalue()


def test_weak_or_duplicate_env_passwords_refused(monkeypatch):
    monkeypatch.setenv("SMART_DEMO_SEED_OWNER_PASSWORD", secrets.token_urlsafe(6))
    with pytest.raises(CommandError):
        SeedCredentials(roles=("OWNER",))
    shared = secrets.token_urlsafe(24)
    monkeypatch.setenv("SMART_DEMO_SEED_OWNER_PASSWORD", shared)
    monkeypatch.setenv("SMART_DEMO_SEED_ADMIN_PASSWORD", shared)
    with pytest.raises(CommandError):
        SeedCredentials(roles=("OWNER", "ADMIN"))


# ----------------------------------------------------------------------
# Command-level refusal: nothing created, nothing deleted
# ----------------------------------------------------------------------

@pytest.mark.parametrize("command", COMMANDS)
@pytest.mark.parametrize(
    "kwargs",
    [
        {},
        {"allow_demo_seed": True},  # flag only
        {"confirm": True},  # legacy confirm only
    ],
)
def test_seed_refused_in_production_without_double_opt_in(
    command, kwargs, settings
):
    settings.DEBUG = False
    sentinel = Tenant.objects.create(name="Real School", slug="real-school")
    User.objects.create_user(
        email="real@example.test",
        password=secrets.token_urlsafe(24),
        tenant=sentinel,
        role="OWNER",
    )
    with pytest.raises(CommandError):
        run(command, **kwargs)
    assert Tenant.objects.count() == 1
    assert User.objects.count() == 1
    assert not User.objects.filter(is_superuser=True).exists()


@pytest.mark.parametrize("command", COMMANDS)
def test_seed_refused_with_env_only(command, settings, monkeypatch):
    settings.DEBUG = False
    monkeypatch.setenv(DEMO_SEED_ENV_VAR, DEMO_SEED_ENV_VALUE)
    monkeypatch.setenv("ALLOW_DEMO_SEED", "1")  # legacy opt-in: ignored
    with pytest.raises(CommandError):
        run(command)
    assert not Tenant.objects.exists()
    assert not User.objects.exists()


@pytest.mark.parametrize(
    "command,destructive",
    [
        ("seed_demo_school", {"refresh": True}),
        ("seed_demo_data", {"force": True}),
        ("seed_demo_data", {"wipe": True}),
        ("reset_and_seed", {"force": True}),
        ("reset_and_seed", {"wipe": True}),
    ],
)
def test_destructive_seed_needs_confirm_even_with_opt_in(
    command, destructive, settings, monkeypatch
):
    settings.DEBUG = False
    sentinel = Tenant.objects.create(name="Real School", slug="real-school")
    with pytest.raises(CommandError):
        run(command, **full_opt_in(monkeypatch), **destructive)
    assert Tenant.objects.filter(pk=sentinel.pk).exists()
    assert not User.objects.exists()


# ----------------------------------------------------------------------
# Allowance + credential lifecycle (seed_demo_data)
# ----------------------------------------------------------------------

def test_seed_allowed_in_debug_and_rerun_prints_nothing(settings):
    settings.DEBUG = True
    output = run("seed_demo_data")
    creds = parse_credentials(output)
    tenant = Tenant.objects.get(slug="nile-international")
    users = User.objects.filter(tenant=tenant)
    assert len(creds) == users.count()
    assert len(set(creds.values())) == len(creds)  # unique per account
    owner = users.get(role="OWNER")
    assert owner.check_password(creds[owner.email])

    rerun = run("seed_demo_data")
    assert "SEED_CREDENTIAL" not in rerun
    owner.refresh_from_db()
    assert owner.check_password(creds[owner.email])  # unchanged


def test_seed_rotate_passwords_issues_fresh_working_passwords(settings):
    settings.DEBUG = True
    first = parse_credentials(run("seed_demo_data"))
    rotated = parse_credentials(run("seed_demo_data", rotate_passwords=True))
    assert rotated and set(rotated) == set(first)
    assert all(rotated[k] != first[k] for k in first)
    owner = User.objects.get(email="owner@nile.school")
    assert owner.check_password(rotated[owner.email])
    assert not owner.check_password(first[owner.email])


def test_seed_allowed_with_full_opt_in_when_debug_off(settings, monkeypatch):
    settings.DEBUG = False
    output = run("seed_demo_data", **full_opt_in(monkeypatch))
    assert parse_credentials(output)
    # Destructive rebuild with the full opt-in + confirm also works and
    # issues different passwords.
    first_owner = parse_credentials(output)["owner@nile.school"]
    rebuilt = run(
        "seed_demo_data", force=True, confirm=True, **full_opt_in(monkeypatch)
    )
    assert parse_credentials(rebuilt)["owner@nile.school"] != first_owner


def test_env_supplied_owner_password_not_echoed(settings, monkeypatch):
    settings.DEBUG = True
    supplied = secrets.token_urlsafe(24)
    monkeypatch.setenv("SMART_DEMO_SEED_OWNER_PASSWORD", supplied)
    output = run("seed_demo_data")
    assert supplied not in output
    owner = User.objects.get(email="owner@nile.school")
    assert owner.check_password(supplied)
    # Other roles still get generated, printed passwords.
    assert "teacher1@nile.school" in parse_credentials(output)


# ----------------------------------------------------------------------
# reset_and_seed: platform superuser lifecycle
# ----------------------------------------------------------------------

def test_reset_and_seed_platform_admin_lifecycle(settings, monkeypatch):
    settings.DEBUG = False
    output = run("reset_and_seed", **full_opt_in(monkeypatch))
    creds = parse_credentials(output)
    platform_admin = User.objects.get(email="admin@platform.test")
    assert platform_admin.is_platform_admin and platform_admin.is_superuser
    assert platform_admin.check_password(creds["admin@platform.test"])
    assert Tenant.objects.filter(slug="nile-international").exists()
    assert Tenant.objects.filter(slug="future-center").exists()

    rerun = run("reset_and_seed", **full_opt_in(monkeypatch))
    assert "SEED_CREDENTIAL" not in rerun
    platform_admin.refresh_from_db()
    assert platform_admin.check_password(creds["admin@platform.test"])

    rotated = parse_credentials(
        run("reset_and_seed", rotate_passwords=True, **full_opt_in(monkeypatch))
    )
    platform_admin.refresh_from_db()
    assert platform_admin.check_password(rotated["admin@platform.test"])
    assert not platform_admin.check_password(creds["admin@platform.test"])


# ----------------------------------------------------------------------
# Look-alike tenants are never deleted / re-passworded
# ----------------------------------------------------------------------

def test_force_refuses_unmarked_tenant_with_demo_slug(settings):
    settings.DEBUG = True
    real = Tenant.objects.create(name="Real Nile", slug="nile-international")
    with pytest.raises(CommandError):
        run("seed_demo_data", force=True)
    assert Tenant.objects.filter(pk=real.pk).exists()
    assert not User.objects.exists()


def test_rotate_refuses_unmarked_tenant_before_creating_superuser(settings):
    settings.DEBUG = True
    Tenant.objects.create(name="Real Future", slug="future-center")
    with pytest.raises(CommandError):
        run("reset_and_seed", rotate_passwords=True)
    assert not User.objects.filter(is_superuser=True).exists()
    assert not User.objects.exists()
