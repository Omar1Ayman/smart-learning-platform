"""Demo-request journey: chosen plan captured publicly, then approving
(converting) the request creates the tenant + subscription on that plan
and marks the request CONVERTED — platform admin only."""

from decimal import Decimal

import pytest

from apps.accounts.models import User
from apps.billing.models import Plan, Subscription
from apps.tenants.models import DemoRequest, Tenant

from .conftest import login_as
from .factories import UserFactory

pytestmark = pytest.mark.django_db


def _platform_admin():
    return User.objects.create_user(
        email="admin@platform.test",
        password="TestPass123!",
        is_platform_admin=True,
    )


def _demo_with_plan(**overrides):
    plan = Plan.objects.get(key="pro")
    defaults = dict(
        school_name="Nile International School",
        contact_name="Ahmed Hassan",
        email="ahmed@nile.test",
        phone="+201001234567",
        num_students=500,
        desired_plan=plan,
        desired_plan_key=plan.key,
        desired_plan_name=plan.name,
        desired_price_monthly=plan.price_monthly,
        desired_price_yearly=plan.price_yearly,
        desired_currency=plan.currency,
    )
    defaults.update(overrides)
    return DemoRequest.objects.create(**defaults)


def _convert_payload(demo, **overrides):
    payload = {
        "tenant_name": demo.school_name,
        "owner_email": demo.email,
        "owner_password": "StrongPass123!",
        "owner_first_name": "Ahmed",
        "owner_last_name": "Hassan",
        "access_mode": "TRIAL_15",
        "demo_request_id": str(demo.id),
    }
    payload.update(overrides)
    return payload


# ---------- Public capture of the chosen plan ----------


