"""Shared guard + credential issuance for the demo seed commands.

Security model
--------------
Demo seeds create login-capable accounts (``reset_and_seed`` also creates a
platform superuser), so they are treated as privileged provisioning, not as
ordinary data fixtures:

* With ``DEBUG=True`` (local development) a seed may run directly.
* With ``DEBUG=False`` a seed runs only with a *double* opt-in: the
  ``--allow-demo-seed`` command-line flag AND the environment variable
  ``SMART_ALLOW_DEMO_SEED`` set to the exact confirmation phrase below.
  Either one alone is refused. The legacy ``ALLOW_DEMO_SEED=1`` opt-in is
  deliberately no longer accepted: a bare ``1`` is too easy to copy from an
  old runbook or to leave set in a deployment environment.
* Destructive variants (``--wipe`` / ``--force`` / ``--refresh``) additionally
  require ``--confirm`` whenever ``DEBUG=False`` (``--wipe`` requires it in
  every environment). No destructive flag bypasses the guard.
* The guard is evaluated before any database write, so a refused run creates
  no tenant, no user and no superuser, and deletes nothing.

Credential model
----------------
There are no fixed demo passwords anywhere in the codebase. For every account
a seed creates (or rotates) it either:

* generates a unique random password per account with :mod:`secrets` and
  prints it exactly once, in the command output, after the seeding
  transaction has committed; or
* uses an operator-supplied password from ``SMART_DEMO_SEED_<ROLE>_PASSWORD``
  (shared by that role's accounts). Environment-supplied passwords are never
  echoed back into the output/logs.

A plain idempotent re-run changes no passwords and prints no credentials:
the previously issued passwords keep working but are not recoverable from the
database. ``--rotate-passwords`` is the explicit way to issue fresh ones for
an existing demo tenant; rotation also revokes the accounts' sessions.
"""

import os
import secrets
import string

from django.conf import settings
from django.core.management.base import CommandError

DEMO_SEED_ENV_VAR = "SMART_ALLOW_DEMO_SEED"
# Not a secret — it is documented in README/SECURITY. Its length is the point:
# setting it is a deliberate, greppable act, not a stray "1".
DEMO_SEED_ENV_VALUE = "I_UNDERSTAND_THIS_CREATES_DEMO_ACCOUNTS"

_PASSWORD_ENV_PREFIX = "SMART_DEMO_SEED_"
_PASSWORD_ENV_SUFFIX = "_PASSWORD"
_MIN_ENV_PASSWORD_LENGTH = 16
_GENERATED_PASSWORD_LENGTH = 20

ROLES = ("PLATFORM_ADMIN", "OWNER", "ADMIN", "TEACHER", "STUDENT", "PARENT")


def add_seed_guard_arguments(parser):
    """Add the shared seed flags to a management command parser."""
    parser.add_argument(
        "--allow-demo-seed",
        action="store_true",
        help=(
            "Required with DEBUG=False, together with the "
            f"{DEMO_SEED_ENV_VAR} environment confirmation. Creates "
            "login-capable demo accounts."
        ),
    )
    parser.add_argument(
        "--rotate-passwords",
        action="store_true",
        help=(
            "For an existing demo tenant: issue fresh random passwords for "
            "its accounts (revoking their sessions) and print them once. "
            "Without this, a re-run leaves passwords unchanged and prints "
            "no credentials."
        ),
    )


def enforce_seed_guard(*, allow_flag, destructive=False, confirm=False, wipe=False):
    """Refuse to seed unless the environment/flags prove intent.

    Must be called before any database write. ``destructive`` covers
    --force/--refresh/--wipe; ``wipe`` (delete everything) requires
    ``--confirm`` even in DEBUG.
    """
    if wipe and not confirm:
        raise CommandError("--wipe requires --confirm (it deletes all tenant data).")
    if settings.DEBUG:
        return
    missing = []
    if not allow_flag:
        missing.append("the --allow-demo-seed flag")
    if os.environ.get(DEMO_SEED_ENV_VAR) != DEMO_SEED_ENV_VALUE:
        missing.append(
            f"{DEMO_SEED_ENV_VAR} set to the documented confirmation phrase"
        )
    if destructive and not confirm:
        missing.append("--confirm for the destructive option")
    if missing:
        raise CommandError(
            "Refusing to seed demo accounts with DEBUG=False: missing "
            + ", ".join(missing)
            + ". Demo seeds create login-capable accounts (and, for "
            "reset_and_seed, a platform superuser); only run them against "
            "a disposable demo database, never a production database with "
            "real schools. See SECURITY.md."
        )


