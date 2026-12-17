"""Cross-tenant leak sweep.

Creates data in tenant A, then calls every parameter-less GET route as
users of tenant B (every role). No primary key or e-mail that belongs to
tenant A may appear anywhere in any response, and no detail route may
return tenant A's objects by id.
"""

import pytest
from django.apps import apps

from .factories import (
    AssessmentFactory,
    EnrollmentFactory,
    TeacherAssignmentFactory,
    TenantFactory,
    UserFactory,
)
from .test_endpoint_auth_sweep import _concrete, _routes

pytestmark = pytest.mark.django_db


def _tenant_a_markers(tenant):
    markers = set()
    for model in apps.get_models():
        if model._meta.app_label not in {
            "academics",
            "accounts",
            "people",
            "content",
            "questions",
            "assessments",
            "exam_engine",
            "attendance",
            "notifications",
        }:
            continue
        if not any(f.name == "tenant" for f in model._meta.get_fields()):
            continue
        for obj in model._default_manager.filter(tenant=tenant):
            markers.add(str(obj.pk))
            email = getattr(obj, "email", None)
            if email:
                markers.add(email)
    return {m for m in markers if len(m) > 8}


def test_no_tenant_a_data_visible_to_tenant_b():
    tenant_a = TenantFactory()
    enr = EnrollmentFactory(tenant=tenant_a, group__grade__tenant=tenant_a)
    TeacherAssignmentFactory(tenant=tenant_a, course__tenant=tenant_a)
    AssessmentFactory(tenant=tenant_a)
    markers = _tenant_a_markers(tenant_a)
    assert len(markers) >= 5, "fixture produced too little tenant A data"

    # Positive control: the detector must fire for tenant A's own owner.
    from rest_framework.test import APIClient as _C

    owner_a = UserFactory(tenant=tenant_a, role="OWNER")
    ca = _C()
    ca.force_authenticate(owner_a)
    body = ca.get("/api/v1/users/").content.decode()
    assert any(m in body for m in markers), "leak detector cannot see tenant A data"

    tenant_b = TenantFactory()
    from rest_framework.test import APIClient

    leaks = []
    checked = 0
    for role in ("OWNER", "ADMIN", "TEACHER", "STUDENT"):
        user = UserFactory(tenant=tenant_b, role=role)
        client = APIClient()
        client.force_authenticate(user)
        for route, _ in _routes():
            path = _concrete(route)
            if "?P<format" in route or "(" in path:
                continue
            if not path.startswith("/api/") or "00000000-0000" in path:
                continue
            if path.endswith(("/logout/", "/export/")):
                continue
            r = client.get(path)
            checked += 1
            body = r.content.decode("utf-8", "ignore") if r.content else ""
            if r.status_code < 500 and any(m in body for m in markers):
                leaks.append((role, path))
        # Detail routes must not resolve tenant A's object ids either.
        for path in (
            f"/api/v1/users/{enr.student_id}/",
            f"/api/v1/groups/{enr.group_id}/",
            f"/api/v1/enrollments/{enr.id}/",
        ):
            r = client.get(path)
            assert r.status_code in (403, 404), (role, path, r.status_code)
    assert checked > 50
    assert not leaks, f"tenant A data visible to tenant B: {leaks[:10]}"
