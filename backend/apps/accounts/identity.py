"""Login-identity helpers.

A user may sign in with any of: email, phone, or (students) student_code.
Email and phone are both optional at the model level — a STUDENT needs
neither (the auto-generated student_code is their identifier), while
TEACHER/ADMIN/PARENT must have at least one of phone/email (enforced in
the create serializer, not here).

This module must not import the User model at module level: models.py
imports ``normalize_phone`` from here, so the model import inside
``resolve_user_by_identifier`` is deliberately lazy.
"""

import re

# Arabic-Indic (٠١٢٣٤٥٦٧٨٩) and Extended Arabic-Indic (۰۱۲۳۴۵۶۷۸۹) digits.
_DIGIT_TRANSLATION = {}
for _i in range(10):
    _DIGIT_TRANSLATION[0x0660 + _i] = str(_i)
    _DIGIT_TRANSLATION[0x06F0 + _i] = str(_i)

_PHONE_RE = re.compile(r"^\+?\d{7,15}$")


def normalize_phone(value) -> str:
    """Canonical phone form used for storage AND login lookup.

    - Arabic-Indic digits become Western digits.
    - Spaces, dashes and parentheses are stripped.
    - A single leading ``+`` (country code marker) is kept.
    - Anything else non-numeric is dropped.

    Returns "" for empty/None input. Does NOT validate length — call
    ``is_valid_phone`` for that (login lookup must stay permissive so a
    malformed identifier just fails generically).
    """
    if value is None:
        return ""
    text = str(value).translate(_DIGIT_TRANSLATION).strip()
    if not text:
        return ""
    has_plus = text.startswith("+")
    digits = re.sub(r"\D", "", text)
    if not digits:
        return ""
    return f"+{digits}" if has_plus else digits


def is_valid_phone(normalized: str) -> bool:
    """Loose format check: 7-15 digits, optional leading +."""
    return bool(_PHONE_RE.match(normalized or ""))


def resolve_user_by_identifier(identifier):
    """Resolve a login identifier to a User, or None.

    Order: email (case-insensitive), then student_code
    (case-insensitive), then normalized phone. Email/phone/student_code
    are each globally unique when present, so at most one row can match
    per step. Callers must NOT reveal which step matched (or whether
    any did) — login and password-reset errors stay generic.
    """
    if identifier is None:
        return None
    value = str(identifier).strip()
    if not value:
        return None

    from .models import User

    user = User.objects.filter(email__iexact=value).first()
    if user is not None:
        return user
    user = User.objects.filter(student_code__iexact=value).first()
    if user is not None:
        return user
    phone = normalize_phone(value)
    if phone:
        return User.objects.filter(phone=phone).first()
    return None
