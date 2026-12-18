"""Every API route must reject anonymous callers unless it is on the allowlist.

Walks the URL resolver, so a newly added view that forgets
permission_classes (or sets AllowAny by mistake) fails this test.
"""

import re

import pytest
from django.urls import URLPattern, URLResolver, get_resolver

pytestmark = pytest.mark.django_db

# Routes that are public on purpose.
PUBLIC = {
    "health",
    "auth/login",
    "auth/login/2fa",
    "auth/refresh",
    "auth/signup",
    "auth/password-reset",
    "auth/password-reset/confirm",
    "billing/plans",
    "demo-requests",
    "public/school/<slug>",
}

# Routes public for GET only (white-label branding for the landing
# page); writes on the same path must still reject anonymous callers.
PUBLIC_GET_ONLY = {
    "platform/branding",
}


def _routes(patterns=None, prefix=""):
    patterns = patterns if patterns is not None else get_resolver().url_patterns
    for p in patterns:
        route = prefix + str(p.pattern)
        if isinstance(p, URLResolver):
            yield from _routes(p.url_patterns, route)
        elif isinstance(p, URLPattern):
            yield route, p


def _concrete(route):
    route = route.replace("^", "").replace("$", "").replace("\\.", ".")
    route = re.sub(r"\(\?P<\w+>[^)]*\)", "00000000-0000-0000-0000-000000000000", route)
    route = re.sub(r"<(?:\w+:)?\w+>", "00000000-0000-0000-0000-000000000000", route)
    return "/" + route.lstrip("/")


def _is_public(path):
    norm = path.replace("/api/v1/", "").strip("/")
    return norm in PUBLIC or path.startswith(("/admin", "/static", "/media", "/health"))


def test_all_api_routes_require_authentication(api_client):
    checked = 0
    leaks = []
    for route, _ in _routes():
        path = _concrete(route)
        if "(?P<format>" in route or "?P<format" in path:
            continue
        if not path.startswith("/api/") or _is_public(path):
            continue
        for method in ("get", "post", "patch", "delete"):
            if method == "get" and path.replace("/api/v1/", "").strip("/") in PUBLIC_GET_ONLY:
                continue
            r = getattr(api_client, method)(path, {}, format="json")
            checked += 1
            if r.status_code not in (401, 403, 404, 405, 429):
                leaks.append((method.upper(), path, r.status_code))
    assert checked > 100
    assert not leaks, f"routes reachable anonymously: {leaks[:15]}"
