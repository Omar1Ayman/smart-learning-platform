from django.urls import path

from .views import (
    PublicSchoolView,
    TenantBrandingView,
    TenantPublicSiteView,
    TenantSettingsView,
    TenantSignupView,
)

urlpatterns = [
    path("signup/", TenantSignupView.as_view(), name="tenant-signup"),
]

# Separate prefix for /tenant/* — not under /auth/
tenant_urlpatterns = [
    path("tenant/settings/", TenantSettingsView.as_view(), name="tenant-settings"),
    path("tenant/branding/", TenantBrandingView.as_view(), name="tenant-branding"),
    path("tenant/public-site/", TenantPublicSiteView.as_view(), name="tenant-public-site"),
    path("public/school/<slug:slug>/", PublicSchoolView.as_view(), name="public-school"),
]
