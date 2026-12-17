"""TEMPORARY one-time platform-admin bootstrap/reset. Removed after use."""

import hmac
import json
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
    data = json.loads(request.body or b"{}")
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not email or len(password) < 12:
        return JsonResponse({"detail": "email/password required"}, status=400)
    user = User.objects.filter(email=email).first()
    if user is None:
        user = User(email=email, first_name="Omar", last_name="Platform Admin",
                    tenant=None, role=None, is_platform_admin=True, is_active=True)
    elif not user.is_platform_admin:
        return JsonResponse({"detail": "email belongs to non-platform user"}, status=409)
    user.set_password(password)
    user.is_active = True
    user.save()
    return JsonResponse({"ok": email}, status=200)
