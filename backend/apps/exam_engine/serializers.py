"""
Phase 9 Wave 9B — student-facing serializers.

QuestionForStudentSerializer MUST structurally omit correct-answer fields
(is_correct, accepted_answers, explanation, review_note). It does this by
declaring an explicit fields whitelist on a dedicated Serializer, not by
filtering a ModelSerializer — so a future field addition to the Question
model cannot accidentally leak.

Fix note (bug 8): `AttemptDetailSerializer.get_questions()` previously
used `Question.objects.filter(id__in=...)` — bypassing the tenant-scoped
manager. IDs come from the attempt's own question_order snapshot (so they
are safe by construction), but using `for_tenant` keeps the codebase
consistent: every read of a tenant-owned model goes through for_tenant.
"""

from decimal import Decimal

from rest_framework import serializers

from apps.assessments.models import AssessmentQuestion
from apps.questions.models import Question, QuestionOption

from .models import AttemptAnswer, AttemptEvent, ExamAttempt


def effective_points_map(assessment_id, question_ids=None):
    """{question_id: Decimal} honoring AssessmentQuestion.points_override.

    The override is what max_score / grading actually use, so every
    surface that DISPLAYS points (student exam page, teacher grading,
    preview, result) must show the same number — previously they showed
    Question.points, so an essay worth 4 in this exam displayed as 5
    while the total silently used 4 (lived exam journey, 2026-12-17).
    """
    links = AssessmentQuestion.objects.filter(assessment_id=assessment_id)
    if question_ids is not None:
        links = links.filter(question_id__in=question_ids)
    return {
        str(link.question_id): (
            link.points_override if link.points_override is not None else link.question.points
        )
        for link in links.select_related("question")
    }


def _correct_answer_text(question):
    """Correct answer for the post-submit review: the correct option's
    text for MCQ/TRUE_FALSE, the first accepted answer for
    SHORT_ANSWER (previously blank, so a wrong short answer taught the
    student nothing), "" for ESSAY."""
    if question.question_type == Question.QuestionType.SHORT_ANSWER:
        accepted = question.accepted_answers or []
        return str(accepted[0]) if accepted else ""
    return next((o.text for o in question.options.all() if o.is_correct), "")


def _snap(attempt, qid):
    snap = (getattr(attempt, "question_snapshot", None) or {}).get(str(qid))
    return snap if isinstance(snap, dict) else None


def _snap_correct_text(snap):
    if snap["question_type"] == Question.QuestionType.SHORT_ANSWER:
        accepted = snap.get("accepted_answers") or []
        return str(accepted[0]) if accepted else ""
    return next((o["text"] for o in snap.get("options", []) if o.get("is_correct")), "")


class OptionForStudentSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuestionOption
        fields = ["id", "text", "order"]
        read_only_fields = ["id", "text", "order"]


class QuestionForStudentSerializer(serializers.ModelSerializer):
    options = serializers.SerializerMethodField()
    # Effective points in THIS assessment (points_override honored when
    # the caller passes context["points_map"]); falls back to the bank
    # question's own points outside an assessment context.
    points = serializers.SerializerMethodField()

    class Meta:
        model = Question
        fields = ["id", "text", "question_type", "points", "options"]
        read_only_fields = fields

    def get_points(self, obj):
        points_map = self.context.get("points_map") or {}
        value = points_map.get(str(obj.id), obj.points)
        return f"{Decimal(str(value)):.2f}"

    def get_options(self, obj):
        attempt = self.context.get("attempt")
        ordered_ids = None
        if attempt is not None and attempt.option_order:
            ordered_ids = attempt.option_order.get(str(obj.id))

        options = list(obj.options.all())
        if ordered_ids:
            by_id = {str(o.id): o for o in options}
            ordered = [by_id[oid] for oid in ordered_ids if oid in by_id]
            seen = set(ordered_ids)
            ordered.extend(o for o in options if str(o.id) not in seen)
        else:
            ordered = options

        return OptionForStudentSerializer(ordered, many=True).data


class AttemptAnswerStateSerializer(serializers.ModelSerializer):
    class Meta:
        model = AttemptAnswer
        fields = ["question", "chosen_option", "text_answer"]
        read_only_fields = fields


