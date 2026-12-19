"""Platform email sending + at-rest encryption for stored secrets.

The platform owner configures SMTP from the dashboard (white-label
settings); the SMTP password is stored Fernet-encrypted with a key
derived from SECRET_KEY and is never returned by any API. The same
encrypt/decrypt helpers protect the TOTP secret (apps.accounts.
two_factor), so there is exactly one at-rest encryption scheme.

When owner SMTP is not configured, sending falls back to Django's
configured EMAIL_BACKEND (which production settings force to be real,
or explicitly disabled via locmem).
"""

import base64
import hashlib

from django.conf import settings
from django.core.mail import EmailMessage, get_connection


def _fernet():
    from cryptography.fernet import Fernet

    key = base64.urlsafe_b64encode(
        hashlib.sha256(settings.SECRET_KEY.encode()).digest()
    )
    return Fernet(key)


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode() if value else ""


def decrypt_secret(value: str) -> str:
    """Decrypt a stored secret; "" for empty or undecryptable values.

    Failing closed (empty) means a rotated SECRET_KEY or corrupted row
    disables the feature instead of leaking or guessing.
    """
    if not value:
        return ""
    try:
        return _fernet().decrypt(value.encode()).decode()
    except Exception:
        return ""


def _branding():
    try:
        from apps.platform_admin.models import PlatformBranding

        return PlatformBranding.load()
    except Exception:
        return None


def _owner_smtp_ready(branding) -> bool:
    return bool(
        branding
        and branding.smtp_enabled
        and branding.smtp_host
        and decrypt_secret(branding.smtp_password_encrypted)
    )


def email_disabled() -> bool:
    if _owner_smtp_ready(_branding()):
        return False
    return getattr(settings, "EMAIL_DISABLED", False)


def send_platform_mail(subject, message, recipient_list, fail_silently=False):
    recipients = [address for address in recipient_list if address]
    branding = _branding()
    if _owner_smtp_ready(branding):
        connection = get_connection(
            backend="django.core.mail.backends.smtp.EmailBackend",
            host=branding.smtp_host,
            port=branding.smtp_port,
            username=branding.smtp_username or None,
            password=decrypt_secret(branding.smtp_password_encrypted),
            use_tls=branding.smtp_use_tls,
            use_ssl=(branding.smtp_port == 465),
            timeout=15,
            fail_silently=fail_silently,
        )
        from_email = (
            branding.smtp_from_email
            or branding.contact_email
            or settings.DEFAULT_FROM_EMAIL
        )
        return EmailMessage(
            subject, message, from_email, recipients, connection=connection
        ).send(fail_silently=fail_silently)
    return EmailMessage(
        subject, message, settings.DEFAULT_FROM_EMAIL, recipients
    ).send(fail_silently=fail_silently)
