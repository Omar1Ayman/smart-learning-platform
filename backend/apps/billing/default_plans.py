"""Default public plans, seeded idempotently.

Serverless deploys do not run data migrations automatically, so the
public plans endpoint ensures the catalog exists on first use. Existing
plans (edited by platform admin) are never overwritten.

There is NO free plan. `ensure_default_plans` also retires a legacy
free plan (deactivated + hidden, so it can never be shown or assigned
again) and reconciles pre-existing operational tenants that were on
the free plan / had no subscription, so nobody who was already using
the platform is locked out by the change:
  - the platform owner's own school and the Nile demo school get the
    pro plan, ACTIVE for a year (the owner can change it any time in
    platform billing);
  - any other pre-existing operational tenant gets a 15-day trial on
    starter, after which the platform owner decides.
Tenants created after this change always carry an explicit
subscription chosen by the platform owner, so reconciliation never
touches them (it only acts on free-plan / subscription-less tenants).
"""

from datetime import timedelta

from django.utils import timezone

from .models import Plan, Subscription

DEFAULT_PLANS = [
    {
        "key": "starter",
        "name": "الأساسية",
        "description": "للمدارس والمراكز الصغيرة",
        "price_monthly": 499,
        "price_yearly": 4990,
        "currency": "EGP",
        "display_order": 1,
        "max_students": 300,
        "max_teachers": 30,
        "max_storage_mb": 5120,
        "max_assessments_per_month": 200,
        "features": {
            "attendance": True,
            "parent_portal": True,
            "bulk_import": True,
            "bulk_grading": True,
        },
    },
    {
        "key": "pro",
        "name": "الاحترافية",
        "description": "للمدارس الكبيرة التي تحتاج كل الإمكانيات",
        "price_monthly": 999,
        "price_yearly": 9990,
        "currency": "EGP",
        "display_order": 2,
        "max_students": None,
        "max_teachers": None,
        "max_storage_mb": 51200,
        "max_assessments_per_month": None,
        "features": {
            "attendance": True,
            "parent_portal": True,
            "bulk_import": True,
            "bulk_grading": True,
            "advanced_analytics": True,
            "custom_branding": True,
            "api_access": False,
            "priority_support": True,
        },
    },
]


# Tenants that must keep working exactly as before the free plan was
# retired: the platform owner's own school (owner account below) and
# the public Nile demo school linked from the landing page.
_OWNER_EMAIL = "oa10003000@gmail.com"
_DEMO_SLUG = "nile-international"


def ensure_default_plans():
    for plan in DEFAULT_PLANS:
        Plan.objects.get_or_create(key=plan["key"], defaults=plan)
    _retire_free_plan()
    _strip_unimplemented_api_access()
    _reconcile_legacy_tenants()


def _strip_unimplemented_api_access():
    """API access is not implemented (no API keys / require_feature gate),
    so no plan may claim it. DEFAULT_PLANS already seeds it False, but
    get_or_create never overwrites an existing row — production's pro
    plan still carried api_access=True from an earlier seed. Force it
    off on every existing plan; all other owner-edited values stay."""
    for plan in Plan.objects.exclude(features__api_access=False):
        features = dict(plan.features or {})
        if features.get("api_access"):
            features["api_access"] = False
            plan.features = features
            plan.save(update_fields=["features", "updated_at"])


def _retire_free_plan():
    Plan.objects.filter(key="free").exclude(is_active=False, is_public=False).update(
        is_active=False, is_public=False
    )


def _reconcile_legacy_tenants():
    from apps.tenants.models import Tenant

    legacy = (
        Tenant.objects.filter(status__in=(Tenant.Status.TRIAL, Tenant.Status.ACTIVE))
        .exclude(subscription__isnull=False)
        .distinct()
    )
    on_free = Tenant.objects.filter(
        status__in=(Tenant.Status.TRIAL, Tenant.Status.ACTIVE),
        subscription__plan__key="free",
    ).distinct()
    tenants = {t.id: t for t in [*legacy, *on_free]}
    if not tenants:
        return
    starter = Plan.objects.filter(key="starter", is_active=True).first()
    pro = Plan.objects.filter(key="pro", is_active=True).first()
    if starter is None:
        return
    now = timezone.now()
    for tenant in tenants.values():
        is_owner_school = tenant.users.filter(email__iexact=_OWNER_EMAIL).exists()
        if (is_owner_school or tenant.slug == _DEMO_SLUG) and pro is not None:
            plan, status = pro, Subscription.Status.ACTIVE
            trial_end, period_end = None, now + timedelta(days=365)
            tenant_status = Tenant.Status.ACTIVE
        else:
            plan, status = starter, Subscription.Status.TRIALING
            trial_end, period_end = now + timedelta(days=15), None
            tenant_status = Tenant.Status.TRIAL
        Subscription.objects.update_or_create(
            tenant=tenant,
            defaults={
                "plan": plan,
                "status": status,
                "trial_start": now if trial_end else None,
                "trial_end": trial_end,
                "current_period_start": now,
                "current_period_end": period_end,
                "canceled_at": None,
                "cancel_at_period_end": False,
            },
        )
        if tenant.status != tenant_status or trial_end:
            tenant.status = tenant_status
            tenant.trial_ends_at = trial_end
            tenant.save(update_fields=["status", "trial_ends_at", "updated_at"])