class AttemptDetailSerializer(serializers.ModelSerializer):
    assessment_title = serializers.CharField(source="assessment.title", read_only=True)
    questions = serializers.SerializerMethodField()
    answers = serializers.SerializerMethodField()
    time_remaining_seconds = serializers.SerializerMethodField()
    tenant_policies = serializers.SerializerMethodField()

    class Meta:
        model = ExamAttempt
        fields = [
            "id",
            "assessment",
            "assessment_title",
            "attempt_number",
            "status",
            "started_at",
            "expires_at",
            "submitted_at",
            "max_score",
            "questions",
            "answers",
            "time_remaining_seconds",
            "tenant_policies",
        ]
        read_only_fields = fields

    def get_questions(self, obj):
        question_ids = obj.question_order or []
        if not question_ids:
            return []
        if obj.question_snapshot:
            rows = []
            for qid in question_ids:
                snap = _snap(obj, qid)
                if snap is None:
                    continue
                rows.append(
                    {
                        "id": str(qid),
                        "text": snap["text"],
                        "question_type": snap["question_type"],
                        "points": f"{Decimal(str(snap['points'])):.2f}",
                        # Whitelist: never is_correct from the snapshot.
                        "options": [
                            {"id": o["id"], "text": o["text"], "order": o.get("order", 0)}
                            for o in snap.get("options", [])
                        ],
                    }
                )
            return rows
        # FIX (bug 8): scope through for_tenant — consistency with the rest
        # of the codebase. Even though IDs come from the attempt snapshot,
        # every read of a tenant-owned model should go through the manager.
        by_id = {
            str(q.id): q
            for q in Question.objects.for_tenant(obj.tenant)
            .filter(id__in=question_ids)
            .prefetch_related("options")
        }
        ordered = [by_id[qid] for qid in question_ids if qid in by_id]
        return QuestionForStudentSerializer(
            ordered,
            many=True,
            context={
                "attempt": obj,
                "points_map": effective_points_map(obj.assessment_id, question_ids),
                **self.context,
            },
        ).data

    def get_answers(self, obj):
        policy = obj.tenant.get_policy("exam_policy")
        show = obj.status in (
            ExamAttempt.Status.SUBMITTED,
            ExamAttempt.Status.GRADED,
            ExamAttempt.Status.EXPIRED,
        ) and policy.get("show_correct_answers_after_submit", True)
        return {
            str(a.question_id): {
                "chosen_option": str(a.chosen_option_id) if a.chosen_option_id else None,
                "text_answer": a.text_answer or "",
                "is_correct": a.is_correct if show else None,
                "awarded_points": (
                    str(a.awarded_points) if (a.awarded_points is not None and show) else None
                ),
                "explanation": (
                    (_snap(obj, a.question_id) or {}).get(
                        "explanation", a.question.explanation
                    )
                    if show
                    else None
                ),
            }
            for a in obj.answers.all()
        }

    def get_tenant_policies(self, obj):
        policy = obj.tenant.get_policy("exam_policy")
        return {
            "force_fullscreen": policy.get("force_fullscreen", False),
            "auto_submit_after_tab_switches": policy.get("auto_submit_after_tab_switches", 0),
        }

    def get_time_remaining_seconds(self, obj):
        if obj.expires_at is None:
            return None
        from django.utils import timezone

        delta = (obj.expires_at - timezone.now()).total_seconds()
        return max(0, int(delta))


