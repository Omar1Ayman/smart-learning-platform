from rest_framework import status
from rest_framework.permissions import SAFE_METHODS, AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.audit.services import log_action
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember
from apps.tenants.permissions import CanManageTenantSettings

from .settings_serializers import (
    PublicSiteSerializer,
    TenantBrandingSerializer,
    TenantSettingsSerializer,
)


class TenantSignupView(APIView):
    """POST /api/v1/auth/signup/ — CLOSED.

    There is no public self-signup and no free plan. The only public
    entry point is POST /api/v1/demo-requests/ (request a demo); the
    platform owner reviews it and creates the school + subscription
    from platform admin. This endpoint stays mounted so old links and
    clients get a clear 403 instead of creating anything.
    """

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "signup"

    def post(self, request):
        return Response(
            {
                "error": {
                    "status": 403,
                    "detail": (
                        "التسجيل الذاتي غير متاح. اطلب عرضًا توضيحيًا من صفحة "
                        "طلب العرض، وسيتواصل معك فريق المنصة لإنشاء حساب مؤسستك "
                        "بعد مراجعة الطلب واعتماد الاشتراك."
                    ),
                }
            },
            status=status.HTTP_403_FORBIDDEN,
        )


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
        # The permissions section itself is OWNER-only: an admin granted
        # settings management must not grant themselves export/billing/
        # teacher-management or weaken role policies.
        _data = request.data or {}
        _exam = _data.get("exam_policy") if hasattr(_data, "get") else None
        _protected = {"permissions", "question_policy"} & set(_data.keys() if hasattr(_data, "keys") else [])
        if (_protected or (isinstance(_exam, dict) and "teachers_can_self_publish" in _exam)) and request.user.role != "OWNER":
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("تعديل صلاحيات الأدوار متاح لمالك المؤسسة فقط.")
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

    def _payload(self, t):
        from apps.billing.services import has_feature
        return {
            "name": t.name,
            "primary_color": t.primary_color,
            "accent_color": t.accent_color,
            "logo_url": t.logo_url,
            "contact_email": t.contact_email,
            "custom_branding": has_feature(t, "custom_branding"),
        }

    def get(self, request):
        return Response(self._payload(request.tenant))

    def patch(self, request):
        serializer = TenantBrandingSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        t = request.tenant
        from apps.billing.services import has_feature
        branding_fields = {"primary_color", "accent_color", "logo_url"}
        if branding_fields & set(serializer.validated_data) and not has_feature(t, "custom_branding"):
            return Response(
                {"error": {"status": 403, "detail": "الهوية البصرية المخصصة متاحة في الباقة الاحترافية."}},
                status=status.HTTP_403_FORBIDDEN,
            )
        for field, value in serializer.validated_data.items():
            setattr(t, field, value)
        t.save(update_fields=list(serializer.validated_data.keys()) + ["updated_at"])
        log_action(
            actor=request.user,
            tenant=t,
            action="tenant.branding_updated",
            metadata={"fields": list(serializer.validated_data.keys())},
        )
        return Response(self._payload(t))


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

        # A school's public page is live only while its subscription /
        # trial (set by the platform owner) is active. ensure first so
        # legacy tenants are reconciled even if this is the first hit
        # after a deploy.
        from apps.billing.default_plans import ensure_default_plans
        from apps.billing.services import subscription_access
        from apps.tenants.models import Tenant

        ensure_default_plans()
        t = Tenant.objects.filter(slug=slug).first()
        site = _public_site(t) if t else None
        if (
            t is None
            or not subscription_access(t)["has_access"]
            or not site["enabled"]
        ):
            return Response(
                {"error": {"status": 404, "detail": "الصفحة غير متاحة."}},
                status=status.HTTP_404_NOT_FOUND,
            )
        classes = []
        grade_options = []
        if site["show_classes"]:
            grades = list(
                Grade.objects.filter(tenant=t)
                .order_by("stage__order", "order")
                .values("id", "name")[:24]
            )
            classes = [g["name"] for g in grades]
            grade_options = [
                {"id": str(g["id"]), "name": g["name"]} for g in grades
            ]
        return Response(
            {
                "name": t.name,
                "slug": t.slug,
                "primary_color": t.primary_color,
                "accent_color": t.accent_color,
                "logo_url": t.logo_url,
                "contact_email": t.contact_email,
                "tagline": site["tagline"],
                "about": site["about"],
                "phone": site["phone"],
                "address": site["address"],
                "announcements": site["announcements"],
                "staff": site["staff"],
                "classes": classes,
                "grade_options": grade_options,
            }
        )
