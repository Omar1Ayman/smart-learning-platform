"""Phase-2 school operations: homework cycle, admissions, AI teacher drafts.

All rows are tenant-scoped with UUID ids (TenantScopedModel). AI drafts are
never auto-published: they sit in a human review queue and, when approved,
enter the question bank as PENDING questions for the existing admin review.
"""

import secrets

from django.db import models

from apps.common.models import TenantScopedModel


def _tracking_code() -> str:
    return f"ADM-{secrets.token_hex(6).upper()}"


class Homework(TenantScopedModel):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "مسودة"
        PUBLISHED = "PUBLISHED", "منشور"
        CLOSED = "CLOSED", "مغلق"
        # Deleted by staff while submissions exist: hidden from every
        # list/detail, submissions retained for records. Distinct from
        # CLOSED (still visible, just not accepting submissions).
        ARCHIVED = "ARCHIVED", "محذوف (مؤرشف)"

    group = models.ForeignKey(
        "academics.Group", on_delete=models.CASCADE, related_name="homework"
    )
    subject = models.ForeignKey(
        "academics.Subject", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="homework",
    )
    course = models.ForeignKey(
        "academics.Course", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="homework",
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    due_at = models.DateTimeField()
    max_score = models.DecimalField(max_digits=6, decimal_places=2, default=10)
    allow_late = models.BooleanField(default=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PUBLISHED)
    created_by = models.ForeignKey(
        "accounts.User", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="homework_created",
    )

    class Meta:
        # Newest first everywhere; due_at stays on the row for display.
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["tenant", "group", "due_at"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(max_score__gt=0), name="hw_max_score_positive")
        ]


class HomeworkSubmission(TenantScopedModel):
    class Status(models.TextChoices):
        SUBMITTED = "SUBMITTED", "تم التسليم"
        LATE = "LATE", "تم التسليم متأخرًا"
        GRADED = "GRADED", "تم التصحيح"
        RETURNED = "RETURNED", "أُعيد للطالب"

    homework = models.ForeignKey(Homework, on_delete=models.CASCADE, related_name="submissions")
    student = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="homework_submissions"
    )
    text = models.TextField(blank=True, default="")
    attachment_url = models.URLField(blank=True, default="")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.SUBMITTED)
    submitted_at = models.DateTimeField(auto_now_add=True)
    score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    feedback = models.TextField(blank=True, default="")
    graded_by = models.ForeignKey(
        "accounts.User", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="+",
    )
    graded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-submitted_at"]
        constraints = [
            models.UniqueConstraint(fields=["homework", "student"], name="uniq_hw_submission")
        ]


class AdmissionApplication(TenantScopedModel):
    class Status(models.TextChoices):
        NEW = "NEW", "جديد"
        UNDER_REVIEW = "UNDER_REVIEW", "قيد المراجعة"
        NEEDS_INFO = "NEEDS_INFO", "يحتاج استكمالًا"
        ACCEPTED = "ACCEPTED", "مقبول"
        REJECTED = "REJECTED", "مرفوض"
        WAITLIST = "WAITLIST", "قائمة انتظار"
        # Archived by admin after rejection: hidden from the admin list
        # and public tracking, row retained for audit.
        ARCHIVED = "ARCHIVED", "مؤرشف"

    student_name = models.CharField(max_length=200)
    guardian_name = models.CharField(max_length=200)
    guardian_phone = models.CharField(max_length=30)
    guardian_email = models.EmailField(blank=True, default="")
    desired_grade = models.ForeignKey(
        "academics.Grade", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="admission_applications",
    )
    desired_group = models.ForeignKey(
        "academics.Group", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="admission_applications",
    )
    notes = models.TextField(blank=True, default="")
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.NEW)
    admin_notes = models.TextField(blank=True, default="")
    tracking_code = models.CharField(max_length=20, unique=True, default=_tracking_code)
    reviewed_by = models.ForeignKey(
        "accounts.User", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="+",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    converted_student = models.ForeignKey(
        "accounts.User", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="+",
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["tenant", "status", "-created_at"])]


class AIGenerationJob(TenantScopedModel):
    """One AI-assistant run. `draft_questions` is a JSON list awaiting human
    review; nothing here is visible to students and nothing auto-publishes."""

    class Status(models.TextChoices):
        PENDING_REVIEW = "PENDING_REVIEW", "بانتظار المراجعة"
        APPROVED = "APPROVED", "اعتُمد وأُرسل لبنك الأسئلة"
        REJECTED = "REJECTED", "مرفوض"

    class Mode(models.TextChoices):
        LOCAL_TRIAL = "LOCAL_TRIAL", "وضع تجريبي محلي (بدون مزود خارجي)"

    requested_by = models.ForeignKey(
        "accounts.User", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="ai_jobs",
    )
    lesson = models.ForeignKey(
        "academics.Lesson", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="ai_jobs",
    )
    source_title = models.CharField(max_length=255, blank=True, default="")
    # Teacher-chosen lesson text only. Never student personal data.
    source_text = models.TextField()
    mode = models.CharField(max_length=15, choices=Mode.choices, default=Mode.LOCAL_TRIAL)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PENDING_REVIEW)
    draft_questions = models.JSONField(default=list, blank=True)
    review_note = models.TextField(blank=True, default="")
    reviewed_by = models.ForeignKey(
        "accounts.User", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="+",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_question_ids = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["tenant", "-created_at"])]
