"""Platform email sending + at-rest encryption for stored secrets.

The platform owner configures SMTP from the dashboard (white-label
settings); the SMTP password is stored Fernet-encrypted with a key
derived from SECRET_KEY and is never returned by any API. The same
encrypt/decrypt helpers protect the TOTP secret (apps.accounts.
two_factor), so there is exactly one at-rest encryption scheme.

When owner SMTP is not configured, sending falls back to a complete
environment SMTP/backend configuration. If neither source is complete,
production settings set EMAIL_DISABLED and sending returns 0 honestly
instead of crashing at boot or pretending delivery happened. Dashboard
SMTP therefore works without any environment password.
"""

import base64
import hashlib

from django.conf import settings
from django.core.mail import EmailMultiAlternatives, get_connection


def _legacy_key():
    return base64.urlsafe_b64encode(
        hashlib.sha256(settings.SECRET_KEY.encode()).digest()
    )


def _fernet():
    """At-rest encryption, separated from the JWT/Django SECRET_KEY.

    When SECRET_ENCRYPTION_KEY is set (any high-entropy string; hashed
    to a Fernet key), new values encrypt under it, while decryption
    still accepts the legacy SECRET_KEY-derived key via MultiFernet —
    so existing SMTP/TOTP ciphertext keeps working and re-encrypts
    under the dedicated key on next save. Rotating SECRET_KEY then no
    longer destroys stored secrets, and vice versa. Without the env
    var, behavior is exactly the legacy scheme.
    """
    from cryptography.fernet import Fernet, MultiFernet

    dedicated = getattr(settings, "SECRET_ENCRYPTION_KEY", "") or ""
    if dedicated:
        primary = Fernet(
            base64.urlsafe_b64encode(hashlib.sha256(dedicated.encode()).digest())
        )
        return MultiFernet([primary, Fernet(_legacy_key())])
    return Fernet(_legacy_key())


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
        and branding.smtp_username
        and (branding.smtp_from_email or branding.contact_email)
        and decrypt_secret(branding.smtp_password_encrypted)
    )


def email_disabled() -> bool:
    if _owner_smtp_ready(_branding()):
        return False
    return getattr(settings, "EMAIL_DISABLED", False)


def send_platform_mail(
    subject, message, recipient_list, fail_silently=False, html_message=None
):
    recipients = [address for address in recipient_list if address]
    if not recipients:
        return 0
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
        from_email = branding.smtp_from_email or branding.contact_email
        email = EmailMultiAlternatives(
            subject, message, from_email, recipients, connection=connection
        )
    elif getattr(settings, "EMAIL_DISABLED", False):
        return 0
    else:
        email = EmailMultiAlternatives(
            subject, message, settings.DEFAULT_FROM_EMAIL, recipients
        )
    if html_message:
        email.attach_alternative(html_message, "text/html")
    return email.send(fail_silently=fail_silently)
