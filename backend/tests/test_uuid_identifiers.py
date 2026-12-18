"""UUID identifier audit regression tests.

Every domain model uses a UUID primary key, so sequential/numeric ids
must never resolve to an object: a numeric (or otherwise malformed) id
in a URL is a 404, exactly like a random UUID that does not exist.
This keeps enumeration probes indistinguishable from "not found" and
prevents Django ValidationError (400/500) leaking from UUID lookups.
"""

import uuid

import pytest
from django.apps import apps
from django.db import models

from .conftest import login_as
from .factories import GroupFactory, TenantFactory, UserFactory

pytestmark = pytest.mark.django_db

# The only non-UUID PK among our own apps: a singleton settings row
# (pk is always 1) that is never serialized or addressed by id in any
# URL/API (PlatformBrandingSerializer has no id field; the endpoint is
# the singleton /platform/branding/).
NON_UUID_PK_ALLOWLIST = {"platform_admin.PlatformBranding"}


def test_all_domain_models_use_uuid_primary_keys():
    offenders = []
    for model in apps.get_models():
        if model._meta.app_label not in {
            "tenants", "accounts", "academics", "people", "content",
            "questions", "assessments", "audit", "exam_engine",
            "platform_admin", "billing", "notifications", "timetable",
            "messaging", "fees", "attendance",
        }:
            continue
        if model._meta.label in NON_UUID_PK_ALLOWLIST:
            continue
        if not isinstance(model._meta.pk, models.UUIDField):
            offenders.append(
                f"{model._meta.label}: {model._meta.pk.__class__.__name__}"
            )
    assert offenders == []


@pytest.fixture
def owner_client(api_client):
    tenant = TenantFactory()
    owner = UserFactory(tenant=tenant, role="OWNER")
    return login_as(api_client, owner), tenant, owner


# Detail routes backed by DRF routers (pk lookup) across resource types.
ROUTER_DETAIL_PATHS = [
    "/api/v1/groups/{pk}/",
    "/api/v1/grades/{pk}/",
    "/api/v1/courses/{pk}/",
    "/api/v1/users/{pk}/",
    "/api/v1/assessments/{pk}/",
    "/api/v1/attempts/{pk}/",
    "/api/v1/question-banks/{pk}/",
    "/api/v1/questions/{pk}/",
    "/api/v1/content/{pk}/",
    "/api/v1/enrollments/{pk}/",
    "/api/v1/notifications/{pk}/",
    "/api/v1/timetable/{pk}/",
    "/api/v1/audit-logs/{pk}/",
]


@pytest.mark.parametrize("template", ROUTER_DETAIL_PATHS)
@pytest.mark.parametrize("bad_pk", ["1", "2", "12345", "not-a-uuid"])
def test_numeric_or_malformed_pk_is_404(owner_client, template, bad_pk):
    client, _tenant, _owner = owner_client
    resp = client.get(template.format(pk=bad_pk))
    assert resp.status_code == 404, (template, bad_pk, resp.status_code)


@pytest.mark.parametrize("template", ROUTER_DETAIL_PATHS)
def test_random_uuid_pk_is_404(owner_client, template):
    client, _tenant, _owner = owner_client
    resp = client.get(template.format(pk=uuid.uuid4()))
    assert resp.status_code == 404, (template, resp.status_code)


def test_real_uuid_still_resolves_and_cross_tenant_uuid_is_404(
    owner_client, api_client
):
    client, tenant, _owner = owner_client
    group = GroupFactory(tenant=tenant)
    assert client.get(f"/api/v1/groups/{group.id}/").status_code == 200

    other_tenant = TenantFactory()
    other_owner = UserFactory(tenant=other_tenant, role="OWNER")
    other_client = login_as(api_client, other_owner)
    # UUID is not authorization: knowing the real UUID of another
    # tenant's object still yields 404 (tenant-scoped queryset).
    assert other_client.get(f"/api/v1/groups/{group.id}/").status_code == 404


def test_bulk_delete_with_numeric_ids_does_not_500(owner_client):
    client, _tenant, _owner = owner_client
    resp = client.post(
        "/api/v1/groups/bulk_delete/", {"ids": ["1", "2"]}, format="json"
    )
    assert resp.status_code in (200, 400), resp.status_code
    assert resp.status_code != 500


def test_notifications_bulk_delete_with_numeric_ids_does_not_500(owner_client):
    client, _tenant, _owner = owner_client
    resp = client.post(
        "/api/v1/notifications/bulk_delete/", {"ids": ["1"]}, format="json"
    )
    assert resp.status_code in (200, 400), resp.status_code


def test_numeric_detail_action_is_404(owner_client):
    # Custom detail actions run YearAwareViewSet.initial() before
    # get_object(); a numeric pk must 404 at routing, not raise
    # Django ValidationError from a UUIDField filter.
    client, _tenant, _owner = owner_client
    resp = client.post("/api/v1/groups/1/detail/", {}, format="json")
    assert resp.status_code == 404, resp.status_code
    resp = client.get("/api/v1/groups/1/detail/")
    assert resp.status_code == 404, resp.status_code


def test_numeric_query_param_id_does_not_500(owner_client):
    client, _tenant, _owner = owner_client
    resp = client.get("/api/v1/groups/?academic_year=1")
    assert resp.status_code != 500, resp.status_code


@pytest.mark.parametrize(
    "template",
    [
        "/api/v1/platform/tenants/{pk}/",
        "/api/v1/platform/users/{pk}/",
        "/api/v1/platform/audit/{pk}/",
        "/api/v1/platform/billing/plans/{pk}/",
        "/api/v1/platform/demo-requests/{pk}/",
        "/api/v1/platform/billing/tenants/{pk}/",
    ],
)
def test_platform_numeric_pk_is_404(api_client, template):
    from apps.accounts.models import User

    from .factories import DEFAULT_TEST_PASSWORD

    admin = User.objects.create_user(
        email="uuid-audit@platform.test",
        password=DEFAULT_TEST_PASSWORD,
        is_platform_admin=True,
    )
    client = login_as(api_client, admin)
    assert client.get(template.format(pk="1")).status_code == 404
    assert client.get(template.format(pk=uuid.uuid4())).status_code == 404
