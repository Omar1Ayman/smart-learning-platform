import pytest
from rest_framework.test import APIClient

from .conftest import enable_pro_features
from .factories import GradeFactory, UserFactory

pytestmark = pytest.mark.django_db


def _owner_client(t):
    o = UserFactory(tenant=t, role="OWNER")
    c = APIClient()
    c.force_authenticate(o)
    return c


def test_hidden_until_enabled_and_only_published_fields_leak():
    g = GradeFactory()
    t = g.tenant
    anon = APIClient()
    url = f"/api/v1/public/school/{t.slug}/"
    assert anon.get(url).status_code == 404  # off by default
    c = _owner_client(t)
    r = c.patch(
        "/api/v1/tenant/public-site/",
        {
            "enabled": True,
            "tagline": "مرحبا",
            "announcements": [{"title": "اجتماع", "detail": "الخميس"}],
        },
        format="json",
    )
    assert r.status_code == 200, r.data
    body = anon.get(url).json()
    assert body["tagline"] == "مرحبا" and body["announcements"][0]["title"] == "اجتماع"
    assert g.name in body["classes"]
    # nothing private
    assert not ({"settings", "internal_notes", "status", "id", "users"} & set(body))
    assert anon.get("/api/v1/public/school/nope/").status_code == 404


def test_suspended_school_is_not_public_and_students_cannot_edit():
    g = GradeFactory()
    t = g.tenant
    c = _owner_client(t)
    c.patch("/api/v1/tenant/public-site/", {"enabled": True}, format="json")
    s = APIClient()
    s.force_authenticate(UserFactory(tenant=t, role="STUDENT"))
    assert (
        s.patch("/api/v1/tenant/public-site/", {"enabled": False}, format="json").status_code == 403
    )
    t.status = "SUSPENDED"
    t.save()
    assert APIClient().get(f"/api/v1/public/school/{t.slug}/").status_code == 404


def test_colour_must_be_strict_hex_and_limits_enforced():
    t = GradeFactory().tenant
    enable_pro_features(t)
    c = _owner_client(t)
    bad = c.patch(
        "/api/v1/tenant/branding/", {"primary_color": "red;background:url(x)"}, format="json"
    )
    assert bad.status_code == 400
    ok = c.patch("/api/v1/tenant/branding/", {"primary_color": "#1A2B3C"}, format="json")
    assert ok.status_code == 200
    many = c.patch(
        "/api/v1/tenant/public-site/",
        {"announcements": [{"title": str(i)} for i in range(7)]},
        format="json",
    )
    assert many.status_code == 400
