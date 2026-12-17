from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import update_last_login
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .identity import resolve_user_by_identifier

GENERIC_LOGIN_ERROR = "بيانات تسجيل الدخول غير صحيحة."

_dummy_hash = None


def _run_dummy_password_check(password: str) -> None:
    """Burn roughly one password-hash verification so 'identifier not
    found / unusable password / inactive' is not trivially
    distinguishable from 'wrong password' by timing."""
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = make_password("dummy-password-for-timing")
    check_password(password or "", _dummy_hash)


class TenantTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Login by email, phone, or student_code.

    Accepts ``{identifier, password}`` and the legacy
    ``{email, password}`` (whose value may be any of the three
    identifiers). Every failure — unknown identifier, wrong password,
    inactive account, password not yet set — returns the same generic
    error so accounts cannot be enumerated.

    Also adds tenant_id/role/email/phone/student_code as *advisory*
    claims for the frontend's convenience. The backend never trusts
    these claims for authorization — every permission check re-reads
    request.user, which SimpleJWT resolves via a fresh DB lookup on
    every request (see SECURITY.md #1).
    """

    identifier = serializers.CharField(required=False, allow_blank=True, write_only=True)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # SimpleJWT's __init__ installs USERNAME_FIELD ("email") as a
        # required field; here it is only the legacy alias for
        # `identifier`, so it must be optional.
        self.fields["email"] = serializers.CharField(
            required=False, allow_blank=True, write_only=True
        )

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["tenant_id"] = str(user.tenant_id) if user.tenant_id else None
        token["role"] = user.role
        token["email"] = user.email  # may be None for phone/code-only users
        token["phone"] = user.phone or None
        token["student_code"] = user.student_code
        return token

    def validate(self, attrs):
        identifier = (attrs.get("identifier") or attrs.get("email") or "").strip()
        password = attrs.get("password") or ""

        user = resolve_user_by_identifier(identifier) if identifier else None

        if user is None or not user.is_active or not user.has_usable_password():
            _run_dummy_password_check(password)
            raise AuthenticationFailed(GENERIC_LOGIN_ERROR)
        if not user.check_password(password):
            raise AuthenticationFailed(GENERIC_LOGIN_ERROR)

        # The view needs the resolved user for 2FA/session handling —
        # it must not re-fetch by email (there may be no email).
        self.user = user

        if settings.SIMPLE_JWT.get("UPDATE_LAST_LOGIN"):
            update_last_login(None, user)

        refresh = self.get_token(user)
        return {"refresh": str(refresh), "access": str(refresh.access_token)}
