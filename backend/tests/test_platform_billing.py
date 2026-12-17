import pytest

from apps.accounts.models import User
from apps.billing.models import Plan, Subscription, SubscriptionEvent
from apps.tenants.models import Tenant

from .conftest import login_as
from .factories import TenantFactory, UserFactory

pytestmark = pytest.mark.django_db


def _platform_admin():
    return User.objects.create_user(
        email="billing-admin@platform.test",
        password="TestPass123!",
        is_platform_admin=True,
    )


def test_tenant_admin_cannot_manage_platform_plans(api_client):
    tenant = TenantFactory()
    owner = UserFactory(role="OWNER")
    client = login_as(api_client, owner)
    plan = Plan.objects.get(key="pro")

    response = client.get("/api/v1/platform/billing/plans/")
    assert response.status_code == 403

    response = client.patch(
        f"/api/v1/platform/billing/plans/{plan.id}/",
        {"price_monthly": "1"},
        format="json",
    )
    assert response.status_code == 403

    response = client.delete(f"/api/v1/platform/billing/plans/{plan.id}/")
    assert response.status_code == 403

    response = client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {"plan_key": "pro", "status": "ACTIVE"},
        format="json",
    )
    assert response.status_code == 403


def test_platform_admin_can_list_plans_and_subscriptions(api_client):
    tenant = TenantFactory()
    client = login_as(api_client, _platform_admin())

    plans_response = client.get("/api/v1/platform/billing/plans/")
    tenants_response = client.get("/api/v1/platform/billing/tenants/")

    assert plans_response.status_code == 200
    assert not any(
        plan["key"] == "free" and plan["is_active"]
        for plan in plans_response.data["results"]
    )
    row = next(item for item in tenants_response.data["results"] if item["id"] == str(tenant.id))
    assert row["plan_key"] == "starter"
    assert row["subscription_status"] == "ACTIVE"
    assert row["is_implicit"] is False


def test_platform_admin_can_create_a_plan(api_client):
    client = login_as(api_client, _platform_admin())

    response = client.post(
        "/api/v1/platform/billing/plans/",
        {
            "key": "schools-plus",
            "name": "Schools Plus",
            "description": "A custom plan",
            "price_monthly": "1200.00",
            "price_yearly": "12000.00",
            "currency": "EGP",
            "is_active": True,
            "is_public": True,
            "display_order": 5,
            "features": {"attendance": True},
        },
        format="json",
    )

    assert response.status_code == 201, response.data
    plan = Plan.objects.get(key="schools-plus")
    assert plan.price_monthly == 1200
    assert plan.features == {"attendance": True}


def test_platform_admin_can_assign_plan_and_overrides(api_client):
    tenant = TenantFactory(status=Tenant.Status.ACTIVE, subscription=False)
    client = login_as(api_client, _platform_admin())

    response = client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {
            "plan_key": "pro",
            "status": "ACTIVE",
            "period_days": 30,
            "feature_overrides": {"priority_support": True},
            "limit_overrides": {"max_students": 1800},
        },
        format="json",
    )

    assert response.status_code == 200, response.data
    assert response.data["plan_key"] == "pro"
    assert response.data["is_implicit"] is False
    assert response.data["feature_overrides"] == {"priority_support": True}
    assert response.data["limit_overrides"] == {"max_students": 1800}
    subscription = Subscription.objects.get(tenant=tenant)
    assert subscription.status == Subscription.Status.ACTIVE
    assert subscription.events.exists()  # assignment is audit-logged as an event


def test_platform_admin_starts_trial_when_changing_active_subscription(api_client):
    tenant = TenantFactory(status=Tenant.Status.ACTIVE)
    subscription = Subscription.objects.get(tenant=tenant)
    subscription.plan = Plan.objects.get(key="pro")
    subscription.status = Subscription.Status.ACTIVE
    subscription.save()
    client = login_as(api_client, _platform_admin())

    response = client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {"plan_key": "pro", "status": "TRIALING", "trial_days": 15},
        format="json",
    )

    assert response.status_code == 200, response.data
    subscription.refresh_from_db()
    assert subscription.trial_start is not None
    assert subscription.trial_end is not None
    assert subscription.trial_end > subscription.trial_start


def test_platform_billing_rejects_unknown_feature_or_limit_overrides(api_client):
    tenant = TenantFactory(subscription=False)
    client = login_as(api_client, _platform_admin())

    response = client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {
            "plan_key": "pro",
            "status": "ACTIVE",
            "feature_overrides": {"grant_platform_admin": True},
        },
        format="json",
    )

    assert response.status_code == 400
    # The rejected assignment changed nothing (legacy reconciliation may
    # have given the tenant a starter trial, but never the pro plan).
    assert not Subscription.objects.filter(tenant=tenant, plan__key="pro").exists()


