"""
TenantContextMixin resolves `request.tenant` immediately after
authentication and before any permission check runs.

Also enforces tenant operational status (SUSPENDED/CHURNED) at this
point. DRF's APIView.initial() calls, in order:

  1. perform_authentication(request)   ← we hook here
  2. check_permissions(request)
  3. check_throttles(request)

Why not Django middleware: JWT auth is performed by DRF *inside* the
view, after all Django middleware has already run. A TenantStatusMiddleware
at Django level would see request.user == AnonymousUser for every JWT
request and silently pass everything through. The check must live here.

F-05 NOTE (Milestone 0): a legacy `apps/common/middleware.py` file used
to exist with a similar `TenantStatusMiddleware`. It was never
registered in settings.MIDDLEWARE (would have been useless anyway,
per the reasoning above). File was deleted to avoid confusion.
"""

from rest_framework.exceptions import PermissionDenied

# Every domain model uses a UUID primary key (apps/common/models.py
# UUIDModel). Restricting the router lookup to UUID-shaped values means
# sequential/numeric ids ("/groups/1/") never even reach a view: they
# 404 at routing, indistinguishable from a random nonexistent UUID.
# Without this, DRF's default [^/.]+ lookup passes "1" into UUIDField
# filters, raising Django ValidationError (400/500) in custom actions
# and bulk endpoints instead of a clean 404.
UUID_LOOKUP_REGEX = (
    r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-"
    r"[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
)


class UUIDLookupMixin:
    """Router detail routes accept UUID primary keys only."""

    lookup_value_regex = UUID_LOOKUP_REGEX


class TenantContextMixin:
    """Resolve request.tenant and enforce subscription access.

    School users may use the platform only while their tenant has an
    active paid subscription or an unexpired trial set by the platform
    owner (apps.billing.services.subscription_access). Expired,
    suspended, canceled, past-due, pending or subscription-less
    tenants get a clear Arabic 403 on every tenant endpoint.

    Exemptions: the platform admin, and views that set
    `allow_inactive_subscription = True` (the billing summary, so the
    owner can still see their renewal state). /auth/me/ does not use
    this mixin and carries the same state for the frontend gate.
    """

    allow_inactive_subscription = False

    def perform_authentication(self, request):
        super().perform_authentication(request)
        user = request.user
        request.tenant = getattr(user, "tenant", None) if user and user.is_authenticated else None

        if request.tenant is None or getattr(user, "is_platform_admin", False):
            return
        if self.allow_inactive_subscription:
            return
        from apps.billing.services import subscription_access

        access = subscription_access(request.tenant)
        if not access["has_access"]:
            raise PermissionDenied(access["message"])
