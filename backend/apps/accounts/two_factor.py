"""TOTP-based 2FA services.

Design decisions:
- The TOTP secret is encrypted at rest (Fernet, key derived from
  SECRET_KEY — same helper as the SMTP password) and stored with an
  ``enc:v1:`` prefix. Rows written before encryption existed hold the
  raw base32 secret; those are still accepted on verify and are
  re-encrypted by migration 0008, so no user is locked out.
- Recovery codes are SHA-256 hashed; plaintext is shown once at setup
  and never persisted. Single-use: consumed on verify. 64 bits of
  entropy each, so a leaked hash list is not brute-forceable.
- `twofa_token` (the pre-auth token for the second login step) is a
  Django TimestampSigner payload with a random nonce, NOT a JWT.
  5-min window, and single-use: a successful login consumes it, so a
  captured token cannot be replayed for a second session.
- TOTP verification allows ±1 window (30s) for clock drift — matches
  what Google Authenticator / Authy do. On the *login* path the code
  is additionally single-use (replay cache), so a code shoulder-surfed
  or phished within its validity window cannot be reused. Enable /
  disable do not consume: the caller is already authenticated there,
  and consuming would break the natural enable-then-login flow.
"""

import hashlib
import secrets

import pyotp
from django.core.cache import cache
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner

RECOVERY_CODE_COUNT = 8
TWOFA_TOKEN_MAX_AGE = 300  # 5 minutes
_ENCRYPTED_PREFIX = "enc:v1:"
# A TOTP code stays valid for at most ~90s (±1 window); remembering a
# consumed code a little longer than that closes the replay window.
_TOTP_REPLAY_TTL = 180


def generate_secret():
    return pyotp.random_base32()


def encrypt_totp_secret(secret: str) -> str:
    """Encrypt a raw base32 secret for storage. Empty stays empty."""
    if not secret:
        return ""
    from apps.common.emailing import encrypt_secret

    return _ENCRYPTED_PREFIX + encrypt_secret(secret)


def decrypt_totp_secret(stored: str) -> str:
    """Return the raw base32 secret for a stored value.

    Legacy plaintext rows (no prefix) are returned as-is so existing
    users keep working until migration 0008 re-encrypts them. A value
    that claims to be encrypted but does not decrypt returns "" —
    verification then fails closed instead of guessing.
    """
    if not stored:
        return ""
    if not stored.startswith(_ENCRYPTED_PREFIX):
        return stored
    from apps.common.emailing import decrypt_secret

    return decrypt_secret(stored[len(_ENCRYPTED_PREFIX) :])


def generate_provisioning_uri(secret: str, email: str, issuer: str = "Smart Learning") -> str:
    return pyotp.totp.TOTP(secret).provisioning_uri(name=email, issuer_name=issuer)


def verify_totp_code(
    stored_secret: str,
    code: str,
    valid_window: int = 1,
    *,
    user_id=None,
    consume: bool = False,
) -> bool:
    """Verify a TOTP code against a stored (possibly encrypted) secret.

    With ``consume=True`` (login path) a code that verifies is recorded
    in the replay cache; presenting the same code again for the same
    user within its validity window is rejected.
    """
    secret = decrypt_totp_secret(stored_secret)
    if not secret or not code:
        return False
    code = code.strip()
    try:
        valid = pyotp.totp.TOTP(secret).verify(code, valid_window=valid_window)
    except Exception:
        return False
    if not valid:
        return False
    if consume and user_id is not None:
        digest = hashlib.sha256(f"{user_id}:{code}".encode()).hexdigest()
        # cache.add is atomic: False means this code was already spent.
        if not cache.add(f"totp-used:{digest}", 1, timeout=_TOTP_REPLAY_TTL):
            return False
    return True


def generate_recovery_codes() -> list[str]:
    """8 codes, 64 bits each. Format: 'A1B2-C3D4-E5F6-G7H8'."""
    codes = []
    for _ in range(RECOVERY_CODE_COUNT):
        raw = secrets.token_hex(8).upper()
        codes.append("-".join(raw[i : i + 4] for i in range(0, len(raw), 4)))
    return codes


def _hash_recovery_code(code: str) -> str:
    return hashlib.sha256(code.strip().upper().encode()).hexdigest()


def hash_recovery_codes(codes: list[str]) -> list[str]:
    return [_hash_recovery_code(c) for c in codes]


def verify_recovery_code(user, code: str) -> bool:
    """Verify and consume a recovery code. Returns True on match."""
    if not code:
        return False
    code_hash = _hash_recovery_code(code)
    hashes = list(user.two_factor_recovery_codes or [])
    if code_hash not in hashes:
        return False
    hashes.remove(code_hash)
    user.two_factor_recovery_codes = hashes
    user.save(update_fields=["two_factor_recovery_codes"])
    return True


def generate_twofa_token(user) -> str:
    signer = TimestampSigner()
    return signer.sign(f"2fa:{user.id}:{secrets.token_urlsafe(16)}")


def verify_twofa_token(token: str) -> str | None:
    """Returns user_id (str) if the token is valid and not yet spent."""
    if not token:
        return None
    signer = TimestampSigner()
    try:
        payload = signer.unsign(token, max_age=TWOFA_TOKEN_MAX_AGE)
    except (BadSignature, SignatureExpired):
        return None
    parts = payload.split(":")
    if len(parts) != 3 or parts[0] != "2fa" or not parts[2]:
        return None
    if cache.get(_twofa_token_cache_key(token)) is not None:
        return None  # already consumed by a successful login
    return parts[1]


def consume_twofa_token(token: str) -> bool:
    """Atomically mark a twofa_token spent. False if already spent."""
    return cache.add(
        _twofa_token_cache_key(token), 1, timeout=TWOFA_TOKEN_MAX_AGE
    )


def _twofa_token_cache_key(token: str) -> str:
    digest = hashlib.sha256(token.encode()).hexdigest()
    return f"twofa-token-used:{digest}"