def test_platform_admin_can_update_plan_but_cannot_rename_its_key(api_client):
    plan = Plan.objects.get(key="pro")
    client = login_as(api_client, _platform_admin())

    response = client.patch(
        f"/api/v1/platform/billing/plans/{plan.id}/",
        {"price_monthly": "999"},
        format="json",
    )
    assert response.status_code == 200, response.data
    plan.refresh_from_db()
    assert str(plan.price_monthly) == "999.00"

    response = client.patch(
        f"/api/v1/platform/billing/plans/{plan.id}/",
        {"key": "renamed-pro"},
        format="json",
    )
    assert response.status_code == 400
    assert not Plan.objects.filter(key="renamed-pro").exists()


def test_platform_admin_can_unpublish_a_plan_from_public_pricing(api_client):
    plan = Plan.objects.get(key="pro")
    client = login_as(api_client, _platform_admin())

    response = client.patch(
        f"/api/v1/platform/billing/plans/{plan.id}/",
        {"is_public": False},
        format="json",
    )

    assert response.status_code == 200
    assert response.data["is_public"] is False
    public_plans = client.get("/api/v1/billing/plans/")
    assert all(item["key"] != "pro" for item in public_plans.data)


def test_deactivating_and_reactivating_plan_preserves_subscriptions(api_client):
    plan = Plan.objects.get(key="pro")
    tenant = TenantFactory(status=Tenant.Status.ACTIVE)
    subscription = Subscription.objects.get(tenant=tenant)
    subscription.plan = plan
    subscription.status = Subscription.Status.ACTIVE
    subscription.save()
    client = login_as(api_client, _platform_admin())
    plan_url = f"/api/v1/platform/billing/plans/{plan.id}/"

    deactivate_response = client.patch(
        plan_url,
        {"is_active": False},
        format="json",
    )

    assert deactivate_response.status_code == 200
    assert deactivate_response.data["is_active"] is False
    assert Subscription.objects.filter(id=subscription.id, plan=plan).exists()
    public_plans = client.get("/api/v1/billing/plans/")
    assert all(item["key"] != "pro" for item in public_plans.data)

    reactivate_response = client.patch(
        plan_url,
        {"is_active": True},
        format="json",
    )

    assert reactivate_response.status_code == 200
    assert reactivate_response.data["is_active"] is True
    public_plans = client.get("/api/v1/billing/plans/")
    assert any(item["key"] == "pro" for item in public_plans.data)


def test_platform_admin_can_delete_unused_plan(api_client):
    plan = Plan.objects.create(
        key="unused-test-plan",
        name="Unused test plan",
        price_monthly="100.00",
    )
    client = login_as(api_client, _platform_admin())

    response = client.delete(f"/api/v1/platform/billing/plans/{plan.id}/")

    assert response.status_code == 204
    assert not Plan.objects.filter(id=plan.id).exists()


def test_free_plan_is_retired_and_cannot_be_revived(api_client):
    free = Plan.objects.create(key="free", name="المجانية", is_active=True, is_public=True)
    subscribed = Plan.objects.get(key="pro")
    tenant = TenantFactory(status=Tenant.Status.ACTIVE)
    sub = Subscription.objects.get(tenant=tenant)
    sub.plan = subscribed
    sub.save(update_fields=["plan"])
    client = login_as(api_client, _platform_admin())

    # Listing plans retires the legacy free plan.
    client.get("/api/v1/platform/billing/plans/")
    free.refresh_from_db()
    assert free.is_active is False and free.is_public is False

    free_response = client.delete(f"/api/v1/platform/billing/plans/{free.id}/")
    subscribed_response = client.delete(f"/api/v1/platform/billing/plans/{subscribed.id}/")
    revive_response = client.patch(
        f"/api/v1/platform/billing/plans/{free.id}/",
        {"is_active": True},
        format="json",
    )
    assign_free = client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {"plan_key": "free", "status": "ACTIVE", "period_days": 30},
        format="json",
    )

    assert free_response.status_code == 409
    assert subscribed_response.status_code == 409
    assert revive_response.status_code == 400
    assert assign_free.status_code == 400
    assert Plan.objects.filter(id=free.id).exists()
    assert Plan.objects.filter(id=subscribed.id).exists()
