"""Settings serializers — validating nested JSON policy structures."""

from rest_framework import serializers


class StrictSerializer(serializers.Serializer):
    """Reject unknown keys instead of silently reporting success."""

    def to_internal_value(self, data):
        if isinstance(data, dict):
            unknown = set(data) - set(self.fields)
            if unknown:
                raise serializers.ValidationError(
                    {key: "إعداد غير معروف." for key in sorted(unknown)}
                )
        return super().to_internal_value(data)


class GeneralPolicySerializer(StrictSerializer):
    timezone = serializers.CharField(max_length=64, default="Africa/Cairo")

    def validate_timezone(self, value):
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

        value = (value or "").strip()
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError):
            raise serializers.ValidationError(
                "منطقة زمنية غير صالحة. اكتب اسمًا مثل Africa/Cairo أو Asia/Riyadh."
            )
        return value


class ExamPolicySerializer(StrictSerializer):
    allow_retakes = serializers.BooleanField(default=True)
    max_attempts_default = serializers.IntegerField(min_value=1, max_value=20, default=2)
    force_fullscreen = serializers.BooleanField(default=False)
    auto_submit_after_tab_switches = serializers.IntegerField(min_value=0, max_value=20, default=0)
    show_correct_answers_after_submit = serializers.BooleanField(default=True)
    teachers_can_self_publish = serializers.BooleanField(default=False)
    shuffle_questions_default = serializers.BooleanField(default=False)
    shuffle_options_default = serializers.BooleanField(default=False)


class QuestionPolicySerializer(StrictSerializer):
    require_review = serializers.BooleanField(default=True)
    owners_can_self_approve = serializers.BooleanField(default=True)


class ContentPolicySerializer(StrictSerializer):
    teachers_can_edit_others_content = serializers.BooleanField(default=False)
    max_file_size_mb = serializers.IntegerField(min_value=1, max_value=500, default=50)


class NotificationPolicySerializer(StrictSerializer):
    email_on_exam_publish = serializers.BooleanField(default=True)
    email_on_result = serializers.BooleanField(default=True)


class PermissionsSerializer(StrictSerializer):
    """Wave 35 — Granular permission toggles per role."""

    # Teacher
    teachers_can_create_assessments = serializers.BooleanField(default=True)
    teachers_can_delete_own_assessments = serializers.BooleanField(default=True)
    teachers_can_view_all_student_results = serializers.BooleanField(default=False)
    teachers_can_create_questions = serializers.BooleanField(default=True)
    teachers_can_mark_attendance = serializers.BooleanField(default=True)
    teachers_can_import_students = serializers.BooleanField(default=False)
    teachers_can_export_data = serializers.BooleanField(default=False)
    teachers_can_manage_own_content = serializers.BooleanField(default=True)
    teachers_can_publish_content_directly = serializers.BooleanField(default=False)
    teachers_can_delete_others_content = serializers.BooleanField(default=False)

    # Admin
    admins_can_manage_teachers = serializers.BooleanField(default=True)
    admins_can_delete_assessments = serializers.BooleanField(default=True)
    admins_can_approve_questions = serializers.BooleanField(default=True)
    admins_can_export_data = serializers.BooleanField(default=False)
    admins_can_view_billing = serializers.BooleanField(default=False)
    admins_can_manage_settings = serializers.BooleanField(default=False)

    # Advanced
    enable_audit_log_for_teachers = serializers.BooleanField(default=False)
    enable_bulk_import = serializers.BooleanField(default=True)


class FinancePolicySerializer(StrictSerializer):
    currency = serializers.CharField(max_length=3, default="EGP")

    def validate_currency(self, value):
        import re
        value = (value or "").strip().upper()
        if not re.fullmatch(r"[A-Z]{3}", value):
            raise serializers.ValidationError("اكتب رمز عملة من ٣ أحرف، مثل EGP أو SAR أو USD.")
        return value


class TenantSettingsSerializer(StrictSerializer):
    """PATCH accepts any subset — missing keys keep their existing value."""

    general_policy = GeneralPolicySerializer(required=False)
    exam_policy = ExamPolicySerializer(required=False)
    question_policy = QuestionPolicySerializer(required=False)
    content_policy = ContentPolicySerializer(required=False)
    notification_policy = NotificationPolicySerializer(required=False)
    finance_policy = FinancePolicySerializer(required=False)
    permissions = PermissionsSerializer(required=False)  # 🆕

    def update(self, instance, validated_data):
        current = instance.get_settings()
        raw = self.initial_data if isinstance(self.initial_data, dict) else {}
        for section, values in validated_data.items():
            if section not in current:
                current[section] = {}
            # Pentest C11: nested serializer defaults must not reset
            # sibling toggles omitted from a partial PATCH.
            submitted = raw.get(section)
            if isinstance(submitted, dict):
                values = {k: v for k, v in values.items() if k in submitted}
            current[section].update(values)

        instance.settings = current
        instance.save(update_fields=["settings", "updated_at"])
        return instance


class TenantBrandingSerializer(StrictSerializer):
    # 🆕 Wave 35 — name is now editable
    name = serializers.CharField(max_length=255, required=False)
    primary_color = serializers.CharField(max_length=7, required=False)
    accent_color = serializers.CharField(max_length=7, required=False)
    logo_url = serializers.URLField(required=False, allow_blank=True)
    contact_email = serializers.EmailField(required=False, allow_blank=True)

    def _validate_color(self, value):
        import re
        if value and not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
            raise serializers.ValidationError("اللون يجب أن يكون بصيغة #RRGGBB.")
        return value.upper() if value else value

    validate_primary_color = _validate_color
    validate_accent_color = _validate_color

    def validate_logo_url(self, value):
        value = (value or "").strip()
        if value and not value.lower().startswith("https://"):
            raise serializers.ValidationError("رابط الشعار يجب أن يبدأ بـ https://")
        return value

    def validate_name(self, value):
        if value is not None:
            value = value.strip()
            if len(value) < 2:
                raise serializers.ValidationError("اسم المؤسسة قصير جداً.")
        return value


class _AnnouncementSerializer(StrictSerializer):
    title = serializers.CharField(max_length=80)
    detail = serializers.CharField(max_length=160, allow_blank=True, required=False, default="")


class _StaffSerializer(StrictSerializer):
    name = serializers.CharField(max_length=80)
    role = serializers.CharField(max_length=80, allow_blank=True, required=False, default="")


class PublicSiteSerializer(StrictSerializer):
    """What a school chooses to show on its public page. Nothing is shown unless
    `enabled` is true, and staff names are only those typed here (never read from users)."""

    enabled = serializers.BooleanField(required=False)
    tagline = serializers.CharField(max_length=140, allow_blank=True, required=False)
    about = serializers.CharField(max_length=800, allow_blank=True, required=False)
    phone = serializers.CharField(max_length=30, allow_blank=True, required=False)
    address = serializers.CharField(max_length=200, allow_blank=True, required=False)
    show_classes = serializers.BooleanField(required=False)
    announcements = _AnnouncementSerializer(many=True, required=False, max_length=6)
    staff = _StaffSerializer(many=True, required=False, max_length=8)
