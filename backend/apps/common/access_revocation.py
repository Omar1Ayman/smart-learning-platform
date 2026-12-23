"""Access-token revocation (pentest M3).

JWT access tokens are stateless; without this, a stolen access token
survived logout/password-reset for its full 30-minute life. Two
cache-backed mechanisms (DB cache, shared across workers):
- per-jti denylist for logout of one session;
- per-user epoch: tokens issued before the epoch are dead (password
  change/reset, account deactivation).
"""

import time

from django.core.cache import cache

_ACCESS_TTL = 31 * 60  # just past the 30-minute access lifetime


def revoke_access_jti(jti) -> None:
    if jti:
        cache.set(f"access-revoked:{jti}", 1, timeout=_ACCESS_TTL)


def revoke_all_access_tokens(user) -> None:
    cache.set(f"access-epoch:{user.id}", int(time.time()), timeout=_ACCESS_TTL)


def access_token_revoked(user, token) -> bool:
    try:
        jti = token.get("jti")
        iat = token.get("iat")
    except AttributeError:
        return False
    if jti and cache.get(f"access-revoked:{jti}"):
        return True
    epoch = cache.get(f"access-epoch:{user.id}")
    return bool(epoch and iat is not None and int(iat) < int(epoch))
