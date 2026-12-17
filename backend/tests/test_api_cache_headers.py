import pytest

pytestmark = pytest.mark.django_db


def test_api_responses_are_not_cacheable(api_client):
    r = api_client.get("/api/v1/billing/plans/")
    assert r.status_code == 200
    assert r["Cache-Control"] == "no-store"


def test_non_api_paths_are_untouched(api_client):
    r = api_client.get("/health/")
    assert "no-store" not in r.get("Cache-Control", "")
