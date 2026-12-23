"""
Mandatory two-factor authentication (2FA) for the most privileged
accounts: the platform admin (``is_platform_admin`` with no tenant) and
tenant OWNERs. Every other role is unaffected.

Rollout is controlled by two settings (see config/settings/base.py):

- ``TWO_FACTOR_ENFORCEMENT`` (env var of the same name):
    - ``off``     — no requirement, no warnings, no blocking.
    - ``grace``   — required users are warned (login/me payloads and the
                    frontend banner) but nothing is blocked. This is the
                    default so deploying this code never locks anyone out.
    - ``enforce`` — required users who have not enabled 2FA are blocked
                    from every authenticated endpoint except the
                    allowlist below (2FA setup/enable, me, logout,
                    change-password, and the public auth endpoints).
- ``TWO_FACTOR_ENFORCE_AFTER`` (env var of the same name): optional ISO
  date or datetime. While it is in the future, blocking is deferred
  (grace behaviour) even in ``enforce`` mode; once it passes, blocking
  starts even in ``grace`` mode. So an operator can deploy in ``grace``
  with a deadline, warn owners, and have enforcement switch on by
  itself — or simply flip the mode to ``enforce`` when ready.

Enforcement point: most views in this codebase declare their own
``permission_classes``, so adding a permission to
``DEFAULT_PERMISSION_CLASSES`` alone would NOT cover them. The check
therefore lives in the default JWT authentication class below (every
authenticated view uses it; public views opt out with
``authentication_classes = []``) and is mirrored by
``apps.common.permissions.TwoFactorEnforcedPermission`` in
``DEFAULT_PERMISSION_CLASSES`` as defense in depth for views that rely
on the defaults. Both share the helpers in this module.
"""

from datetime import datetime, time

from django.conf import settings
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication

MODE_OFF = "off"
MODE_GRACE = "grace"
MODE_ENFORCE = "enforce"
_VALID_MODES = {MODE_OFF, MODE_GRACE, MODE_ENFORCE}

BLOCKED_MESSAGE = (
    "المصادقة الثنائية (2FA) إلزامية لحسابك. "
    "فعّلها من إعدادات الأمان قبل متابعة استخدام المنصة."
)

# Paths a blocked (required but not yet enrolled) user may always reach:
# enrolling in 2FA, reading their own profile/status, logging out,
# changing their password, and the public auth endpoints (login, 2FA
# login challenge, refresh, password reset). Exact matches only — a
# prefix match here would silently exempt future endpoints.
ALLOWLISTED_PATHS = frozenset(
    {
        "/api/v1/auth/2fa/setup/",
        "/api/v1/auth/2fa/enable/",
        "/api/v1/auth/2fa/disable/",
        "/api/v1/auth/me/",
        "/api/v1/auth/logout/",
        "/api/v1/auth/change-password/",
        "/api/v1/auth/login/",
        "/api/v1/auth/login/2fa/",
        "/api/v1/auth/refresh/",
        "/api/v1/auth/password-reset/",
        "/api/v1/auth/password-reset/confirm/",
    }
)

# Public (AllowAny) endpoints that still run the default authentication
# class, so an authenticated-but-blocked user can hit them: only safe
# methods are exempt, writes stay blocked. Platform branding GET is
# fetched by the frontend shell for everyone; blocking it would break
# the very pages that direct the user to 2FA setup.
ALLOWLISTED_SAFE_METHOD_PATHS = frozenset({"/api/v1/platform/branding/"})
_SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


def enforcement_mode() -> str:
    """Configured mode, normalized. An unrecognized value falls back to
    ``grace`` (warn, never block) rather than locking privileged users
    out over a typo — the same fail-safe as the deploy default."""
    mode = str(getattr(settings, "TWO_FACTOR_ENFORCEMENT", MODE_GRACE) or "").strip().lower()
    return mode if mode in _VALID_MODES else MODE_GRACE


