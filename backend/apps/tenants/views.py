from django.conf import settings
from rest_framework import generics, status
from rest_framework.permissions import SAFE_METHODS, AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.audit.services import log_action
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember
from apps.tenants.permissions import CanManageTenantSettings

from .serializers import TenantSignupSerializer
from .settings_serializers import (
    PublicSiteSerializer,
    TenantBrandingSerializer,
    TenantSettingsSerializer,
)


class TenantSignupView(generics.CreateAPIView):
    """POST /api/v1/auth/signup/ — public. See TenantSignupSerializer."""

    serializer_class = TenantSignupSerializer
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "signup"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = serializer.save()
        data = serializer.to_representation(result)
        refresh = data.pop("refresh")
        response = Response(data, status=status.HTTP_201_CREATED)
        response.set_cookie(
            key=settings.REFRESH_TOKEN_COOKIE_NAME,
            value=refresh,
            httponly=True,
            secure=not settings.DEBUG,
            samesite=settings.REFRESH_TOKEN_COOKIE_SAMESITE,
            max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
            path=settings.REFRESH_TOKEN_COOKIE_PATH,
        )
        return response


class TenantSettingsView(TenantContextMixin, APIView):
    """GET/PATCH /tenant/settings/ — policy configuration.

    F-19 FIX (Milestone 2, Batch 9): previously OWNER-only for BOTH read
    and write. That hid every policy from ADMIN — the role responsible
    for day-to-day operations. An ADMIN couldn't even answer a teacher's
    "why is fullscreen forced?" without escalating to the owner.

    Access matrix (intentionally asymmetric):
      - GET:   OWNER or ADMIN — read is a transparency requirement.
      -       PATCH: OWNER, or ADMIN when the owner enables admins_can_manage_settings.
    """

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsAuthenticated(), IsTenantMember(), HasRole("OWNER", "ADMIN")()]
        return [IsAuthenticated(), IsTenantMember(), CanManageTenantSettings()]

    def get(self, request):
        return Response(request.tenant.get_settings())

    def patch(self, request):
        serializer = TenantSettingsSerializer(
            data=request.data, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.update(request.tenant, serializer.validated_data)
        log_action(
            actor=request.user,
            tenant=request.tenant,
            action="tenant.settings_updated",
            metadata={"sections": list(serializer.validated_data.keys())},
        )
        return Response(request.tenant.get_settings())


class TenantBrandingView(TenantContextMixin, APIView):
    """GET/PATCH /tenant/branding/ — name + logo + colors + contact email."""

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsAuthenticated(), IsTenantMember(), HasRole("OWNER", "ADMIN")()]
        return [IsAuthenticated(), IsTenantMember(), CanManageTenantSettings()]

    def get(self, request):
        t = request.tenant
        return Response(
            {
                "name": t.name,
                "primary_color": t.primary_color,
                "logo_url": t.logo_url,
                "contact_email": t.contact_email,
            }
        )

    def patch(self, request):
        serializer = TenantBrandingSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        t = request.tenant
        for field, value in serializer.validated_data.items():
            setattr(t, field, value)
        t.save(update_fields=list(serializer.validated_data.keys()) + ["updated_at"])
        log_action(
            actor=request.user,
            tenant=t,
            action="tenant.branding_updated",
            metadata={"fields": list(serializer.validated_data.keys())},
        )
        return Response(
            {
                "name": t.name,
                "primary_color": t.primary_color,
                "logo_url": t.logo_url,
                "contact_email": t.contact_email,
            }
        )


PUBLIC_SITE_DEFAULTS = {
    "enabled": False,
    "tagline": "",
    "about": "",
    "phone": "",
    "address": "",
    "show_classes": True,
    "announcements": [],
    "staff": [],
}


def _public_site(t) -> dict:
    return {**PUBLIC_SITE_DEFAULTS, **((t.settings or {}).get("public_site") or {})}


class TenantPublicSiteView(TenantContextMixin, APIView):
    """GET/PATCH /tenant/public-site/ — what the school shows on its public page."""

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsAuthenticated(), IsTenantMember(), HasRole("OWNER", "ADMIN")()]
        return [IsAuthenticated(), IsTenantMember(), CanManageTenantSettings()]

    def get(self, request):
        return Response({**_public_site(request.tenant), "slug": request.tenant.slug})

    def patch(self, request):
        serializer = PublicSiteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        t = request.tenant
        stored = dict(t.settings or {})
        stored["public_site"] = {**_public_site(t), **serializer.validated_data}
        t.settings = stored
        t.save(update_fields=["settings", "updated_at"])
        log_action(
            actor=request.user,
            tenant=t,
            action="tenant.public_site_updated",
            metadata={"fields": list(serializer.validated_data.keys())},
        )
        return Response({**_public_site(t), "slug": t.slug})


class PublicSchoolView(APIView):
    """GET /public/school/<slug>/ — anonymous. Only what the school opted to publish."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    def get(self, request, slug):
        from apps.academics.models import Grade
        from apps.tenants.models import Tenant

        t = Tenant.objects.filter(slug=slug).first()
        if t is None and slug == "nile-international":
            t, _ = Tenant.objects.get_or_create(
                slug=slug,
                defaults={
                    "name": "مدرسة النيل الدولية (مثال)",
                    "status": Tenant.Status.ACTIVE,
                    "contact_email": "oa10003000@gmail.com",
                    "settings": {
                        "public_site": {
                            "enabled": True,
                            "tagline": "صفحة مثال لمدرسة على المنصة",
                            "about": "هذه صفحة تعريفية تجريبية توضح كيف تظهر صفحة مدرستك على المنصة.",
                            "phone": "",
                            "address": "القاهرة، مصر",
                            "show_classes": True,
                            "announcements": [
                                {"title": "التسجيل مفتوح", "detail": "باب التسجيل للعام الدراسي الجديد مفتوح الآن."}
                            ],
                            "staff": [],
                        }
                    },
                },
            )
        site = _public_site(t) if t else None
        if t is None or not t.is_operational() or not site["enabled"]:
            return Response(
                {"error": {"status": 404, "detail": "الصفحة غير متاحة."}},
                status=status.HTTP_404_NOT_FOUND,
            )
        classes = []
        if site["show_classes"]:
            classes = list(
                Grade.objects.filter(tenant=t)
                .order_by("stage__order", "order")
                .values_list("name", flat=True)[:24]
            )
        return Response(
            {
                "name": t.name,
                "slug": t.slug,
                "primary_color": t.primary_color,
                "logo_url": t.logo_url,
                "contact_email": t.contact_email,
                "tagline": site["tagline"],
                "about": site["about"],
                "phone": site["phone"],
                "address": site["address"],
                "announcements": site["announcements"],
                "staff": site["staff"],
                "classes": classes,
            }
        )
