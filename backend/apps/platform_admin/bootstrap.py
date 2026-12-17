"""TEMPORARY one-time platform-admin bootstrap. Removed right after use.

Guarded by the BOOTSTRAP_ADMIN_TOKEN env var (constant-time compare);
404s when the env var is unset. Creates the platform admin only if no
platform admin exists yet.
"""

import hmac
import os

from django.http import Http404, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from apps.accounts.models import User


@csrf_exempt
@require_POST
def bootstrap_platform_admin(request):
    token = os.environ.get("BOOTSTRAP_ADMIN_TOKEN", "")
    provided = request.headers.get("X-Bootstrap-Token", "")
    if not token or not hmac.compare_digest(token, provided):
        raise Http404
    if User.objects.filter(is_platform_admin=True).exists():
        return JsonResponse({"detail": "platform admin already exists"}, status=409)
    import json

    data = json.loads(request.body or b"{}")
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not email or len(password) < 12:
        return JsonResponse({"detail": "email/password required"}, status=400)
    if User.objects.filter(email=email).exists():
        return JsonResponse({"detail": "email already in use"}, status=409)
    user = User(
        email=email,
        first_name="Omar",
        last_name="Platform Admin",
        tenant=None,
        role=None,
        is_platform_admin=True,
        is_active=True,
    )
    user.set_password(password)
    user.save()
    return JsonResponse({"created": email}, status=201)