def enforce_after():
    """Parsed ``TWO_FACTOR_ENFORCE_AFTER`` as an aware datetime, or None.

    Accepts a datetime/date object (tests, override_settings) or an ISO
    string. A date-only string means the start of that day in the
    project timezone; a naive datetime is read in the project timezone.
    An unparseable value is ignored (None) — mode alone then decides.
    """
    raw = getattr(settings, "TWO_FACTOR_ENFORCE_AFTER", None)
    if raw is None or raw == "":
        return None
    if isinstance(raw, datetime):
        parsed = raw
    elif hasattr(raw, "year") and hasattr(raw, "month"):  # datetime.date
        parsed = datetime.combine(raw, time.min)
    else:
        text = str(raw).strip()
        if not text:
            return None
        try:
            parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            try:
                parsed = datetime.combine(
                    datetime.strptime(text, "%Y-%m-%d").date(), time.min
                )
            except ValueError:
                return None
    if timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed, timezone.get_current_timezone())
    return parsed


def blocking_is_active(now=None) -> bool:
    """Whether required-but-unenrolled users are currently blocked."""
    mode = enforcement_mode()
    if mode == MODE_OFF:
        return False
    deadline = enforce_after()
    if deadline is not None:
        # A deadline governs both grace (auto-escalates when it passes)
        # and enforce (deferred until it passes).
        return (now or timezone.now()) >= deadline
    return mode == MODE_ENFORCE


def user_is_mandated(user) -> bool:
    """True for accounts the policy applies to, enrolled or not:
    platform admin outside any tenant, or a tenant OWNER."""
    if user is None or not getattr(user, "is_authenticated", False):
        return False
    if getattr(user, "is_platform_admin", False) and not getattr(user, "tenant_id", None):
        return True
    return getattr(user, "role", None) == "OWNER"


def user_must_enroll(user) -> bool:
    """Mandated and 2FA not yet enabled (regardless of mode)."""
    return user_is_mandated(user) and not getattr(user, "two_factor_enabled", False)


def status_for_user(user) -> dict:
    """Enrollment status for login/me payloads and the frontend banner.

    - ``two_factor_required``: this user must enable 2FA (mandated, not
      enrolled, policy not off). True in both grace and enforce.
    - ``two_factor_enforcement``: effective state for this user —
      ``enforce`` when currently blocked, ``grace`` when required but
      only warned, ``off`` otherwise (not mandated, already enrolled,
      or policy off).
    - ``two_factor_enforce_after``: ISO deadline or None.
    """
    required = user_must_enroll(user) and enforcement_mode() != MODE_OFF
    if not required:
        effective = MODE_OFF
    elif blocking_is_active():
        effective = MODE_ENFORCE
    else:
        effective = MODE_GRACE
    deadline = enforce_after()
    return {
        "two_factor_required": required,
        "two_factor_enforcement": effective,
        "two_factor_enforce_after": deadline.isoformat() if deadline else None,
    }


def request_is_allowlisted(request) -> bool:
    if getattr(request, "method", None) == "OPTIONS":
        return True
    path = getattr(request, "path", "") or ""
    if not path.endswith("/"):
        path = f"{path}/"
    if path in ALLOWLISTED_PATHS:
        return True
    return (
        path in ALLOWLISTED_SAFE_METHOD_PATHS
        and getattr(request, "method", None) in _SAFE_METHODS
    )


def should_block(user, request) -> bool:
    return (
        user_must_enroll(user)
        and blocking_is_active()
        and not request_is_allowlisted(request)
    )


class TwoFactorEnforcingJWTAuthentication(JWTAuthentication):
    """Default authentication class: standard JWT auth, plus the 2FA
    enrollment block. Raising PermissionDenied here (rather than only
    in a permission class) is what makes the block apply to views that
    declare their own ``permission_classes``. Public views set
    ``authentication_classes = []`` and never reach this code; login and
    refresh use SimpleJWT's own no-auth views, and are allowlisted too.
    """

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        from apps.common.access_revocation import access_token_revoked
        from rest_framework.exceptions import AuthenticationFailed
        if access_token_revoked(result[0], result[1]):
            raise AuthenticationFailed('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى.')
        user, _token = result
        if should_block(user, request):
            # Dict detail survives apps.common.exceptions unwrapping as
            # {"error": {"status": 403, "detail": {...}}} so the
            # frontend can detect this specific 403 by its code.
            raise PermissionDenied(
                detail={
                    "code": "two_factor_required",
                    "detail": BLOCKED_MESSAGE,
                    **status_for_user(user),
                },
                code="two_factor_required",
            )
        return result
