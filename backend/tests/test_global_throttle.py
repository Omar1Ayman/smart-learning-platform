"""The global per-user ceiling is active (scoped limits are tested elsewhere)."""

import pytest
from rest_framework.test import APIClient
from rest_framework.throttling import UserRateThrottle

from .factories import UserFactory

pytestmark = pytest.mark.django_db


def test_user_gets_429_after_ceiling(monkeypatch):
    monkeypatch.setattr(UserRateThrottle, "THROTTLE_RATES", {"user": "5/min"})
    user = UserFactory(role="TEACHER")
    c = APIClient()
    c.force_authenticate(user)
    codes = [c.get("/api/v1/auth/me/").status_code for _ in range(8)]
    assert 429 in codes
    assert codes[0] != 429
