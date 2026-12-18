"""Per-identifier throttles for credential endpoints.

The scoped IP throttles (login 30/min per IP, password_reset 3/hour) stop a
single source, but a distributed attacker rotating IPs could still
brute-force one account — especially now that a phone number or
student_code is a login identifier. These throttles bucket by the
*submitted identifier* (hashed, never stored raw in the cache key),
regardless of source IP, on top of the IP limits.

Trade-off: an attacker can deliberately exhaust a victim's identifier
bucket (temporary lockout). Rates are set generously enough for
legitimate mistyping (login 10/hour per identifier) while making
password guessing against one account impractical; the window slides,
so access recovers on its own and a school admin can issue a reset
link in the meantime.
"""

import hashlib

from rest_framework.throttling import SimpleRateThrottle

from .identity import normalize_phone


def _identifier_bucket(request) -> str | None:
    data = getattr(request, "data", None) or {}
    try:
        raw = data.get("identifier") or data.get("email") or ""
    except AttributeError:
        return None
    value = str(raw).strip().lower()
    if not value:
        return None
    # Canonicalize phone-shaped identifiers so formatting variants
    # (spaces, dashes, Arabic-Indic digits) share one bucket.
    phone = normalize_phone(value)
    if phone and "@" not in value and not value.upper().startswith("STU-"):
        value = phone
    return hashlib.sha256(value.encode()).hexdigest()


class IdentifierRateThrottle(SimpleRateThrottle):
    """Rate throttle keyed by hashed identifier instead of IP/user.

    Deliberately NOT ScopedRateThrottle: that class overwrites
    ``self.scope`` from ``view.throttle_scope`` (the per-IP scope),
    which would silently turn this into a second copy of the IP limit.
    Here the scope/rate come from the subclass + DEFAULT_THROTTLE_RATES.
    """

    def get_cache_key(self, request, view):
        bucket = _identifier_bucket(request)
        if bucket is None:
            return None  # no identifier: the IP throttle still applies
        return f"throttle_{self.scope}_{bucket}"


class LoginIdentifierThrottle(IdentifierRateThrottle):
    """Failure-only login throttle.

    DRF's default counts every request, so legitimate sequential
    sign-ins (shared family/school device, demo audits) locked the
    account for up to an hour even with correct passwords, while the
    UI promised "wait a minute". Here allow_request only *peeks* at
    recorded failures; the login view records a failure explicitly.
    Successful logins never consume the bucket.
    """

    scope = "login_identifier"

    def allow_request(self, request, view):
        if self.rate is None:
            return True
        self.key = self.get_cache_key(request, view)
        if self.key is None:
            return True
        self.history = self.cache.get(self.key, [])
        self.now = self.timer()
        while self.history and self.history[-1] <= self.now - self.duration:
            self.history.pop()
        return len(self.history) < self.num_requests

    @classmethod
    def record_failure(cls, request):
        throttle = cls()
        key = throttle.get_cache_key(request, None)
        if key is None or throttle.rate is None:
            return
        now = throttle.timer()
        history = [
            ts
            for ts in throttle.cache.get(key, [])
            if ts > now - throttle.duration
        ]
        history.insert(0, now)
        throttle.cache.set(key, history, throttle.duration)


class PasswordResetIdentifierThrottle(IdentifierRateThrottle):
    scope = "password_reset_identifier"
