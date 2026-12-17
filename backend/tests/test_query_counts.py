"""List endpoints must not issue per-row queries (N+1 guard)."""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from .factories import EnrollmentFactory, UserFactory

pytestmark = pytest.mark.django_db


def _count(client, path):
    with CaptureQueriesContext(connection) as q:
        r = client.get(path)
    assert r.status_code == 200
    return len(q)


@pytest.mark.parametrize("path", ["/api/v1/enrollments/", "/api/v1/assessments/"])
def test_list_query_count_does_not_grow_with_rows(path):
    first = EnrollmentFactory()
    tenant = first.tenant
    owner = UserFactory(tenant=tenant, role="OWNER")
    client = APIClient()
    client.force_authenticate(owner)

    client.get(path)  # warm caches (content types, policies)
    small = _count(client, path)
    for _ in range(6):
        EnrollmentFactory(
            tenant=tenant,
            group__grade=first.group.grade,
            group__academic_year=first.group.academic_year,
        )
    large = _count(client, path)
    assert large <= small, f"{path}: {small} queries for 1 row, {large} for 7"
