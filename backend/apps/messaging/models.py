from django.db import models

from apps.common.models import TenantScopedModel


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
