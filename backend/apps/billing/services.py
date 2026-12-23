"""
Phase 1.1 — Billing services.

The ONLY place where code asks "can this tenant do X?" or
"how many Y can this tenant have?". Every other module imports from
here, never reads `Plan`/`Subscription` directly.

No free plan and no implicit access: a tenant's users can use the
platform only while the platform owner has given that tenant an active
paid subscription or an unexpired trial (see `subscription_access`).
No subscription row = no access.
"""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING

from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from .constants import all_feature_keys, all_limit_keys
from .exceptions import LimitReached
from .models import Plan, Subscription, SubscriptionEvent

if TYPE_CHECKING:
    from apps.tenants.models import Tenant


RETIRED_PLAN_KEYS = ("free",)


# ============================================================================
# Plan / Subscription resolution
# ============================================================================


def get_active_subscription(tenant: Tenant) -> Subscription | None:
    """Return the tenant's subscription, or None if not subscribed yet."""
    try:
        return tenant.subscription
    except Subscription.DoesNotExist:
        return None


def get_plan_for_tenant(tenant: Tenant) -> Plan | None:
    """Return the plan on the tenant's subscription, or None.

    There is deliberately no default/free fallback plan.
    """
    sub = get_active_subscription(tenant)
    return sub.plan if sub else None


# ============================================================================
# Access enforcement
# ============================================================================

ACCESS_MESSAGES = {
    "OK": "",
    "TENANT_SUSPENDED": "تم تعليق حساب المؤسسة. يرجى التواصل مع إدارة المنصة.",
    "TENANT_CHURNED": "تم إلغاء اشتراك هذه المؤسسة. يرجى التواصل مع إدارة المنصة للتجديد.",
    "TENANT_NOT_APPROVED": (
        "حساب المؤسسة غير مفعّل بعد. سيتم التفعيل بعد مراجعة إدارة المنصة "
        "واعتماد الاشتراك أو الفترة التجريبية."
    ),
    "NO_SUBSCRIPTION": (
        "لا يوجد اشتراك مفعّل لهذه المؤسسة. يرجى التواصل مع إدارة المنصة "
        "لتفعيل الاشتراك أو طلب فترة تجريبية."
    ),
    "TRIAL_EXPIRED": (
        "انتهت الفترة التجريبية لهذه المؤسسة. يرجى التواصل مع إدارة المنصة "
        "لتفعيل الاشتراك ومتابعة الاستخدام."
    ),
    "SUBSCRIPTION_EXPIRED": (
        "انتهت مدة اشتراك هذه المؤسسة. يرجى التواصل مع إدارة المنصة للتجديد."
    ),
    "SUBSCRIPTION_SUSPENDED": (
        "اشتراك هذه المؤسسة موقوف حاليًا. يرجى التواصل مع إدارة المنصة."
    ),
    "SUBSCRIPTION_CANCELED": (
        "تم إلغاء اشتراك هذه المؤسسة. يرجى التواصل مع إدارة المنصة للتجديد."
    ),
    "SUBSCRIPTION_PAST_DUE": (
        "اشتراك هذه المؤسسة متأخر عن السداد وموقوف مؤقتًا. "
        "يرجى التواصل مع إدارة المنصة."
    ),
}


