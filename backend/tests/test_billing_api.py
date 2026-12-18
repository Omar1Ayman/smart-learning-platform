"""Phase 1.1 — Billing API tests."""

import pytest

from apps.billing.models import Plan
from apps.billing.services import assign_plan

from .conftest import login_as
from .factories import TeacherUserFactory, TenantFactory, UserFactory

pytestmark = pytest.mark.django_db


# ============================================================================
# Fixtures
# ============================================================================


@pytest.fixture
def starter_plan():
    return Plan.objects.get(key="starter")


@pytest.fixture
def pro_plan():
    return Plan.objects.get(key="pro")


# ============================================================================
# GET /billing/plans/ — public
# ============================================================================


def test_plans_list_is_public_and_has_no_free_plan(api_client, starter_plan, pro_plan):
    # Even a legacy free row in the DB is retired, never listed.
    Plan.objects.create(key="free", name="المجانية", is_active=True, is_public=True)
    r = api_client.get("/api/v1/billing/plans/")
    assert r.status_code == 200
    keys = [p["key"] for p in r.data]
    assert "free" not in keys
    assert "starter" in keys
    assert "pro" in keys
    free = Plan.objects.get(key="free")
    assert free.is_active is False and free.is_public is False


def test_public_plans_never_claim_unimplemented_api_access(api_client, pro_plan):
    # Production's pro row was seeded with api_access=True before the
    # feature was dropped from the catalog; ensure_default_plans must
    # force it off on existing rows, not only on fresh seeds.
    pro_plan.features = {**(pro_plan.features or {}), "api_access": True}
    pro_plan.save(update_fields=["features"])
    r = api_client.get("/api/v1/billing/plans/")
    assert r.status_code == 200
    assert all(p["features"].get("api_access") is False for p in r.data)
    pro_plan.refresh_from_db()
    assert pro_plan.features["api_access"] is False


def test_plans_excludes_inactive(api_client, starter_plan):
    Plan.objects.create(key="hidden", name="Hidden", is_active=False, is_public=True)
    r = api_client.get("/api/v1/billing/plans/")
    keys = [p["key"] for p in r.data]
    assert "hidden" not in keys


# ============================================================================
# GET /billing/me/
# ============================================================================


def test_me_returns_no_subscription_state_when_unsubscribed(api_client, starter_plan):
    tenant = TenantFactory(subscription=False)
    owner = UserFactory(tenant=tenant, role="OWNER")

    client = login_as(api_client, owner)
    # Billing summary stays readable so the owner sees renewal state…
    r = client.get("/api/v1/billing/me/")
    assert r.status_code == 200, r.data
    assert r.data["status"] == "NO_SUBSCRIPTION"
    assert r.data["is_implicit"] is False
    assert r.data["plan"] is None
    assert r.data["access"]["has_access"] is False
    assert r.data["access"]["reason"] == "NO_SUBSCRIPTION"
    # …but tenant endpoints are blocked with an Arabic message.
    blocked = client.get("/api/v1/users/")
    assert blocked.status_code == 403


def test_me_returns_subscription_after_assign(api_client, starter_plan, pro_plan):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    assign_plan(tenant, "pro", status="ACTIVE")

    client = login_as(api_client, owner)
    r = client.get("/api/v1/billing/me/")
    assert r.status_code == 200, r.data
    assert r.data["status"] == "ACTIVE"
    assert r.data["is_implicit"] is False
    assert r.data["plan"]["key"] == "pro"
    assert r.data["features"]["bulk_grading"] is True
    # Canonical catalog (apps.billing.default_plans): pro is unlimited.
    assert r.data["limits"]["max_students"] is None


# ============================================================================
# GET /billing/usage/
# ============================================================================


def test_usage_endpoint(api_client, starter_plan):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    UserFactory(tenant=tenant, role="STUDENT")
    UserFactory(tenant=tenant, role="STUDENT")

    client = login_as(api_client, owner)
    r = client.get("/api/v1/billing/usage/")
    assert r.status_code == 200, r.data
    assert r.data["max_students"]["current"] == 2
    # Canonical catalog: starter allows 300 students.
    assert r.data["max_students"]["max"] == 300


# ============================================================================
# GET /billing/features/
# ============================================================================


def test_features_endpoint(api_client, starter_plan):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")

    client = login_as(api_client, owner)
    r = client.get("/api/v1/billing/features/")
    assert r.status_code == 200, r.data
    assert "bulk_grading" in r.data["features"]
    assert r.data["features"]["bulk_grading"] is True


def test_teacher_can_read_features_without_billing_details(api_client, starter_plan):
    teacher = TeacherUserFactory()
    client = login_as(api_client, teacher)

    features = client.get("/api/v1/billing/features/")
    billing = client.get("/api/v1/billing/me/")

    assert features.status_code == 200
    assert billing.status_code == 403


def test_admin_billing_access_is_owner_configurable(api_client, starter_plan):
    tenant = TenantFactory()
    settings = tenant.get_settings()
    settings["permissions"]["admins_can_view_billing"] = False
    tenant.settings = settings
    tenant.save(update_fields=["settings"])
    admin = UserFactory(tenant=tenant, role="ADMIN")
    client = login_as(api_client, admin)

    denied = client.get("/api/v1/billing/me/")
    assert denied.status_code == 403

    settings["permissions"]["admins_can_view_billing"] = True
    tenant.settings = settings
    tenant.save(update_fields=["settings"])
    allowed = client.get("/api/v1/billing/me/")
    assert allowed.status_code == 200, allowed.data
