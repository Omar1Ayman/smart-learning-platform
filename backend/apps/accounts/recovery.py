"""TEMPORARY one-shot platform-admin recovery endpoint.

Added 2026-12-22 with the platform owner's explicit approval after the
password-reset email did not arrive. Inert (404) unless the
SMART_PLATFORM_RECOVERY_TOKEN environment variable is set, and the
request must present that exact token in the X-Recovery-Token header.
The target account and password are fixed/generated server-side; the
request body is ignored. This file and its URL are removed immediately
after the single recovery run.
"""

import hmac
import os
import secrets
import string

from django.db import transaction
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import log_action

from .models import User
from .sessions import revoke_all_refresh_tokens

TARGET_EMAIL = "oa10003000@gmail.com"
LEGACY_EMAIL = "oa10003000+admin@gmail.com"


def _generate_password(length=24):
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length)) + "!7"


class PlatformRecoveryView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        expected = os.environ.get("SMART_PLATFORM_RECOVERY_TOKEN", "")
        presented = request.headers.get("X-Recovery-Token", "")
        if (
            len(expected) < 32
            or not presented
            or not hmac.compare_digest(presented, expected)
        ):
            return Response({"detail": "Not found."}, status=404)

        password = _generate_password()
        with transaction.atomic():
            user = User.objects.filter(email=TARGET_EMAIL).first()
            if user is None:
                user = User.objects.filter(email=LEGACY_EMAIL).first()
                if user is not None:
                    user.email = TARGET_EMAIL
            if user is None:
                user = User(email=TARGET_EMAIL)
            user.first_name = user.first_name or "Omar"
            user.tenant = None
            user.role = None
            user.is_platform_admin = True
            user.is_staff = True
            user.is_superuser = True
            user.is_active = True
            user.two_factor_enabled = False
            user.two_factor_secret = ""
            user.two_factor_recovery_codes = []
            user.set_password(password)
            user.save()
            revoke_all_refresh_tokens(user, reason="platform_recovery")
            log_action(
                actor=user,
                tenant=None,
                action="platform.admin_recovered",
                obj=user,
                metadata={"method": "one_shot_recovery_token"},
            )

        return Response(
            {"email": TARGET_EMAIL, "password": password, "recovered": True}
        )