def test_public_demo_request_records_chosen_plan_and_price_snapshot(api_client):
    resp = api_client.post(
        "/api/v1/demo-requests/",
        {
            "school_name": "Nile International",
            "contact_name": "Ahmed Hassan",
            "email": "ahmed@nile.test",
            "phone": "+201001234567",
            "num_students": 500,
            "plan_key": "pro",
            "billing_cycle": "YEARLY",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.data
    demo = DemoRequest.objects.get()
    plan = Plan.objects.get(key="pro")
    assert demo.desired_plan_key == "pro"
    assert demo.desired_plan.key == "pro"
    assert demo.desired_price_monthly == plan.price_monthly
    assert demo.desired_price_yearly == plan.price_yearly
    assert demo.billing_cycle == "YEARLY"


def test_public_demo_request_without_plan_still_works(api_client):
    resp = api_client.post(
        "/api/v1/demo-requests/",
        {
            "school_name": "No Plan School",
            "contact_name": "Sara",
            "email": "sara@school.test",
            "phone": "01000000000",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.data
    demo = DemoRequest.objects.get()
    assert demo.desired_plan is None
    assert demo.desired_plan_key == ""


def test_public_demo_request_rejects_unknown_or_hidden_plan(api_client):
    Plan.objects.filter(key="starter").update(is_public=False)
    for key in ("nope", "starter"):
        resp = api_client.post(
            "/api/v1/demo-requests/",
            {
                "school_name": "X School",
                "contact_name": "Y",
                "email": "y@x.test",
                "phone": "01000000000",
                "plan_key": key,
            },
            format="json",
        )
        assert resp.status_code == 400, (key, resp.data)
    assert DemoRequest.objects.count() == 0


# ---------- Convert flow ----------


def test_convert_creates_tenant_subscription_and_marks_converted(api_client):
    demo = _demo_with_plan()
    admin = _platform_admin()
    client = login_as(api_client, admin)

    resp = client.post("/api/v1/platform/tenants/", _convert_payload(demo), format="json")
    assert resp.status_code == 201, resp.data
    assert resp.data["plan_key"] == "pro"
    assert resp.data["subscription_status"] == "TRIALING"

    tenant = Tenant.objects.get(name=demo.school_name)
    assert tenant.contact_email == demo.email
    assert "500" in tenant.internal_notes

    sub = Subscription.objects.get(tenant=tenant)
    assert sub.plan.key == "pro"
    assert sub.status == Subscription.Status.TRIALING
    assert sub.trial_end is not None

    demo.refresh_from_db()
    assert demo.status == DemoRequest.Status.CONVERTED
    assert demo.converted_tenant == tenant
    assert demo.reviewed_by == admin
    assert demo.reviewed_at is not None

    owner = User.objects.get(email=demo.email)
    assert owner.role == "OWNER"
    assert owner.tenant == tenant


def test_convert_with_explicit_plan_overrides_requested_plan(api_client):
    demo = _demo_with_plan()
    client = login_as(api_client, _platform_admin())
    resp = client.post(
        "/api/v1/platform/tenants/",
        _convert_payload(demo, plan_key="starter", access_mode="PAID"),
        format="json",
    )
    assert resp.status_code == 201, resp.data
    sub = Subscription.objects.get(tenant__name=demo.school_name)
    assert sub.plan.key == "starter"
    assert sub.status == Subscription.Status.ACTIVE


def test_convert_without_any_plan_is_rejected(api_client):
    demo = _demo_with_plan(
        desired_plan=None,
        desired_plan_key="",
        desired_plan_name="",
        desired_price_monthly=None,
        desired_price_yearly=None,
        desired_currency="",
    )
    client = login_as(api_client, _platform_admin())
    resp = client.post("/api/v1/platform/tenants/", _convert_payload(demo), format="json")
    # No free/default plan: the owner must choose a plan explicitly.
    assert resp.status_code == 400, resp.data
    assert not Tenant.objects.exists()
    assert not Subscription.objects.exists()
    demo.refresh_from_db()
    assert demo.status == DemoRequest.Status.NEW


def test_cannot_convert_same_request_twice(api_client):
    demo = _demo_with_plan()
    client = login_as(api_client, _platform_admin())
    first = client.post("/api/v1/platform/tenants/", _convert_payload(demo), format="json")
    assert first.status_code == 201, first.data

    second = client.post(
        "/api/v1/platform/tenants/",
        _convert_payload(demo, owner_email="other@nile.test"),
        format="json",
    )
    assert second.status_code == 400
    assert Tenant.objects.count() == 1


def test_cannot_convert_declined_request(api_client):
    demo = _demo_with_plan(status=DemoRequest.Status.DECLINED, decline_reason="no fit")
    client = login_as(api_client, _platform_admin())
    resp = client.post("/api/v1/platform/tenants/", _convert_payload(demo), format="json")
    assert resp.status_code == 400
    assert not Tenant.objects.exists()


def test_convert_fails_cleanly_when_requested_plan_retired(api_client):
    demo = _demo_with_plan()
    Plan.objects.filter(key="pro").update(is_active=False)
    client = login_as(api_client, _platform_admin())
    resp = client.post("/api/v1/platform/tenants/", _convert_payload(demo), format="json")
    assert resp.status_code == 400
    assert not Tenant.objects.exists()
    demo.refresh_from_db()
    assert demo.status == DemoRequest.Status.NEW

    # Picking a replacement plan unblocks the same conversion.
    resp = client.post(
        "/api/v1/platform/tenants/",
        _convert_payload(demo, plan_key="starter"),
        format="json",
    )
    assert resp.status_code == 201, resp.data


def test_manual_tenant_creation_with_plan_key_subscribes(api_client):
    client = login_as(api_client, _platform_admin())
    resp = client.post(
        "/api/v1/platform/tenants/",
        {
            "tenant_name": "Manual School",
            "owner_email": "owner@manual.test",
            "owner_password": "StrongPass123!",
            "access_mode": "TRIAL_CUSTOM",
            "trial_days": 10,
            "plan_key": "starter",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.data
    assert resp.data["plan_key"] == "starter"
    assert Subscription.objects.get().plan.key == "starter"


# ---------- Decline / status guards ----------


def test_decline_stores_reason(api_client):
    demo = _demo_with_plan()
    client = login_as(api_client, _platform_admin())
    resp = client.post(
        f"/api/v1/platform/demo-requests/{demo.id}/update_status/",
        {"status": "DECLINED", "decline_reason": "خارج النطاق الحالي"},
        format="json",
    )
    assert resp.status_code == 200, resp.data
    assert resp.data["decline_reason"] == "خارج النطاق الحالي"
    demo.refresh_from_db()
    assert demo.status == DemoRequest.Status.DECLINED


def test_cannot_mark_converted_via_status_endpoint(api_client):
    demo = _demo_with_plan()
    client = login_as(api_client, _platform_admin())
    resp = client.post(
        f"/api/v1/platform/demo-requests/{demo.id}/update_status/",
        {"status": "CONVERTED"},
        format="json",
    )
    assert resp.status_code == 400
    demo.refresh_from_db()
    assert demo.status == DemoRequest.Status.NEW


def test_demo_list_shows_plan_price_and_supports_search(api_client):
    _demo_with_plan()
    _demo_with_plan(
        school_name="Other School",
        email="other@school.test",
        desired_plan=None,
        desired_plan_key="",
        desired_plan_name="",
    )
    client = login_as(api_client, _platform_admin())

    resp = client.get("/api/v1/platform/demo-requests/")
    assert resp.status_code == 200
    row = next(r for r in resp.data["results"] if r["school_name"].startswith("Nile"))
    assert row["desired_plan_key"] == "pro"
    assert Decimal(row["desired_price_monthly"]) == Plan.objects.get(key="pro").price_monthly
    assert row["num_students"] == 500

    resp = client.get("/api/v1/platform/demo-requests/", {"search": "ahmed@nile"})
    assert resp.data["count"] == 1
    resp = client.get("/api/v1/platform/demo-requests/", {"search": "Other"})
    assert resp.data["count"] == 1


# ---------- Permissions / tenant isolation ----------


@pytest.mark.parametrize("role", ["OWNER", "ADMIN", "TEACHER", "STUDENT"])
def test_tenant_users_cannot_convert_or_see_demo_requests(api_client, role):
    demo = _demo_with_plan()
    user = UserFactory(role=role)
    client = login_as(api_client, user)

    assert client.get("/api/v1/platform/demo-requests/").status_code == 403
    assert client.get(f"/api/v1/platform/demo-requests/{demo.id}/").status_code == 403
    resp = client.post("/api/v1/platform/tenants/", _convert_payload(demo), format="json")
    assert resp.status_code == 403
    resp = client.post(
        f"/api/v1/platform/demo-requests/{demo.id}/update_status/",
        {"status": "DECLINED"},
        format="json",
    )
    assert resp.status_code == 403
    demo.refresh_from_db()
    assert demo.status == DemoRequest.Status.NEW
    assert Tenant.objects.filter(name=demo.school_name).count() == 0


def test_anonymous_cannot_convert(api_client):
    demo = _demo_with_plan()
    resp = api_client.post("/api/v1/platform/tenants/", _convert_payload(demo), format="json")
    assert resp.status_code in (401, 403)
    assert not Tenant.objects.exists()
