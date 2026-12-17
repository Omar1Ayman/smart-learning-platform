"""TEMPORARY token-guarded migration endpoint. Remove after use."""
import hashlib
import hmac
import io

from django.core.management import call_command
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

_TOKEN_HASH = "cf33dd2c408bd02994569c22a9e9a513cd90e5969410fd8f26fe2ce75f1309a6"


@csrf_exempt
@require_POST
def migrate_temp(request):
    token = request.headers.get("X-Migrate-Token", "")
    digest = hashlib.sha256(token.encode()).hexdigest()
    if not hmac.compare_digest(digest, _TOKEN_HASH):
        return JsonResponse({"detail": "forbidden"}, status=403)
    out = io.StringIO()
    call_command("migrate", interactive=False, stdout=out)
    return JsonResponse({"ok": True, "output": out.getvalue()})
