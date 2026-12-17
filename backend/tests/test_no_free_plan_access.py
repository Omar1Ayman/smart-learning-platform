"""Omar's decision: NO free plan, NO public self-signup.

Everything goes through the platform owner: public entry is only the
demo request; the owner reviews/approves/creates the school with a
chosen plan and an explicit access choice (15-day trial / custom
trial / paid immediately / no trial). School access is enforced
against that subscription/trial.
"""

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import User
from apps.billing.default_plans import ensure_default_plans
from apps.billing.models import Plan, Subscription
from apps.tenants.models import DemoRequest, Tenant

from .conftest import login_as
from .factories import TenantFactory, UserFactory

pytestmark = pytest.mark.django_db


def _platform_admin():
    return User.objects.create_user(
        email="owner-admin@platform.test",
        password="StrongPass123!",
        is_platform_admin=True,
    )


def _create_payload(**overrides):
    payload = {
        "tenant_name": "New School",
        "owner_email": "owner@newschool.test",
        "owner_password": "StrongPass123!",
        "plan_key": "starter",
        "access_mode": "TRIAL_15",
    }
    payload.update(overrides)
    return payload


def _owner_client(api_client, email="owner@newschool.test"):
    # Fresh client so the platform-admin client's credentials survive.
    from rest_framework.test import APIClient

    owner = User.objects.get(email=email)
    return login_as(APIClient(), owner, password="StrongPass123!")


# ---------- Public signup closed / anonymous cannot create ----------


