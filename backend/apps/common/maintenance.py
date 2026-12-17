"""TEMPORARY one-off maintenance endpoint (security cleanup, 2026-12-17).

Token-hash protected, POST only. Used to audit/remove seeded demo
accounts and test tenants in production, then removed in the next
commit. Never keep this in the codebase.
"""

import hashlib
import hmac

from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

_TOKEN_SHA256 = "04aa8613b85c387012f861b0e388d81ce3477a5a4029119f5220ce45de7a28e7"
_DEMO_Q = (
    Q(email__iendswith="@nile.school")
    | Q(email__iendswith="@future.edu")
    | Q(email__iexact="admin@platform.test")
)
_PROTECTED_EMAIL = "oa10003000@gmail.com"


def _user_row(u):
    return {
        "email": u.email,
        "role": u.role,
        "tenant": u.tenant.slug if u.tenant_id else None,
        "is_active": u.is_active,
        "is_staff": u.is_staff,
        "is_superuser": u.is_superuser,
        "is_platform_admin": u.is_platform_admin,
        "has_usable_password": u.has_usable_password(),
    }


class MaintenanceView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_classes: list = []

    def post(self, request):
        token = request.headers.get("X-Maint-Token", "")
        digest = hashlib.sha256(token.encode()).hexdigest()
        if not hmac.compare_digest(digest, _TOKEN_SHA256):
            return Response({"detail": "not found"}, status=404)

        User = get_user_model()
        from apps.tenants.models import Tenant

        action = request.data.get("action")
        if action == "audit":
            demo = [_user_row(u) for u in User.objects.filter(_DEMO_Q).select_related("tenant")]
            privileged = [
                _user_row(u)
                for u in User.objects.filter(
                    Q(is_superuser=True) | Q(is_staff=True) | Q(is_platform_admin=True)
                ).select_related("tenant")
            ]
            tenants = list(
                Tenant.objects.annotate(user_count=Count("users"))
                .values("slug", "name", "user_count")
                .order_by("slug")
            )
            return Response(
                {
                    "demo_users": demo,
                    "privileged_users": privileged,
                    "tenants": tenants,
                    "total_users": User.objects.count(),
                }
            )
        if action == "clean_demo":
            qs = User.objects.filter(_DEMO_Q).exclude(email__iexact=_PROTECTED_EMAIL)
            rows = [_user_row(u) for u in qs.select_related("tenant")]
            deleted, _ = qs.delete()
            return Response({"deleted_users": rows, "deleted_rows": deleted})
        if action == "disable_privileged":
            # Disable (not delete) privileged accounts other than Omar's:
            # deactivate + unusable password + strip privilege flags.
            qs = User.objects.filter(
                Q(is_superuser=True) | Q(is_staff=True) | Q(is_platform_admin=True)
            ).exclude(email__iexact=_PROTECTED_EMAIL)
            rows = []
            for u in qs.select_related("tenant"):
                rows.append(_user_row(u))
                u.is_active = False
                u.is_staff = False
                u.is_superuser = False
                u.is_platform_admin = False
                u.set_unusable_password()
                u.save()
            return Response({"disabled": rows})
        if action == "delete_tenants":
            slugs = request.data.get("slugs") or []
            slugs = [s for s in slugs if s not in ("nile-international",)]
            qs = Tenant.objects.filter(slug__in=slugs)
            rows = list(qs.values("slug", "name"))
            deleted, _ = qs.delete()
            return Response({"deleted_tenants": rows, "deleted_rows": deleted})
        if action == "cache_test":
            from django.core.cache import cache
            from django.db import connection

            tables = connection.introspection.table_names()
            cache.set("maint-probe", "ok", 60)
            return Response(
                {
                    "cache_table_exists": "django_cache" in tables,
                    "cache_roundtrip": cache.get("maint-probe"),
                    "xff": request.META.get("HTTP_X_FORWARDED_FOR"),
                    "remote_addr": request.META.get("REMOTE_ADDR"),
                }
            )
        if action == "throttle_debug":
            from django.conf import settings
            from django.db import connection

            with connection.cursor() as cur:
                cur.execute("SELECT cache_key FROM django_cache LIMIT 50")
                keys = [r[0] for r in cur.fetchall()]
            return Response(
                {
                    "rates": settings.REST_FRAMEWORK.get("DEFAULT_THROTTLE_RATES"),
                    "num_proxies": settings.REST_FRAMEWORK.get("NUM_PROXIES"),
                    "cache_keys": keys,
                }
            )
        return Response({"detail": "unknown action"}, status=400)
