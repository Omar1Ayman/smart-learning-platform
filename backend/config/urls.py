import os

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from apps.common.views import HealthCheckView
from apps.tenants.urls import tenant_urlpatterns


urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
]

# Django admin has no throttling/2FA here and the platform has its own
# /platform UI, so don't expose it in production. Enable explicitly
# with DJANGO_ADMIN_ENABLED=1 if ever needed.
if settings.DEBUG or os.environ.get("DJANGO_ADMIN_ENABLED") == "1":
    urlpatterns += [path("admin/", admin.site.urls)]

urlpatterns += [
    path("api/v1/auth/", include("apps.tenants.urls")),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.accounts.user_urls")),
    path("api/v1/", include("apps.accounts.urls_parent")),
    path("api/v1/", include("apps.academics.urls")),
    path("api/v1/", include("apps.people.urls")),
    path("api/v1/", include("apps.content.urls")),
    path("api/v1/", include("apps.questions.urls")),
    path("api/v1/", include("apps.assessments.urls")),
    path("api/v1/", include("apps.exam_engine.urls")),
    path("api/v1/", include("apps.dashboard.urls")),
    path("api/v1/", include("apps.platform_admin.urls")),
    path("api/v1/", include("apps.audit.urls")),
    path("api/v1/", include("apps.tenant_ops.urls")),
    path("api/v1/", include("apps.notifications.urls")),
    path("api/v1/", include("apps.timetable.urls")),
    path("api/v1/", include("apps.messaging.urls")),
    path("api/v1/", include("apps.fees.urls")),
    path("api/v1/", include("apps.attendance.urls")),
    path("api/v1/", include("apps.billing.urls")),
    path("api/v1/", include(tenant_urlpatterns)),
    path("api/v1/", include("apps.common.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

# TEMPORARY maintenance endpoint (identity deploy): token-guarded migrate.
# Removed immediately after the production migration runs.
import hmac as _hmac
import io as _io

from django.core.management import call_command as _call_command
from django.http import Http404 as _Http404, JsonResponse as _JsonResponse
from django.views.decorators.csrf import csrf_exempt as _csrf_exempt
from django.views.decorators.http import require_POST as _require_POST


@_csrf_exempt
@_require_POST
def _temp_migrate_view(request):
    expected = os.environ.get("MAINTENANCE_MIGRATE_TOKEN", "")
    provided = request.headers.get("X-Maintenance-Token", "")
    if not expected or not _hmac.compare_digest(provided, expected):
        raise _Http404
    out = _io.StringIO()
    _call_command("migrate", interactive=False, stdout=out, verbosity=1)
    return _JsonResponse({"ok": True, "output": out.getvalue()[-4000:]})


urlpatterns = [
    path("api/v1/maintenance/migrate/", _temp_migrate_view, name="temp-migrate"),
] + urlpatterns