def subscription_access(tenant: Tenant, now=None) -> dict:
    """Whether the tenant's school users may use the platform right now.

    Access exists ONLY when the platform owner has set it up:
      - tenant lifecycle is TRIAL or ACTIVE, AND
      - a subscription exists on a non-retired plan, AND
      - TRIALING with trial_end in the future, or ACTIVE with
        current_period_end in the future (or unset = open-ended paid).
    Everything else (no subscription, expired trial/period, paused,
    canceled, past-due, suspended/churned/pending tenant) is blocked.
    """
    now = now or timezone.now()

    def blocked(reason):
        return {"has_access": False, "reason": reason, "message": ACCESS_MESSAGES[reason]}

    status = tenant.status
    if status == "SUSPENDED":
        return blocked("TENANT_SUSPENDED")
    if status == "CHURNED":
        return blocked("TENANT_CHURNED")
    if status not in ("TRIAL", "ACTIVE"):
        return blocked("TENANT_NOT_APPROVED")

    sub = get_active_subscription(tenant)
    if sub is None or sub.plan.key in RETIRED_PLAN_KEYS:
        return blocked("NO_SUBSCRIPTION")
    if sub.status == Subscription.Status.TRIALING:
        if sub.trial_end is None or sub.trial_end <= now:
            return blocked("TRIAL_EXPIRED")
    elif sub.status == Subscription.Status.ACTIVE:
        if sub.current_period_end is not None and sub.current_period_end <= now:
            return blocked("SUBSCRIPTION_EXPIRED")
    elif sub.status == Subscription.Status.PAUSED:
        return blocked("SUBSCRIPTION_SUSPENDED")
    elif sub.status == Subscription.Status.CANCELED:
        return blocked("SUBSCRIPTION_CANCELED")
    elif sub.status == Subscription.Status.PAST_DUE:
        return blocked("SUBSCRIPTION_PAST_DUE")
    else:
        return blocked("NO_SUBSCRIPTION")
    return {"has_access": True, "reason": "OK", "message": ""}


def subscription_state_for_user(user) -> dict | None:
    """Access state payload for /auth/me/ (None for platform admin)."""
    tenant = getattr(user, "tenant", None)
    if tenant is None or getattr(user, "is_platform_admin", False):
        return None
    sub = get_active_subscription(tenant)
    access = subscription_access(tenant)
    return {
        **access,
        "tenant_status": tenant.status,
        "plan_key": sub.plan.key if sub else None,
        "plan_name": sub.plan.name if sub else None,
        "subscription_status": sub.status if sub else "NO_SUBSCRIPTION",
        "trial_ends_at": sub.trial_end.isoformat() if sub and sub.trial_end else None,
        "current_period_end": (
            sub.current_period_end.isoformat() if sub and sub.current_period_end else None
        ),
    }


# ============================================================================
# Feature checks
# ============================================================================


def has_feature(tenant: Tenant, feature_key: str) -> bool:
    """Return True if the tenant has this feature."""
    sub = get_active_subscription(tenant)
    if sub and feature_key in sub.feature_overrides:
        return bool(sub.feature_overrides[feature_key])

    plan = get_plan_for_tenant(tenant)
    if plan is None:
        return False
    return plan.has_feature(feature_key)


def require_feature(tenant: Tenant, feature_key: str) -> None:
    """Raise 403 PermissionDenied if tenant lacks feature.

    Uses a plain string detail so `custom_exception_handler` produces
    the standard `{"error": {"status": 403, "detail": "<message>"}}`
    envelope (not a nested dict).
    """
    if not has_feature(tenant, feature_key):
        raise PermissionDenied("هذه الميزة غير متاحة في باقتك الحالية. قم بالترقية للوصول إليها.")


def get_features_dict(tenant: Tenant) -> dict[str, bool]:
    """Return {feature_key: bool} for ALL canonical features."""
    return {key: has_feature(tenant, key) for key in all_feature_keys()}


# ============================================================================
# Limit checks
# ============================================================================


def get_limit(tenant: Tenant, limit_key: str) -> int | None:
    """Return the numeric limit. None = unlimited."""
    sub = get_active_subscription(tenant)
    if sub and limit_key in sub.limit_overrides:
        val = sub.limit_overrides[limit_key]
        return int(val) if val is not None else None

    plan = get_plan_for_tenant(tenant)
    if plan is None:
        return 0
    val = getattr(plan, limit_key, None)
    return int(val) if val is not None else None


