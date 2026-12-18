from django.db import models

from apps.common.models import TenantScopedModel

# Defensive audience->roles map. Recipient rows are a snapshot, but a bad
# seed / legacy row must never widen an audience: every read path
# (announcements list AND bell notifications) re-checks the caller's
# CURRENT role against the announcement's audience.
AUDIENCE_ROLES = {
    "SCHOOL": ("OWNER", "ADMIN", "TEACHER", "STUDENT", "PARENT"),
    "STUDENTS": ("STUDENT",),
    "PARENTS": ("PARENT",),
    "TEACHERS": ("TEACHER",),
    "GROUP": ("STUDENT",),
    "GROUP_PARENTS": ("PARENT",),
    "GROUP_ALL": ("STUDENT", "PARENT"),
}


def audience_allows_role(audience, role):
    return role in AUDIENCE_ROLES.get(audience, ())


class Thread(TenantScopedModel):
    """A conversation between ONE teacher and ONE parent about ONE student."""

    teacher = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="teacher_threads"
    )
    parent = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="parent_threads"
    )
    student = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="student_threads"
    )
    last_message_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-last_message_at", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["tenant", "teacher", "parent", "student"], name="uniq_thread_participants"
            )
        ]


class Message(TenantScopedModel):
    thread = models.ForeignKey(Thread, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="sent_messages"
    )
    body = models.TextField(max_length=2000)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [models.Index(fields=["thread", "created_at"])]


class Announcement(TenantScopedModel):
    """Bulk announcement (broadcast) from OWNER/ADMIN/TEACHER.

    Recipients are snapshotted into AnnouncementRecipient rows at send time,
    so later enrollments/unenrollments never retroactively change who an
    announcement was addressed to, and read state is per recipient.
    """

    class Audience(models.TextChoices):
        SCHOOL = "SCHOOL", "كل المدرسة"
        STUDENTS = "STUDENTS", "كل الطلاب"
        PARENTS = "PARENTS", "كل أولياء الأمور"
        TEACHERS = "TEACHERS", "كل المعلمين"
        GROUP = "GROUP", "طلاب مجموعة"
        GROUP_PARENTS = "GROUP_PARENTS", "أولياء أمور مجموعة"
        GROUP_ALL = "GROUP_ALL", "طلاب وأولياء أمور مجموعة"

    sender = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="sent_announcements"
    )
    title = models.CharField(max_length=200)
    body = models.TextField(max_length=4000)
    audience = models.CharField(max_length=20, choices=Audience.choices)
    group = models.ForeignKey(
        "academics.Group",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="announcements",
    )
    recipient_count = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["tenant", "-created_at"])]


class AnnouncementRecipient(TenantScopedModel):
    announcement = models.ForeignKey(
        Announcement, on_delete=models.CASCADE, related_name="recipients"
    )
    user = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="announcements_received"
    )
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["announcement", "user"], name="uniq_announcement_recipient"
            )
        ]
        indexes = [models.Index(fields=["tenant", "user", "read_at"])]
