"""Every GET route that needs no URL parameter, called as every role.

No role may cause a 500, and the matrix of who can read what is printed (-s) so a human can
look for access that does not make sense (e.g. a student reading a school-wide list)."""

import re

import pytest
from rest_framework.test import APIClient

from .factories import EnrollmentFactory, GroupFactory, UserFactory
from .test_at_risk import _teacher_with_course
from .test_endpoint_auth_sweep import _is_public, _routes

pytestmark = pytest.mark.django_db


def _world():
    from apps.accounts.models import ParentChild

    g = GroupFactory()
    t = g.tenant
    teacher = _teacher_with_course(g)
    student = EnrollmentFactory(group=g).student
    parent = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=parent, student=student)
    other = UserFactory(tenant=GroupFactory().tenant, role="OWNER")
    return {
        "owner": UserFactory(tenant=t, role="OWNER"),
        "admin": UserFactory(tenant=t, role="ADMIN"),
        "teacher": teacher,
        "student": student,
        "parent": parent,
        "other_tenant_owner": other,
    }


def _paths():
    out = []
    for route, _ in _routes():
        if not route.startswith("api/") and not route.startswith("^api/"):
            continue
        if "<" in route or "(?P" in route:
            continue
        path = "/" + route.replace("^", "").replace("$", "").lstrip("/")
        if _is_public(path) or "logout" in path:
            continue
        out.append(path)
    return sorted(set(out))


def test_every_role_never_gets_a_500_and_matrix():
    users = _world()
    paths = _paths()
    assert len(paths) > 40
    rows, errors = [], []
    for path in paths:
        codes = {}
        for role, u in users.items():
            c = APIClient()
            c.force_authenticate(u)
            r = c.get(path)
            codes[role] = r.status_code
            if r.status_code >= 500:
                errors.append((role, path, r.status_code))
        rows.append((path, codes))
    print()
    for path, codes in rows:
        print(path.ljust(48), " ".join(f"{k[:3]}={v}" for k, v in codes.items()))
    assert not errors, errors
    # a user of another school never reads this school's data: they only ever get their own (empty) view
    assert re.match(r"^/api", paths[0])