def is_within_limit(tenant: Tenant, limit_key: str, current_value: int) -> tuple[bool, str | None]:
    """Return (allowed, error_message)."""
    limit = get_limit(tenant, limit_key)
    if limit is None:
        return True, None
    if current_value >= limit:
        return False, (
            f"وصلت للحد الأقصى المسموح في باقتك الحالية ({limit}). قم بالترقية لإضافة المزيد."
        )
    return True, None


def require_within_limit(tenant: Tenant, limit_key: str, current_value: int) -> None:
    """Raise 402 LimitReached if adding one more would exceed the limit.

    Distinct from ValidationError (400) so the frontend can show an
    "Upgrade" dialog instead of a form error.
    """
    allowed, message = is_within_limit(tenant, limit_key, current_value)
    if not allowed:
        raise LimitReached(message or LimitReached.default_detail)


# ============================================================================
# Usage tracking
# ============================================================================


def get_usage(tenant: Tenant) -> dict[str, dict]:
    """Return current usage for each limited resource.

    Shape: {limit_key: {"current": int, "max": int|None, "unit": str}}
    `max=None` means unlimited.
    """
    from apps.accounts.models import User
    from apps.assessments.models import Assessment
    from apps.content.models import Content

    from .constants import LIMITS

    # Students / teachers
    student_count = User.objects.for_tenant(tenant).filter(role=User.Role.STUDENT).count()
    teacher_count = User.objects.for_tenant(tenant).filter(role=User.Role.TEACHER).count()

    # Assessments this calendar month
    now = timezone.now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    assessments_this_month = (
        Assessment.objects.for_tenant(tenant).filter(created_at__gte=month_start).count()
    )

    # Storage — sum of actual file sizes (best-effort; missing files skipped)
    total_bytes = 0
    for c in (
        Content.objects.for_tenant(tenant).filter(file__isnull=False).exclude(file="").only("file")
    ):
        try:
            total_bytes += c.file.size
        except (FileNotFoundError, OSError):
            pass
    storage_mb = total_bytes // (1024 * 1024)

    return {
        "max_students": {
            "current": student_count,
            "max": get_limit(tenant, "max_students"),
            "unit": LIMITS["max_students"]["unit"],
        },
        "max_teachers": {
            "current": teacher_count,
            "max": get_limit(tenant, "max_teachers"),
            "unit": LIMITS["max_teachers"]["unit"],
        },
        "max_storage_mb": {
            "current": storage_mb,
            "max": get_limit(tenant, "max_storage_mb"),
            "unit": LIMITS["max_storage_mb"]["unit"],
        },
        "max_assessments_per_month": {
            "current": assessments_this_month,
            "max": get_limit(tenant, "max_assessments_per_month"),
            "unit": LIMITS["max_assessments_per_month"]["unit"],
        },
    }


# ============================================================================
# Plan summary (used by the /billing/me/ endpoint)
# ============================================================================


def get_plan_summary(tenant: Tenant) -> dict:
    """Complete billing picture for the current tenant.

    Without a subscription the status is NO_SUBSCRIPTION and plan is
    None — there is no implicit free plan. `access` says whether the
    tenant may currently use the platform and why not, in Arabic.
    """
    sub = get_active_subscription(tenant)
    plan = get_plan_for_tenant(tenant)

    now = timezone.now()

    if sub is None:
        status = "NO_SUBSCRIPTION"
        is_implicit = False
        trial = {"is_in_trial": False, "ends_at": None}
        cancel_at_period_end = False
        current_period_end = None
    else:
        status = sub.status
        is_implicit = False
        trial = {
            "is_in_trial": sub.is_in_trial(now=now),
            "ends_at": sub.trial_end.isoformat() if sub.trial_end else None,
        }
        cancel_at_period_end = sub.cancel_at_period_end
        current_period_end = sub.current_period_end.isoformat() if sub.current_period_end else None

    return {
        "plan": plan,
        "status": status,
        "is_implicit": is_implicit,
        "trial": trial,
        "cancel_at_period_end": cancel_at_period_end,
        "current_period_end": current_period_end,
        "access": subscription_access(tenant, now=now),
        "features": get_features_dict(tenant),
        "limits": {key: get_limit(tenant, key) for key in all_limit_keys()},
    }