def _generate_password():
    alphabet = string.ascii_letters + string.digits + "!@#%^&*-_"
    while True:
        password = "".join(
            secrets.choice(alphabet) for _ in range(_GENERATED_PASSWORD_LENGTH)
        )
        if (
            any(c.islower() for c in password)
            and any(c.isupper() for c in password)
            and any(c.isdigit() for c in password)
            and any(not c.isalnum() for c in password)
        ):
            return password


def password_env_var(role):
    return f"{_PASSWORD_ENV_PREFIX}{role}{_PASSWORD_ENV_SUFFIX}"


class SeedCredentials:
    """Issues passwords for one seed run and remembers what to print.

    Constructing it validates any environment-supplied passwords up front,
    so a weak/duplicate value fails the command before any database write.
    """

    def __init__(self, roles=ROLES):
        self._env_passwords = {}
        seen = {}
        for role in roles:
            value = os.environ.get(password_env_var(role))
            if value is None:
                continue
            if len(value) < _MIN_ENV_PASSWORD_LENGTH or value != value.strip():
                raise CommandError(
                    f"{password_env_var(role)} must be at least "
                    f"{_MIN_ENV_PASSWORD_LENGTH} characters with no leading/"
                    "trailing whitespace. Refusing to seed with a weak "
                    "operator-supplied demo password."
                )
            if value in seen:
                raise CommandError(
                    f"{password_env_var(role)} duplicates "
                    f"{password_env_var(seen[value])}: each role must use a "
                    "distinct password."
                )
            seen[value] = role
            self._env_passwords[role] = value
        self._issued = []  # (role, identifier, password|None, source)
        self._generated = set()

    def password_for(self, role, identifier):
        """Return the password to set for one account and record issuance."""
        if role in self._env_passwords:
            self._issued.append((role, identifier, None, "environment"))
            return self._env_passwords[role]
        password = _generate_password()
        while password in self._generated:  # practically unreachable
            password = _generate_password()
        self._generated.add(password)
        self._issued.append((role, identifier, password, "generated"))
        return password

    @property
    def issued_any(self):
        return bool(self._issued)

    def print_once(self, stdout):
        """Print issued credentials. Call only after the transaction commits."""
        if not self._issued:
            return
        stdout.write(
            "Seed credentials — shown ONCE, store them in a password manager "
            "now. They are not recoverable later; use --rotate-passwords to "
            "issue fresh ones."
        )
        for role, identifier, password, source in self._issued:
            if source == "environment":
                stdout.write(
                    f"SEED_CREDENTIAL role={role} identifier={identifier} "
                    "password_source=environment"
                )
            else:
                stdout.write(
                    f"SEED_CREDENTIAL role={role} identifier={identifier} "
                    f"password={password}"
                )


def identifier_for(user):
    return user.email or user.phone or user.student_code or str(user.pk)


def rotate_passwords(users, credentials):
    """Set fresh passwords for ``users`` and revoke their sessions.

    Caller owns the transaction. Returns the number of accounts rotated.
    """
    from apps.accounts.sessions import revoke_all_refresh_tokens

    count = 0
    for user in users:
        role = "PLATFORM_ADMIN" if user.is_platform_admin else (user.role or "OWNER")
        user.set_password(credentials.password_for(role, identifier_for(user)))
        user.save(update_fields=["password"])
        revoke_all_refresh_tokens(user, reason="seed_password_rotation")
        count += 1
    return count
