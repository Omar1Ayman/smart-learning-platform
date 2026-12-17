"""TEMPORARY maintenance endpoint — remove after demo seed + cleanup run."""
import hmac
import io
import os

from django.core.management import call_command
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST


@csrf_exempt
@require_POST
def maintenance(request):
    token = os.environ.get("MAINTENANCE_TOKEN", "")
    given = request.headers.get("X-Maintenance-Token", "")
    if not token or not hmac.compare_digest(token, given):
        return JsonResponse({"detail": "not found"}, status=404)
    action = request.POST.get("action", "")
    out = io.StringIO()
    try:
        if action == "seed_demo":
            call_command("seed_demo_school", confirm=True, stdout=out)
        elif action == "cleanup_dry":
            call_command("cleanup_test_tenants", include_demo_requests=True, stdout=out)
        elif action == "cleanup":
            call_command("cleanup_test_tenants", confirm=True, include_demo_requests=True, stdout=out)
        elif action == "fix_nile":
            from apps.tenants.models import Tenant

            n = Tenant.objects.filter(slug="nile-international").update(
                contact_email="info@nile-international.example"
            )
            out.write(f"updated={n}")
        else:
            return JsonResponse({"detail": "unknown action"}, status=400)
    except Exception as exc:  # noqa: BLE001
        return JsonResponse({"error": str(exc), "output": out.getvalue()[-4000:]}, status=500)
    return JsonResponse({"ok": True, "output": out.getvalue()[-8000:]})