# ============================================================================
# Mutations (platform admin only)
# ============================================================================


def assign_plan(
    tenant: Tenant,
    plan_key: str,
    *,
    status: str = Subscription.Status.ACTIVE,
    actor=None,
    trial_days: int | None = None,
    period_days: int | None = None,
) -> Subscription:
    """Assign or change a tenant's plan. Records a SubscriptionEvent.

    Retired plans (the old free plan) can never be assigned. A TRIALING
    assignment must carry an explicit trial length chosen by the
    platform owner — trials are never granted automatically.
    """
    if plan_key in RETIRED_PLAN_KEYS:
        raise ValueError("الباقة المجانية لم تعد متاحة.")
    if status == Subscription.Status.TRIALING and not trial_days:
        raise ValueError("يجب تحديد عدد أيام الفترة التجريبية صراحةً.")
    plan = Plan.objects.get(key=plan_key, is_active=True)
    sub = get_active_subscription(tenant)
    from_plan = sub.plan if sub else None

    now = timezone.now()
    fields = {
        "plan": plan,
        "status": status,
        "trial_start": now if status == Subscription.Status.TRIALING else None,
        "trial_end": (
            now + timedelta(days=trial_days)
            if status == Subscription.Status.TRIALING
            else None
        ),
        "current_period_start": now,
        "current_period_end": (
            now + timedelta(days=period_days)
            if status == Subscription.Status.ACTIVE and period_days
            else None
            if status != Subscription.Status.ACTIVE
            else (sub.current_period_end if sub else now + timedelta(days=30))
        ),
        "canceled_at": now if status == Subscription.Status.CANCELED else None,
        "cancel_at_period_end": False,
    }

    if sub is None:
        sub = Subscription.objects.create(tenant=tenant, **fields)
        SubscriptionEvent.objects.create(
            subscription=sub,
            event_type=SubscriptionEvent.EventType.CREATED,
            to_plan=plan,
            actor=actor,
            metadata={"initial_status": status, "trial_days": trial_days},
        )
    else:
        for key, value in fields.items():
            setattr(sub, key, value)
        sub.save(update_fields=[*fields.keys(), "updated_at"])
        SubscriptionEvent.objects.create(
            subscription=sub,
            event_type=SubscriptionEvent.EventType.PLAN_CHANGED,
            from_plan=from_plan,
            to_plan=plan,
            actor=actor,
            metadata={"status": status, "trial_days": trial_days},
        )

    return sub


def require_storage_within_limit(tenant, incoming_bytes: int) -> None:
    """Pentest S1: max_storage_mb was displayed, never enforced."""
    limit_mb = get_limit(tenant, "max_storage_mb")
    if limit_mb is None or not incoming_bytes:
        return
    from apps.content.models import Content

    total = 0
    for c in Content.objects.for_tenant(tenant).filter(file__isnull=False).exclude(file="").only("file"):
        try:
            total += c.file.size
        except (FileNotFoundError, OSError):
            pass
    if total + incoming_bytes > limit_mb * 1024 * 1024:
        raise LimitReached(
            f"وصلت للحد الأقصى للتخزين في باقتك الحالية ({limit_mb} ميجابايت). قم بالترقية لإضافة المزيد."
        )


def require_assessment_within_limit(tenant) -> None:
    """Pentest S1: max_assessments_per_month was never enforced."""
    from apps.assessments.models import Assessment

    now = timezone.now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    current = Assessment.objects.for_tenant(tenant).filter(created_at__gte=month_start).count()
    require_within_limit(tenant, "max_assessments_per_month", current)