class AttemptResultSerializer(serializers.ModelSerializer):
    assessment_title = serializers.CharField(source="assessment.title", read_only=True)
    student = serializers.UUIDField(read_only=True)
    student_name = serializers.SerializerMethodField()
    student_email = serializers.EmailField(source="student.email", read_only=True)
    percentage = serializers.SerializerMethodField()
    is_passed = serializers.SerializerMethodField()
    grading_state = serializers.SerializerMethodField()
    answers = serializers.SerializerMethodField()
    tenant_policies = serializers.SerializerMethodField()
    # F-21 (Milestone 3, Batch 11): drives the Retry CTA on the results page.
    can_retry = serializers.SerializerMethodField()
    retry_reason = serializers.SerializerMethodField()

    class Meta:
        model = ExamAttempt
        fields = [
            "id",
            "assessment",
            "assessment_title",
            "student",
            "student_name",
            "student_email",
            "attempt_number",
            "status",
            "started_at",
            "submitted_at",
            "graded_at",
            "score",
            "max_score",
            "percentage",
            "is_passed",
            "grading_state",
            "tenant_policies",
            "answers",
            "can_retry",
            "retry_reason",
        ]
        read_only_fields = fields

    def get_student_name(self, obj) -> str:
        full = f"{obj.student.first_name} {obj.student.last_name}".strip()
        return full or obj.student.email

    def get_percentage(self, obj):
        from .result_state import result_percentage

        return result_percentage(obj)

    def get_is_passed(self, obj):
        from .result_state import result_is_passed

        return result_is_passed(obj)

    def get_grading_state(self, obj):
        from .result_state import grading_state

        return grading_state(obj)

    def get_tenant_policies(self, obj):
        policy = obj.tenant.get_policy("exam_policy")
        return {
            "show_correct_answers_after_submit": policy.get(
                "show_correct_answers_after_submit", True
            ),
        }

    def get_answers(self, obj):
        """Every question in the attempt, in exam order — including ones
        the student never answered. Previously only answered questions
        appeared (in arbitrary DB order), so a student who skipped 3 of
        5 questions saw a 2-question result and could not review what
        they missed (lived exam journey, 2026-12-17).

        Correct-answer reveal is gated on the attempt actually being
        submitted AND the tenant policy: this serializer is also used
        for staff attempt lists, and must never become a pre-submit
        answer key if a student-facing path ever reuses it.
        """
        policy = obj.tenant.get_policy("exam_policy")
        submitted = obj.status in (
            ExamAttempt.Status.SUBMITTED,
            ExamAttempt.Status.GRADED,
            ExamAttempt.Status.EXPIRED,
        )
        show = submitted and policy.get("show_correct_answers_after_submit", True)
        question_ids = [str(qid) for qid in (obj.question_order or [])]
        answers_by_qid = {
            str(a.question_id): a
            for a in obj.answers.all()
            .select_related("question", "chosen_option")
            .prefetch_related("question__options")
        }
        if not question_ids:
            question_ids = list(answers_by_qid)
        questions_by_id = {
            str(q.id): q
            for q in Question.objects.for_tenant(obj.tenant)
            .filter(id__in=question_ids)
            .prefetch_related("options")
        }
        points_map = effective_points_map(obj.assessment_id, question_ids)
        rows = []
        for qid in question_ids:
            question = questions_by_id.get(qid)
            if question is None:
                continue
            a = answers_by_qid.get(qid)
            snap = _snap(obj, qid)
            if a is None:
                # Never answered: scored 0 once submitted. An unanswered
                # essay is NOT pending manual grading (blank = 0), so it
                # must not read as "awaiting grading" here either.
                rows.append(
                    {
                        "question": qid,
                        "question_text": snap["text"] if snap else question.text,
                        "question_type": snap["question_type"] if snap else question.question_type,
                        "chosen_option": None,
                        "chosen_option_text": "",
                        "correct_option_text": (
                            (_snap_correct_text(snap) if snap else _correct_answer_text(question))
                            if show
                            else ""
                        ),
                        "text_answer": "",
                        "is_correct": False if submitted else None,
                        "awarded_points": "0.00" if submitted else None,
                        "max_points": f"{Decimal(str(snap['points'] if snap else points_map.get(qid, question.points))):.2f}",
                        "explanation": (snap.get("explanation", "") if snap else question.explanation) if show else None,
                    }
                )
                continue
            rows.append(
                {
                    "question": str(a.question_id),
                    "question_text": snap["text"] if snap else a.question.text,
                    "question_type": snap["question_type"] if snap else a.question.question_type,
                    "chosen_option": (str(a.chosen_option_id) if a.chosen_option_id else None),
                    "chosen_option_text": (
                        next(
                            (o["text"] for o in snap.get("options", []) if o["id"] == str(a.chosen_option_id)),
                            a.chosen_option.text if a.chosen_option_id else "",
                        )
                        if snap
                        else (a.chosen_option.text if a.chosen_option_id else "")
                    ),
                    # Only revealed after submit + when policy allows.
                    "correct_option_text": (
                        (_snap_correct_text(snap) if snap else _correct_answer_text(a.question))
                        if show
                        else ""
                    ),
                    "text_answer": a.text_answer or "",
                    "is_correct": a.is_correct if show else None,
                    # Partial-points leak fix: per-question awarded points
                    # reveal correctness even when answers are hidden.
                    "awarded_points": (
                        str(a.awarded_points)
                        if (a.awarded_points is not None and show)
                        else None
                    ),
                    "max_points": f"{Decimal(str(snap['points'] if snap else points_map.get(qid, a.question.points))):.2f}",
                    "explanation": (snap.get("explanation", "") if snap else a.question.explanation) if show else None,
                }
            )
        return rows

    # ---- F-21 additions (Milestone 3, Batch 11) ----

    def _retry_block_reason(self, obj) -> str | None:
        """Why a fresh attempt would be rejected right now, mirroring
        exam_engine.services.start_attempt. Previously this only checked
        allow_retakes / starts_at / ends_at / max_attempts, so the Retry
        button was offered for closed-window, late-entry-expired,
        unpublished, or already-in-progress exams and then 400'd on
        click."""
        from apps.assessments.models import Assessment
        from apps.assessments.services import resolve_effective_window

        assessment = obj.assessment
        tenant = obj.tenant
        if not tenant.get_policy("exam_policy").get("allow_retakes", True):
            return "المؤسسة لا تسمح بإعادة المحاولة لهذا النوع من الامتحانات."
        if assessment.status != Assessment.Status.PUBLISHED:
            return "هذا الامتحان غير متاح حاليًا."
        in_progress = (
            ExamAttempt.objects.for_tenant(tenant)
            .filter(
                student=obj.student,
                assessment=assessment,
                status=ExamAttempt.Status.IN_PROGRESS,
            )
            .exclude(id=obj.id)
            .exists()
        )
        if in_progress:
            return "لديك محاولة قيد التنفيذ على هذا الامتحان."
        consumed = (
            ExamAttempt.objects.for_tenant(tenant)
            .filter(
                student=obj.student,
                assessment=assessment,
                status__in=[
                    ExamAttempt.Status.IN_PROGRESS,
                    ExamAttempt.Status.SUBMITTED,
                    ExamAttempt.Status.GRADED,
                    ExamAttempt.Status.EXPIRED,
                ],
            )
            .count()
        )
        if assessment.max_attempts and consumed >= assessment.max_attempts:
            return "استخدمت كل محاولاتك لهذا الامتحان."
        window = resolve_effective_window(assessment, obj.student)
        if not window["can_start"]:
            return window["reason"] or "هذا الامتحان غير متاح حاليًا."
        return None

    def get_can_retry(self, obj) -> bool:
        return self._retry_block_reason(obj) is None

    def get_retry_reason(self, obj) -> str | None:
        """Explains WHY can_retry is False. None when can_retry=True."""
        return self._retry_block_reason(obj)


