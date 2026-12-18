"""Purge announcement bell notifications that leak across audiences.

Read paths now re-check audience defensively, but the rows themselves
must go: a parents-only announcement notification sitting in a student's
bell is a leak even if hidden. Also rewrite generic /messages links on
valid announcement notifications to the specific announcement, so a
click opens/highlights that announcement instead of landing dead on the
messages page. Re-runs the recipient purge in case demo data was
reseeded after 0003/0004, including the demo parent-meeting title.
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
MEETING_TITLE = "اجتماع أولياء الأمور الشهري"


def purge(apps, schema_editor):
    Announcement = apps.get_model("messaging", "Announcement")
    Recipient = apps.get_model("messaging", "AnnouncementRecipient")
    Notification = apps.get_model("notifications", "Notification")

    # Demo parent meeting mislabeled SCHOOL again (reseed): reclassify.
    for a in Announcement.objects.filter(
        tenant__slug="demo-noor", title=MEETING_TITLE, audience="SCHOOL"
    ):
        a.audience = "PARENTS"
        a.save(update_fields=["audience"])

    # Purge role-mismatched recipient rows.
    bad_ids = [
        r.id
        for r in Recipient.objects.select_related("announcement", "user").iterator()
        if r.user.role not in AUDIENCE_ROLES.get(r.announcement.audience, set())
    ]
    if bad_ids:
        Recipient.objects.filter(id__in=bad_ids).delete()

    valid = {
        (str(r.announcement_id), r.user_id)
        for r in Recipient.objects.all().iterator()
    }
    announcements = list(Announcement.objects.all().iterator())
    senders = {str(a.id): a.sender_id for a in announcements}
    by_tenant_title = {}
    for a in announcements:
        by_tenant_title.setdefault((a.tenant_id, a.title), []).append(a)

    delete_ids, rewrite = [], []
    for n in Notification.objects.filter(type="ANNOUNCEMENT").iterator():
        m = _LINK_RE.match(n.link or "")
        if m:
            ann_id = m.group(1).lower()
            if (ann_id, n.user_id) not in valid and senders.get(ann_id) != n.user_id:
                delete_ids.append(n.id)
            continue
        # Generic link: resolve by announcement title named in title/message.
        text = f"{n.title} {n.message}"
        named = [
            a
            for (tenant_id, title), rows in by_tenant_title.items()
            if tenant_id == n.tenant_id and title and title in text
            for a in rows
        ]
        if not named:
            continue
        good = [
            a for a in named
            if (str(a.id), n.user_id) in valid or a.sender_id == n.user_id
        ]
        if good:
            rewrite.append((n.id, f"/messages?announcement={good[0].id}"))
        else:
            delete_ids.append(n.id)
    if delete_ids:
        Notification.objects.filter(id__in=delete_ids).delete()
    for nid, link in rewrite:
        Notification.objects.filter(pk=nid).update(link=link)

    for a in Announcement.objects.all().iterator():
        count = Recipient.objects.filter(announcement=a).count()
        if a.recipient_count != count:
            Announcement.objects.filter(pk=a.pk).update(recipient_count=count)


class Migration(migrations.Migration):
    dependencies = [
        ("messaging", "0004_fix_demo_parent_meeting_audience"),
        ("notifications", "0005_alter_notification_type_notificationpreference"),
    ]

    operations = [migrations.RunPython(purge, migrations.RunPython.noop)]