def test_anonymous_cannot_signup_or_create_anything(api_client):
    resp = api_client.post(
        "/api/v1/auth/signup/",
        {
            "tenant_name": "Sneaky School",
            "owner_email": "sneaky@school.test",
            "owner_password": "StrongPass123!",
        },
        format="json",
    )
    assert resp.status_code == 403
    assert not Tenant.objects.exists()
    assert not User.objects.exists()

    # The only anonymous creation allowed is a demo request.
    resp = api_client.post(
        "/api/v1/demo-requests/",
        {
            "school_name": "Sneaky School",
            "contact_name": "Sneaky",
            "email": "sneaky@school.test",
            "phone": "01000000000",
            "plan_key": "starter",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.data
    assert DemoRequest.objects.count() == 1
    assert not Tenant.objects.exists()
    assert not User.objects.exists()


def test_demo_request_rejects_free_plan(api_client):
    Plan.objects.create(key="free", name="المجانية", is_active=True, is_public=True)
    resp = api_client.post(
        "/api/v1/demo-requests/",
        {
            "school_name": "Free School",
            "contact_name": "Free",
            "email": "free@school.test",
            "phone": "01000000000",
            "plan_key": "free",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert not DemoRequest.objects.exists()


def test_school_owner_cannot_use_platform_apis(api_client):
    owner = UserFactory(role="OWNER")
    client = login_as(api_client, owner)
    assert client.get("/api/v1/platform/tenants/").status_code == 403
    assert client.get("/api/v1/platform/billing/tenants/").status_code == 403
    assert (
        client.post(
            "/api/v1/platform/tenants/", _create_payload(), format="json"
        ).status_code
        == 403
    )


# ---------- Explicit access choice on create/convert ----------


def test_create_requires_explicit_access_mode_and_plan(api_client):
    client = login_as(api_client, _platform_admin(), password="StrongPass123!")
    payload = _create_payload()
    del payload["access_mode"]
    assert (
        client.post("/api/v1/platform/tenants/", payload, format="json").status_code
        == 400
    )
    payload = _create_payload()
    del payload["plan_key"]
    assert (
        client.post("/api/v1/platform/tenants/", payload, format="json").status_code
        == 400
    )
    assert not Tenant.objects.exists()


def test_create_trial_15_grants_15_day_trial(api_client):
    client = login_as(api_client, _platform_admin(), password="StrongPass123!")
    resp = client.post("/api/v1/platform/tenants/", _create_payload(), format="json")
    assert resp.status_code == 201, resp.data
    tenant = Tenant.objects.get()
    assert tenant.status == Tenant.Status.TRIAL
    sub = Subscription.objects.get(tenant=tenant)
    assert sub.status == Subscription.Status.TRIALING
    assert sub.plan.key == "starter"
    days = (sub.trial_end - timezone.now()).days
    assert days in (14, 15)
    # Owner can log in and use the platform during the trial.
    owner_client = _owner_client(api_client)
    assert owner_client.get("/api/v1/users/").status_code == 200
    me = owner_client.get("/api/v1/auth/me/")
    assert me.data["subscription"]["has_access"] is True


def test_create_custom_trial_requires_and_uses_days(api_client):
    client = login_as(api_client, _platform_admin(), password="StrongPass123!")
    resp = client.post(
        "/api/v1/platform/tenants/",
        _create_payload(access_mode="TRIAL_CUSTOM"),
        format="json",
    )
    assert resp.status_code == 400
    resp = client.post(
        "/api/v1/platform/tenants/",
        _create_payload(access_mode="TRIAL_CUSTOM", trial_days=45),
        format="json",
    )
    assert resp.status_code == 201, resp.data
    sub = Subscription.objects.get()
    assert (sub.trial_end - timezone.now()).days in (44, 45)


def test_create_paid_immediately(api_client):
    client = login_as(api_client, _platform_admin(), password="StrongPass123!")
    resp = client.post(
        "/api/v1/platform/tenants/",
        _create_payload(access_mode="PAID", billing_cycle="YEARLY"),
        format="json",
    )
    assert resp.status_code == 201, resp.data
    tenant = Tenant.objects.get()
    assert tenant.status == Tenant.Status.ACTIVE
    sub = Subscription.objects.get(tenant=tenant)
    assert sub.status == Subscription.Status.ACTIVE
    assert sub.trial_end is None
    assert (sub.current_period_end - timezone.now()).days in (364, 365)
    assert _owner_client(api_client).get("/api/v1/users/").status_code == 200


def test_create_no_trial_blocks_until_owner_activates(api_client):
    admin_client = login_as(api_client, _platform_admin(), password="StrongPass123!")
    resp = admin_client.post(
        "/api/v1/platform/tenants/",
        _create_payload(access_mode="NONE"),
        format="json",
    )
    assert resp.status_code == 201, resp.data
    tenant = Tenant.objects.get()
    assert tenant.status == Tenant.Status.PENDING
    sub = Subscription.objects.get(tenant=tenant)
    assert sub.status == Subscription.Status.PAUSED

    owner_client = _owner_client(api_client)
    blocked = owner_client.get("/api/v1/users/")
    assert blocked.status_code == 403
    me = owner_client.get("/api/v1/auth/me/")
    assert me.data["subscription"]["has_access"] is False
    assert me.data["subscription"]["message"]

    # Platform owner activates a paid period → access restored.
    resp = admin_client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {"plan_key": "starter", "status": "ACTIVE", "period_days": 30},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert _owner_client(api_client).get("/api/v1/users/").status_code == 200


# ---------- Enforcement: expire / suspend / reactivate ----------


def test_expired_trial_and_suspension_block_then_reactivate(api_client):
    admin_client = login_as(api_client, _platform_admin(), password="StrongPass123!")
    admin_client.post("/api/v1/platform/tenants/", _create_payload(), format="json")
    tenant = Tenant.objects.get()
    sub = Subscription.objects.get(tenant=tenant)
    sub.trial_end = timezone.now() - timedelta(days=1)
    sub.save(update_fields=["trial_end"])

    owner_client = _owner_client(api_client)
    blocked = owner_client.get("/api/v1/users/")
    assert blocked.status_code == 403
    assert "انتهت الفترة التجريبية" in str(blocked.data)
    # Billing summary still readable for the renewal state.
    assert owner_client.get("/api/v1/billing/me/").status_code == 200

    # Extend the trial explicitly → access back.
    resp = admin_client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {"plan_key": "starter", "status": "TRIALING", "trial_days": 15},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert _owner_client(api_client).get("/api/v1/users/").status_code == 200

    # Suspend → blocked; reactivate paid → restored.
    resp = admin_client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {"plan_key": "starter", "status": "PAUSED"},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert _owner_client(api_client).get("/api/v1/users/").status_code == 403
    resp = admin_client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {"plan_key": "pro", "status": "ACTIVE", "period_days": 30},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert _owner_client(api_client).get("/api/v1/users/").status_code == 200


def test_trial_assignment_without_days_is_rejected(api_client):
    tenant = TenantFactory()
    client = login_as(api_client, _platform_admin(), password="StrongPass123!")
    resp = client.patch(
        f"/api/v1/platform/billing/tenants/{tenant.id}/subscription/",
        {"plan_key": "starter", "status": "TRIALING"},
        format="json",
    )
    assert resp.status_code == 400


# ---------- Free plan removal / legacy reconciliation ----------


def test_seed_and_ensure_never_recreate_active_free_plan():
    from io import StringIO

    from django.core.management import call_command

    Plan.objects.create(key="free", name="المجانية", is_active=True, is_public=True)
    ensure_default_plans()
    free = Plan.objects.get(key="free")
    assert free.is_active is False and free.is_public is False
    call_command("seed_plans", verbosity=0, stdout=StringIO())
    free.refresh_from_db()
    assert free.is_active is False and free.is_public is False
    keys = set(
        Plan.objects.filter(is_active=True, is_public=True).values_list("key", flat=True)
    )
    assert "free" not in keys
    assert {"starter", "pro"} <= keys


def test_legacy_tenants_reconciled_without_lockout():
    free = Plan.objects.create(key="free", name="المجانية", is_active=True, is_public=True)
    owner_school = TenantFactory(name="Omar School", subscription=False)
    UserFactory(tenant=owner_school, role="OWNER", email="oa10003000@gmail.com")
    Subscription.objects.create(
        tenant=owner_school, plan=free, status=Subscription.Status.ACTIVE
    )
    nile = TenantFactory(
        name="Nile", slug="nile-international", subscription=False
    )
    other = TenantFactory(name="Legacy Other", subscription=False)

    ensure_default_plans()

    for tenant in (owner_school, nile):
        sub = Subscription.objects.get(tenant=tenant)
        assert sub.plan.key == "pro"
        assert sub.status == Subscription.Status.ACTIVE
        assert sub.current_period_end > timezone.now() + timedelta(days=300)
    sub = Subscription.objects.get(tenant=other)
    assert sub.plan.key == "starter"
    assert sub.status == Subscription.Status.TRIALING
    assert (sub.trial_end - timezone.now()).days in (14, 15)

    # Idempotent: a second run does not extend/reset anything.
    trial_end = sub.trial_end
    ensure_default_plans()
    assert Subscription.objects.get(tenant=other).trial_end == trial_end
