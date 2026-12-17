"""Default public plans, seeded idempotently.

Serverless deploys do not run data migrations automatically, so the
public plans endpoint ensures the catalog exists on first use. Existing
plans (edited by platform admin) are never overwritten.
"""

from .models import Plan

DEFAULT_PLANS = [
    {
        "key": "free",
        "name": "المجانية",
        "description": "للبدء وتجربة المنصة",
        "price_monthly": 0,
        "price_yearly": 0,
        "currency": "EGP",
        "display_order": 0,
        "max_students": 50,
        "max_teachers": 5,
        "max_storage_mb": 500,
        "max_assessments_per_month": 20,
        "features": {"attendance": True},
    },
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
            "api_access": True,
            "priority_support": True,
        },
    },
]


def ensure_default_plans():
    for plan in DEFAULT_PLANS:
        Plan.objects.get_or_create(key=plan["key"], defaults=plan)
