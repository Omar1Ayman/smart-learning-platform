"""Notification service. Every write goes through here so a future
Telegram/email side-effect is a one-line change, not a codebase-wide
search for `Notification.objects.create` calls.

H-5 FIX (Wave Zero): `notify_many` used to call `bulk_create` on the whole
list in one INSERT. A tenant with 5000+ students (common for a school
publishing a term-end exam) would generate a single INSERT with 5000 × 6
parameters = 30,000 params — dangerously close to PostgreSQL's
`max_query_parameters` of 65,535, and worse once columns grow. Now chunked
at 500 per INSERT, which keeps parameter count in a safe envelope and
avoids "packet too large" errors from the DB driver.
"""

from .models import Notification, NotificationPreference

# H-5: chunk size chosen to keep per-INSERT parameter count <3000 (500 rows ×
# 6 columns), well under PostgreSQL's 65535 parameter limit even if the
# Notification model grows a few fields later.
_BULK_CHUNK_SIZE = 500

# Fallback landing page per type, used when a caller/seed row has no link
# (or an unsafe one) so every bell item is clickable to somewhere real.
DEFAULT_LINKS = {
    "EXAM_PUBLISHED": "/assessments",
    "EXAM_SUBMITTED": "/assessments",
    "EXAM_GRADED": "/assessments",
    "EXAM_REOPENED": "/assessments",
    "QUESTION_APPROVED": "/questions",
    "QUESTION_REJECTED": "/questions",
    "QUESTION_PENDING": "/questions",
    "ENROLLMENT_CREATED": "/dashboard",
    "SYSTEM": "/notifications",
    "ABSENCE_ALERT": "/my-attendance",
    "ANNOUNCEMENT": "/messages",
    "HOMEWORK_NEW": "/homework",
    "HOMEWORK_GRADED": "/homework",
    "FEE_DUE": "/fees",
    "ADMISSION_UPDATE": "/admissions",
}


def safe_link(link: str, notif_type: str = "") -> str:
    """Only same-site absolute paths survive; anything else (empty,
    protocol-relative //host, external URL, javascript:) falls back to
    the type's landing page."""
    link = (link or "").strip()
    if link.startswith("/") and not link.startswith("//") and "\\" not in link:
        return link[:500]
    return DEFAULT_LINKS.get(str(notif_type), "/notifications")


def _wants(user, notif_type: str) -> bool:
    pref = NotificationPreference.objects.filter(user=user).first()
    if pref is None:
        return True
    return pref.in_app and notif_type not in (pref.muted_types or [])


def notify(user, notif_type: str, title: str, message: str = "", link: str = ""):
    """Create one notification for one user (unless they muted it).
    Safe to call from any trigger."""
    if not _wants(user, notif_type):
        return None
    n = Notification.objects.create(
        user=user,
        tenant_id=user.tenant_id,
        type=notif_type,
        title=str(title)[:255],
        message=str(message)[:2000],
        link=safe_link(link, notif_type),
    )
    _maybe_telegram(user, title, message, link)
    return n


def notify_many(users, notif_type: str, title: str, message: str = "", link: str = ""):
    """Bulk create for many users, chunked for database safety.

    Safe for 5000+ students — each chunk is a single INSERT, and chunks
    are processed sequentially so a mid-flight failure leaves only the
    already-inserted chunks behind (acceptable for notifications, which
    are inherently best-effort delivery).
    """
    users = list(users)
    prefs = {
        p.user_id: p
        for p in NotificationPreference.objects.filter(user__in=users)
    }
    users = [
        u for u in users
        if u.id not in prefs
        or (prefs[u.id].in_app and notif_type not in (prefs[u.id].muted_types or []))
    ]
    if not users:
        return

    for start in range(0, len(users), _BULK_CHUNK_SIZE):
        chunk = users[start : start + _BULK_CHUNK_SIZE]
        notifications = [
            Notification(
                user=u,
                tenant_id=u.tenant_id,
                type=notif_type,
                title=str(title)[:255],
                message=str(message)[:2000],
                link=safe_link(link, notif_type),
            )
            for u in chunk
        ]
        Notification.objects.bulk_create(notifications)
        for u in chunk:
            _maybe_telegram(u, title, message, link)


def _maybe_telegram(user, title: str, message: str, link: str):
    """Wave 30C hook — implemented when the Telegram bot lands.

    Deliberately a no-op today so callers don't have to care whether
    Telegram is wired up yet. When it is, only this function changes.
    """
    # from .telegram import send_async
    # if user.telegram_chat_id:
    #     send_async(user.telegram_chat_id, f"{title}\n{message}")
    return
