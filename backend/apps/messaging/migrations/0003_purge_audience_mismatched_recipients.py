"""Purge announcement recipients whose role does not match the audience.

A bad seed/legacy snapshot could address e.g. a PARENTS announcement to
students. Reads now re-check role defensively; this migration removes
the mismatched rows (and their bell notifications) and fixes counts.
"""

import re

from django.db import migrations

AUDIENCE_ROLES = {
    "SCHOOL": {"OWNER", "ADMIN", "TEACHER", "STUDENT", "PARENT"},
    "STUDENTS": {"STUDENT"},
    "PARENTS": {"PARENT"},
    "TEACHERS": {"TEACHER"},
    "GROUP": {"STUDENT"},
    "GROUP_PARENTS": {"PARENT"},
    "GROUP_ALL": {"STUDENT", "PARENT"},
}
_LINK_RE = re.compile(r"^/messages\?announcement=([0-9a-fA-F-]{36})$")


def purge(apps, schema_editor):
    Announcement = apps.get_model("messaging", "Announcement")
    Recipient = apps.get_model("messaging", "AnnouncementRecipient")
    Notification = apps.get_model("notifications", "Notification")

    bad_ids = [
        r.id
        for r in Recipient.objects.select_related("announcement", "user").iterator()
        if r.user.role not in AUDIENCE_ROLES.get(r.announcement.audience, set())
    ]
    if bad_ids:
        Recipient.objects.filter(id__in=bad_ids).delete()

    # Bell notifications pointing at an announcement the user is not a
    # (role-valid) recipient of — and did not send — are leaks too.
    valid = {
        (str(r.announcement_id), r.user_id)
        for r in Recipient.objects.all().iterator()
    }
    senders = {str(a.id): a.sender_id for a in Announcement.objects.all().iterator()}
    bad_notifs = []
    for n in Notification.objects.filter(type="ANNOUNCEMENT").iterator():
        m = _LINK_RE.match(n.link or "")
        if not m:
            continue
        ann_id = m.group(1).lower()
        if (ann_id, n.user_id) not in valid and senders.get(ann_id) != n.user_id:
            bad_notifs.append(n.id)
    if bad_notifs:
        Notification.objects.filter(id__in=bad_notifs).delete()

    for a in Announcement.objects.all().iterator():
        count = Recipient.objects.filter(announcement=a).count()
        if a.recipient_count != count:
            Announcement.objects.filter(pk=a.pk).update(recipient_count=count)


class Migration(migrations.Migration):
    dependencies = [
        ("messaging", "0002_announcement_announcementrecipient_and_more"),
        ("notifications", "0005_alter_notification_type_notificationpreference"),
    ]

    operations = [migrations.RunPython(purge, migrations.RunPython.noop)]
