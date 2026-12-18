"""Fix live demo parent-meeting announcement mislabeled SCHOOL.

Seed code creates it as PARENTS, but production demo data predates that
and carries audience=SCHOOL with recipient rows for every role, so the
defensive role re-check (correctly) lets students see it. Scope the
correction to the demo tenant + exact title, reclassify to PARENTS,
purge non-parent recipients and their announcement notifications.
"""

from django.db import migrations

TITLE = "اجتماع أولياء الأمور الشهري"


def fix(apps, schema_editor):
    Announcement = apps.get_model("messaging", "Announcement")
    Recipient = apps.get_model("messaging", "AnnouncementRecipient")
    Notification = apps.get_model("notifications", "Notification")
    for a in Announcement.objects.filter(
        tenant__slug="demo-noor", title=TITLE, audience="SCHOOL"
    ):
        bad_users = list(
            Recipient.objects.filter(announcement=a)
            .exclude(user__role="PARENT")
            .values_list("user_id", flat=True)
        )
        Recipient.objects.filter(announcement=a, user_id__in=bad_users).delete()
        Notification.objects.filter(
            type="ANNOUNCEMENT",
            link=f"/messages?announcement={a.id}",
            user_id__in=bad_users,
        ).delete()
        # Seeded bell notification has generic /messages link + title text.
        Notification.objects.filter(
            tenant_id=a.tenant_id, type="ANNOUNCEMENT",
            message__contains=TITLE, user_id__in=bad_users,
        ).delete()
        a.audience = "PARENTS"
        a.recipient_count = Recipient.objects.filter(announcement=a).count()
        a.save(update_fields=["audience", "recipient_count"])


class Migration(migrations.Migration):
    dependencies = [
        ("messaging", "0003_purge_audience_mismatched_recipients"),
        ("notifications", "0005_alter_notification_type_notificationpreference"),
    ]
    operations = [migrations.RunPython(fix, migrations.RunPython.noop)]