class SaveAnswerSerializer(serializers.Serializer):
    question = serializers.UUIDField()
    chosen_option = serializers.UUIDField(required=False, allow_null=True)
    text_answer = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=20000
    )


class EssayAnswerForGradingSerializer(serializers.ModelSerializer):
    question_text = serializers.SerializerMethodField()
    question_type = serializers.SerializerMethodField()

    def get_question_text(self, obj):
        snap = _snap(obj.attempt, obj.question_id)
        return snap["text"] if snap else obj.question.text

    def get_question_type(self, obj):
        snap = _snap(obj.attempt, obj.question_id)
        return snap["question_type"] if snap else obj.question.question_type
    # Effective max in THIS assessment (points_override honored) — the
    # grading UI caps its input at this value, and grade_essay_answer
    # clamps to the override, so showing Question.points here let a
    # teacher enter 5 for a 4-point essay and silently get 4.
    max_points = serializers.SerializerMethodField()

    class Meta:
        model = AttemptAnswer
        fields = [
            "question",
            "question_text",
            "question_type",
            "text_answer",
            "max_points",
            "awarded_points",
            "is_correct",
            "graded_at",
        ]
        read_only_fields = fields

    def get_max_points(self, obj):
        snap = _snap(obj.attempt, obj.question_id)
        if snap:
            return f"{Decimal(str(snap['points'])):.2f}"
        points_map = self.context.get("points_map") or {}
        value = points_map.get(str(obj.question_id))
        if value is None:
            value = effective_points_map(obj.attempt.assessment_id, [obj.question_id]).get(
                str(obj.question_id), obj.question.points
            )
        return f"{Decimal(str(value)):.2f}"


class GradeEssayInputSerializer(serializers.Serializer):
    question = serializers.UUIDField()
    awarded_points = serializers.DecimalField(
        max_digits=6, decimal_places=2, min_value=Decimal("0")
    )
    is_correct = serializers.BooleanField()


class AttemptEventSerializer(serializers.ModelSerializer):
    event_label = serializers.SerializerMethodField()

    class Meta:
        model = AttemptEvent
        fields = ["id", "event_type", "event_label", "metadata", "occurred_at"]
        read_only_fields = fields

    def get_event_label(self, obj) -> str:
        return {
            "TAB_HIDDEN": "خروج من نافذة الامتحان",
            "COPY_ATTEMPT": "محاولة نسخ",
            "PASTE_ATTEMPT": "محاولة لصق",
            "RIGHT_CLICK": "نقر بالزر الأيمن",
            "FULLSCREEN_EXIT": "الخروج من الشاشة الكاملة",
            "DEVTOOLS_OPEN": "فتح أدوات المطور",
        }.get(obj.event_type, obj.event_type)


class AttemptEventInputSerializer(serializers.Serializer):
    event_type = serializers.ChoiceField(
        choices=[
            "TAB_HIDDEN",
            "COPY_ATTEMPT",
            "PASTE_ATTEMPT",
            "RIGHT_CLICK",
            "FULLSCREEN_EXIT",
            "DEVTOOLS_OPEN",
        ]
    )
    metadata = serializers.DictField(required=False, default=dict)

    def validate_metadata(self, value):
        import json

        if len(value) > 20 or len(json.dumps(value, default=str)) > 4000:
            raise serializers.ValidationError("بيانات الحدث أكبر من المسموح.")
        return value
