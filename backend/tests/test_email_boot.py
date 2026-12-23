"""Production must boot before SMTP is configured.

Email is owner-configured from the dashboard; a missing environment
password disables outbound email honestly instead of crashing the
platform. Complete dashboard SMTP works without any env password.
"""

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from django.core import mail

from apps.common.emailing import email_disabled, encrypt_secret, send_platform_mail

BACKEND_DIR = Path(__file__).resolve().parent.parent

PROD_ENV = {
    "DJANGO_SECRET_KEY": "x" * 64,
    "DJANGO_ALLOWED_HOSTS": "backend.example.com",
    "DB_NAME": "db",
    "DB_USER": "user",
    "DB_PASSWORD": "db-pass",
    "DB_HOST": "db.example.com",
    "FRONTEND_URL": "https://app.example.com",
    "CORS_ALLOWED_ORIGINS": "https://app.example.com",
    "CSRF_TRUSTED_ORIGINS": "https://app.example.com",
}


def _prod_email_state(extra_env):
    env = {**os.environ, **PROD_ENV, **extra_env}
    code = (
        "import json;"
        "from config.settings import prod;"
        "print(json.dumps({'disabled': prod.EMAIL_DISABLED,"
        " 'backend': prod.EMAIL_BACKEND,"
        " 'from': prod.DEFAULT_FROM_EMAIL}))"
    )
    result = subprocess.run(
        [sys.executable, "-c", code],
        cwd=BACKEND_DIR,
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout.strip().splitlines()[-1])


def test_prod_boots_with_partial_env_smtp_email_disabled():
    state = _prod_email_state(
        {
            "EMAIL_BACKEND": "django.core.mail.backends.smtp.EmailBackend",
            "EMAIL_HOST": "smtp.gmail.com",
            "EMAIL_HOST_USER": "owner@example.com",
            "EMAIL_HOST_PASSWORD": "",
        }
    )
    assert state["disabled"] is True
    assert state["backend"].endswith("locmem.EmailBackend")


def test_prod_boots_with_console_backend_email_disabled():
    state = _prod_email_state(
        {"EMAIL_BACKEND": "django.core.mail.backends.console.EmailBackend"}
    )
    assert state["disabled"] is True


def test_prod_complete_env_smtp_email_enabled():
    state = _prod_email_state(
        {
            "EMAIL_BACKEND": "django.core.mail.backends.smtp.EmailBackend",
            "EMAIL_HOST": "smtp.gmail.com",
            "EMAIL_HOST_USER": "owner@example.com",
            "EMAIL_HOST_PASSWORD": "app-password",
        }
    )
    assert state["disabled"] is False
    assert state["backend"].endswith("smtp.EmailBackend")
    # .local placeholder sender is replaced by the SMTP account address.
    assert state["from"] == "owner@example.com"


@pytest.mark.django_db
def test_send_returns_zero_when_email_disabled(settings):
    settings.EMAIL_DISABLED = True
    assert email_disabled() is True
    assert send_platform_mail("s", "m", ["a@example.com"]) == 0
    assert mail.outbox == []


@pytest.mark.django_db
def test_dashboard_smtp_works_without_env_password(settings, monkeypatch):
    from apps.platform_admin.models import PlatformBranding

    settings.EMAIL_DISABLED = True  # env SMTP incomplete in production
    branding = PlatformBranding.load()
    branding.smtp_enabled = True
    branding.smtp_host = "smtp.gmail.com"
    branding.smtp_username = "owner@example.com"
    branding.smtp_from_email = "owner@example.com"
    branding.smtp_password_encrypted = encrypt_secret("dashboard-app-password")
    branding.save()

    captured = {}

    class FakeConnection:
        pass

    def fake_get_connection(**kwargs):
        captured.update(kwargs)
        return FakeConnection()

    sent = {}

    class FakeEmail:
        def __init__(self, subject, message, from_email, recipients, connection=None):
            sent.update(
                subject=subject,
                from_email=from_email,
                recipients=recipients,
                connection=connection,
            )

        def attach_alternative(self, content, mimetype):
            sent["html"] = content

        def send(self, fail_silently=False):
            return 1

    monkeypatch.setattr("apps.common.emailing.get_connection", fake_get_connection)
    monkeypatch.setattr("apps.common.emailing.EmailMultiAlternatives", FakeEmail)

    assert email_disabled() is False
    assert send_platform_mail("s", "m", ["a@example.com"], html_message="<p>m</p>") == 1
    assert captured["host"] == "smtp.gmail.com"
    assert captured["username"] == "owner@example.com"
    assert captured["password"] == "dashboard-app-password"
    assert sent["from_email"] == "owner@example.com"
    assert sent["html"] == "<p>m</p>"
