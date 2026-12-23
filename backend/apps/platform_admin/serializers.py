from decimal import Decimal

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from apps.accounts.models import User
from apps.audit.serializers import AuditLogSerializer
from apps.billing.constants import FEATURES, LIMITS
from apps.billing.models import Plan, Subscription
from apps.tenants.models import DemoRequest, Tenant


class PlatformUserSerializer(serializers.ModelSerializer):
    tenant_name = serializers.CharField(source="tenant.name", read_only=True)
    tenant_slug = serializers.CharField(source="tenant.slug", read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "phone",
            "student_code",
            "first_name",
            "last_name",
            "role",
            "is_active",
            "tenant_id",
            "tenant_name",
            "tenant_slug",
            "date_joined",
            "last_login",
        ]
        read_only_fields = fields


class PlatformUserStatusSerializer(serializers.Serializer):
    is_active = serializers.BooleanField()


class PlatformAuditLogSerializer(AuditLogSerializer):
    tenant_name = serializers.CharField(source="tenant.name", read_only=True, allow_null=True)
    tenant_slug = serializers.CharField(source="tenant.slug", read_only=True, allow_null=True)

    class Meta(AuditLogSerializer.Meta):
        fields = [*AuditLogSerializer.Meta.fields, "tenant_name", "tenant_slug"]
        read_only_fields = fields


class TenantAdminListSerializer(serializers.ModelSerializer):
    """Row shape for the /platform/tenants table."""

    user_count = serializers.SerializerMethodField()
    owner_email = serializers.SerializerMethodField()

    class Meta:
        model = Tenant
        fields = [
            "id",
            "name",
            "slug",
            "status",
            "trial_ends_at",
            "user_count",
            "owner_email",
            "created_at",
        ]
        read_only_fields = fields

    def get_user_count(self, obj):
        return obj.users.count()

    def get_owner_email(self, obj):
        # M4 fix: uses the Prefetch cache from PlatformTenantViewSet.
        # Falls back to a DB query only if the cache isn't present
        # (e.g. serializer used standalone in tests).
        owners = getattr(obj, "_owners_cache", None)
        if owners is None:
            owner = obj.users.filter(role=User.Role.OWNER).first()
            return owner.email if owner else None
        return owners[0].email if owners else None


class TenantAdminDetailSerializer(serializers.ModelSerializer):
    """Full read shape for /platform/tenants/<id>."""

    users = serializers.SerializerMethodField()
    users_total = serializers.SerializerMethodField()
    users_truncated = serializers.SerializerMethodField()
    plan_key = serializers.SerializerMethodField()
    plan_name = serializers.SerializerMethodField()
    subscription_status = serializers.SerializerMethodField()

    class Meta:
        model = Tenant
        fields = [
            "id",
            "name",
            "slug",
            "status",
            "trial_ends_at",
            "contact_email",
            "primary_color",
            "logo_url",
            "internal_notes",
            "plan_key",
            "plan_name",
            "subscription_status",
            "created_at",
            "updated_at",
            "users",
            "users_total",
            "users_truncated",
        ]
        read_only_fields = fields

    def _subscription(self, obj):
        try:
            return obj.subscription
        except Subscription.DoesNotExist:
            return None

    def get_plan_key(self, obj):
        sub = self._subscription(obj)
        return sub.plan.key if sub else None

    def get_plan_name(self, obj):
        sub = self._subscription(obj)
        return sub.plan.name if sub else None

    def get_subscription_status(self, obj):
        sub = self._subscription(obj)
        return sub.status if sub else None

    def get_users(self, obj):
        return [
            {
                "id": str(u.id),
                "email": u.email,
                "phone": u.phone,
                "student_code": u.student_code,
                "role": u.role,
                "is_active": u.is_active,
                "first_name": u.first_name,
                "last_name": u.last_name,
            }
            for u in obj.users.all().order_by("role", "email")[:100]
        ]

    def get_users_total(self, obj):
        return obj.users.count()

    def get_users_truncated(self, obj):
        return obj.users.count() > 100


class CreateTenantSerializer(serializers.Serializer):
    """Creates a Tenant + its OWNER user atomically. Platform-admin only.

    Input is deliberately minimal — we don't want platform admins
    guessing at schema internals during sales calls.
    """

    tenant_name = serializers.CharField(max_length=255)
    owner_email = serializers.EmailField()
    owner_password = serializers.CharField(write_only=True, min_length=10)
    owner_first_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    owner_last_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    # Explicit access choice by the platform owner — REQUIRED, with no
    # default. A trial is never granted automatically:
    #   TRIAL_15     → default-length trial (owner-configured, initially 15 days)
    #   TRIAL_CUSTOM → trial of `trial_days` days on the chosen plan
    #   PAID         → paid subscription starting now (`billing_cycle`
    #                  period: MONTHLY=30 days, YEARLY=365 days)
    #   NONE         → no trial, no access until the owner activates
    #                  the subscription from platform billing
    access_mode = serializers.ChoiceField(
        choices=["TRIAL_15", "TRIAL_CUSTOM", "PAID", "NONE"],
        error_messages={"required": "اختر نوع الوصول: فترة تجريبية افتراضية، فترة تجريبية مخصصة، اشتراك مدفوع فورًا، أو دون فترة تجريبية."},
    )
    trial_days = serializers.IntegerField(
        min_value=1, max_value=365, required=False, allow_null=True, default=None
    )
    billing_cycle = serializers.ChoiceField(
        choices=["MONTHLY", "YEARLY"], required=False, default="MONTHLY"
    )
    contact_email = serializers.EmailField(required=False, allow_blank=True, default="")
    internal_notes = serializers.CharField(required=False, allow_blank=True, default="")
    # Plan to subscribe the new tenant to — required (there is no free
    # or default plan). When converting a demo request and no plan_key
    # is sent, the plan the requester chose on the public form is used.
    plan_key = serializers.SlugField(max_length=50, required=False, allow_blank=True, default="")
    # Set when this creation approves/converts a demo request: on
    # success the request is marked CONVERTED and linked to the tenant.
    demo_request_id = serializers.UUIDField(required=False, allow_null=True, default=None)

    def validate(self, attrs):
        from apps.billing.default_plans import ensure_default_plans

        ensure_default_plans()
        from .models import PlatformBranding
        policy = PlatformBranding.load()
        attrs["_trial_policy"] = policy
        if attrs["access_mode"] in ("TRIAL_15", "TRIAL_CUSTOM") and not policy.trial_enabled:
            raise serializers.ValidationError(
                {"access_mode": "الفترة التجريبية معطّلة حاليًا من إعدادات صاحب المنصة."}
            )
        if attrs["access_mode"] == "TRIAL_CUSTOM" and attrs.get("trial_days", 0) > policy.trial_max_days:
            raise serializers.ValidationError(
                {"trial_days": f"أقصى مدة تجريبية مسموحة هي {policy.trial_max_days} يومًا."}
            )
        if attrs["access_mode"] == "TRIAL_CUSTOM" and not attrs.get("trial_days"):
            raise serializers.ValidationError(
                {"trial_days": "حدّد عدد أيام الفترة التجريبية المخصصة."}
            )
        demo = None
        demo_id = attrs.get("demo_request_id")
        if demo_id:
            demo = DemoRequest.objects.select_related("desired_plan").filter(pk=demo_id).first()
            if demo is None:
                raise serializers.ValidationError(
                    {"demo_request_id": "طلب العرض غير موجود."}
                )
            if demo.status == DemoRequest.Status.CONVERTED:
                raise serializers.ValidationError(
                    {"demo_request_id": "تم تحويل هذا الطلب إلى مؤسسة بالفعل."}
                )
            if demo.status == DemoRequest.Status.DECLINED:
                raise serializers.ValidationError(
                    {"demo_request_id": "هذا الطلب مرفوض، لا يمكن تحويله."}
                )
        attrs["_demo_request"] = demo

        plan = None
        plan_key = (attrs.get("plan_key") or "").strip()
        if plan_key:
            plan = (
                Plan.objects.filter(key=plan_key, is_active=True)
                .exclude(key="free")
                .first()
            )
            if plan is None:
                raise serializers.ValidationError(
                    {"plan_key": "الباقة المختارة غير متاحة."}
                )
        elif demo is not None and demo.desired_plan_id:
            plan = demo.desired_plan
            if not plan.is_active or plan.key == "free":
                raise serializers.ValidationError(
                    {
                        "plan_key": (
                            "الباقة التي اختارها مقدّم الطلب لم تعد متاحة، "
                            "اختر باقة أخرى."
                        )
                    }
                )
        if plan is None:
            raise serializers.ValidationError(
                {"plan_key": "اختر باقة الاشتراك — لا توجد باقة مجانية أو افتراضية."}
            )
        attrs["_plan"] = plan
        return attrs

    def validate_owner_email(self, value):
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("هذا البريد الإلكتروني مستخدم بالفعل.")
        return value

    def validate_owner_password(self, value):
        # Mirror the same password-validator rule that /api/v1/users/ uses
        # (H-8) so platform-admin-created owners aren't exempt.
        temp_user = User(
            email=(self.initial_data.get("owner_email") or "").lower(),
            first_name=self.initial_data.get("owner_first_name", ""),
            last_name=self.initial_data.get("owner_last_name", ""),
        )
        try:
            validate_password(value, user=temp_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    @transaction.atomic
    def create(self, validated_data):
        from datetime import timedelta

        from django.utils import timezone

        from apps.audit.services import log_action

        request = self.context["request"]
        demo = validated_data.get("_demo_request")
        plan = validated_data.get("_plan")

        internal_notes = validated_data.get("internal_notes", "")
        if demo is not None and not internal_notes:
            bits = [f"محول من طلب عرض ({demo.contact_name} · {demo.phone})"]
            if demo.num_students:
                bits.append(f"عدد الطلاب المتوقع: {demo.num_students}")
            if demo.desired_plan_name:
                bits.append(f"الباقة المطلوبة: {demo.desired_plan_name}")
            if demo.message:
                bits.append(demo.message)
            internal_notes = " — ".join(bits)

        access_mode = validated_data["access_mode"]
        trial_days = (
            validated_data.get("_trial_policy").trial_default_days
            if access_mode == "TRIAL_15" and validated_data.get("_trial_policy")
            else 15
            if access_mode == "TRIAL_15"
            else validated_data.get("trial_days")
            if access_mode == "TRIAL_CUSTOM"
            else None
        )
        tenant_status = {
            "TRIAL_15": Tenant.Status.TRIAL,
            "TRIAL_CUSTOM": Tenant.Status.TRIAL,
            "PAID": Tenant.Status.ACTIVE,
            "NONE": Tenant.Status.PENDING,
        }[access_mode]
        tenant = Tenant.objects.create(
            name=validated_data["tenant_name"],
            slug=Tenant.generate_unique_slug(validated_data["tenant_name"]),
            status=tenant_status,
            contact_email=validated_data.get("contact_email", "") or (demo.email if demo else ""),
            internal_notes=internal_notes,
            created_by_platform_admin=request.user,
            trial_ends_at=(
                timezone.now() + timedelta(days=trial_days) if trial_days else None
            ),
        )
        settings = tenant.get_settings()
        settings.setdefault("finance_policy", {})["currency"] = plan.currency
        tenant.settings = settings
        tenant.save(update_fields=["settings", "updated_at"])
        owner = User.objects.create_user(
            email=validated_data["owner_email"],
            password=validated_data["owner_password"],
            tenant=tenant,
            role=User.Role.OWNER,
            first_name=validated_data.get("owner_first_name", ""),
            last_name=validated_data.get("owner_last_name", ""),
        )
        from apps.billing.services import assign_plan

        subscription = assign_plan(
            tenant,
            plan.key,
            status={
                "TRIAL_15": Subscription.Status.TRIALING,
                "TRIAL_CUSTOM": Subscription.Status.TRIALING,
                "PAID": Subscription.Status.ACTIVE,
                # Recorded on the chosen plan but inactive: no access
                # until the platform owner activates it.
                "NONE": Subscription.Status.PAUSED,
            }[access_mode],
            actor=request.user,
            trial_days=trial_days,
            period_days=(
                365 if validated_data.get("billing_cycle") == "YEARLY" else 30
            )
            if access_mode == "PAID"
            else None,
        )

        if demo is not None:
            demo.status = DemoRequest.Status.CONVERTED
            demo.converted_tenant = tenant
            demo.reviewed_by = request.user
            demo.reviewed_at = timezone.now()
            demo.save(
                update_fields=[
                    "status",
                    "converted_tenant",
                    "reviewed_by",
                    "reviewed_at",
                    "updated_at",
                ]
            )

        log_action(
            actor=request.user,
            tenant=tenant,
            action="platform.tenant_created",
            obj=tenant,
            metadata={
                "owner_email": owner.email,
                "status": tenant.status,
                "access_mode": access_mode,
                "trial_days": trial_days,
                "plan_key": plan.key if plan else None,
                "demo_request_id": str(demo.id) if demo else None,
            },
        )
        return {"tenant": tenant, "owner": owner, "subscription": subscription}


class UpdateTenantStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Tenant.Status.choices)
    internal_notes = serializers.CharField(required=False, allow_blank=True)


class ResetOwnerPasswordSerializer(serializers.Serializer):
    """M-18 FIX (Wave Zero): the previous version only enforced
    `min_length=10`. A platform admin could reset an owner's password
    to `aaaaaaaaaa` — a common-password value that Django's
    CommonPasswordValidator rejects on every other auth path
    (signup, change, reset). The owner context is injected by the view
    so UserAttributeSimilarityValidator can also compare against the
    owner's email/name.
    """

    new_password = serializers.CharField(write_only=True, min_length=10)

    def validate_new_password(self, value):
        owner = self.context.get("owner")
        if owner is not None:
            try:
                validate_password(value, user=owner)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(list(exc.messages))
        return value


class DemoRequestCreateSerializer(serializers.ModelSerializer):
    """Public input for POST /api/v1/demo-requests/.

    `plan_key` (optional) records the plan the requester picked on the
    pricing/demo form; only active public plans are accepted, and the
    price at request time is snapshotted onto the request.
    """

    plan_key = serializers.SlugField(
        max_length=50, required=False, allow_blank=True, write_only=True, default=""
    )

    class Meta:
        model = DemoRequest
        fields = [
            "school_name",
            "contact_name",
            "email",
            "phone",
            "num_students",
            "message",
            "plan_key",
            "billing_cycle",
        ]

    def validate_email(self, value):
        return value.lower()

    def validate_plan_key(self, value):
        from apps.billing.default_plans import ensure_default_plans

        ensure_default_plans()
        value = (value or "").strip()
        if value and not Plan.objects.filter(
            key=value, is_active=True, is_public=True
        ).exclude(key="free").exists():
            raise serializers.ValidationError("الباقة المختارة غير متاحة.")
        return value

    def create(self, validated_data):
        plan_key = validated_data.pop("plan_key", "")
        if plan_key:
            plan = Plan.objects.exclude(key="free").get(
                key=plan_key, is_active=True, is_public=True
            )
            validated_data.update(
                desired_plan=plan,
                desired_plan_key=plan.key,
                desired_plan_name=plan.name,
                desired_price_monthly=plan.price_monthly,
                desired_price_yearly=plan.price_yearly,
                desired_currency=plan.currency,
            )
        return super().create(validated_data)


class DemoRequestAdminSerializer(serializers.ModelSerializer):
    """Read shape for the platform admin list/detail."""

    reviewed_by_email = serializers.SerializerMethodField()
    converted_tenant_id = serializers.SerializerMethodField()

    class Meta:
        model = DemoRequest
        fields = [
            "id",
            "school_name",
            "contact_name",
            "email",
            "phone",
            "num_students",
            "message",
            "desired_plan_key",
            "desired_plan_name",
            "desired_price_monthly",
            "desired_price_yearly",
            "desired_currency",
            "billing_cycle",
            "status",
            "notes",
            "decline_reason",
            "reviewed_by_email",
            "reviewed_at",
            "converted_tenant_id",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_reviewed_by_email(self, obj):
        return obj.reviewed_by.email if obj.reviewed_by_id else None

    def get_converted_tenant_id(self, obj):
        return str(obj.converted_tenant_id) if obj.converted_tenant_id else None


class DemoRequestUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=DemoRequest.Status.choices)
    notes = serializers.CharField(required=False, allow_blank=True)
    decline_reason = serializers.CharField(required=False, allow_blank=True)


class PlatformPlanSerializer(serializers.ModelSerializer):
    features = serializers.DictField(child=serializers.BooleanField(), required=False)

    class Meta:
        model = Plan
        fields = [
            "id",
            "key",
            "name",
            "description",
            "price_monthly",
            "price_yearly",
            "currency",
            "is_active",
            "is_public",
            "display_order",
            "max_students",
            "max_teachers",
            "max_storage_mb",
            "max_assessments_per_month",
            "features",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        extra_kwargs = {
            "price_monthly": {"min_value": Decimal("0")},
            "price_yearly": {"min_value": Decimal("0")},
            "max_students": {"required": False, "allow_null": True, "min_value": 0},
            "max_teachers": {"required": False, "allow_null": True, "min_value": 0},
            "max_storage_mb": {"required": False, "allow_null": True, "min_value": 0},
            "max_assessments_per_month": {
                "required": False,
                "allow_null": True,
                "min_value": 0,
            },
        }

    def validate_key(self, value):
        if self.instance and value != self.instance.key:
            raise serializers.ValidationError(
                "معرّف الخطة ثابت بعد إنشائها حتى لا تتعطل الاشتراكات الحالية."
            )
        return value

    def validate_is_active(self, value):
        if self.instance and self.instance.key == "free" and value:
            raise serializers.ValidationError(
                "الباقة المجانية ملغاة ولا يمكن إعادة تفعيلها."
            )
        return value

    def validate_is_public(self, value):
        if self.instance and self.instance.key == "free" and value:
            raise serializers.ValidationError(
                "الباقة المجانية ملغاة ولا يمكن نشرها في الأسعار."
            )
        return value

    def validate(self, attrs):
        key = attrs.get("key") or (self.instance.key if self.instance else "")
        if key == "free" and self.instance is None:
            raise serializers.ValidationError(
                {"key": "لا توجد باقة مجانية في المنصة."}
            )
        return attrs

    def validate_currency(self, value):
        import re
        value = (value or "").strip().upper()
        if not re.fullmatch(r"[A-Z]{3}", value):
            raise serializers.ValidationError("اكتب رمز عملة من ٣ أحرف، مثل EGP أو SAR أو USD.")
        return value

    def validate_features(self, value):
        if value.get("api_access"):
            raise serializers.ValidationError(
                "الوصول عبر API غير مفعّل في المنصة حاليًا، فلا يمكن بيعه ضمن باقة."
            )
        unknown = set(value) - set(FEATURES)
        if unknown:
            raise serializers.ValidationError(
                f"مفاتيح ميزات غير معروفة: {', '.join(sorted(unknown))}."
            )
        return value


class PlatformBillingTenantSerializer(serializers.ModelSerializer):
    plan_id = serializers.SerializerMethodField()
    plan_key = serializers.SerializerMethodField()
    plan_name = serializers.SerializerMethodField()
    subscription_status = serializers.SerializerMethodField()
    is_implicit = serializers.SerializerMethodField()
    current_period_end = serializers.SerializerMethodField()
    subscription_trial_end = serializers.SerializerMethodField()
    feature_overrides = serializers.SerializerMethodField()
    limit_overrides = serializers.SerializerMethodField()

    class Meta:
        model = Tenant
        fields = [
            "id",
            "name",
            "slug",
            "status",
            "contact_email",
            "plan_id",
            "plan_key",
            "plan_name",
            "subscription_status",
            "is_implicit",
            "current_period_end",
            "subscription_trial_end",
            "feature_overrides",
            "limit_overrides",
        ]
        read_only_fields = fields

    def _subscription(self, obj):
        try:
            return obj.subscription
        except Subscription.DoesNotExist:
            return None

    def _plan(self, obj):
        subscription = self._subscription(obj)
        return subscription.plan if subscription else None

    def get_plan_id(self, obj):
        plan = self._plan(obj)
        return str(plan.id) if plan else None

    def get_plan_key(self, obj):
        plan = self._plan(obj)
        return plan.key if plan else None

    def get_plan_name(self, obj):
        plan = self._plan(obj)
        return plan.name if plan else None

    def get_subscription_status(self, obj):
        subscription = self._subscription(obj)
        return subscription.status if subscription else "NO_SUBSCRIPTION"

    def get_is_implicit(self, obj):
        return self._subscription(obj) is None

    def get_current_period_end(self, obj):
        subscription = self._subscription(obj)
        return subscription.current_period_end if subscription else None

    def get_subscription_trial_end(self, obj):
        subscription = self._subscription(obj)
        return subscription.trial_end if subscription else None

    def get_feature_overrides(self, obj):
        subscription = self._subscription(obj)
        return subscription.feature_overrides if subscription else {}

    def get_limit_overrides(self, obj):
        subscription = self._subscription(obj)
        return subscription.limit_overrides if subscription else {}


class PlatformAssignSubscriptionSerializer(serializers.Serializer):
    plan_key = serializers.SlugRelatedField(
        slug_field="key",
        queryset=Plan.objects.filter(is_active=True).exclude(key="free"),
    )
    status = serializers.ChoiceField(choices=Subscription.Status.choices)
    trial_days = serializers.IntegerField(min_value=1, max_value=365, required=False)
    period_days = serializers.IntegerField(min_value=1, max_value=3650, required=False)
    feature_overrides = serializers.DictField(child=serializers.BooleanField(), required=False)
    limit_overrides = serializers.DictField(
        child=serializers.IntegerField(min_value=0, allow_null=True), required=False
    )

    def validate_feature_overrides(self, value):
        if value.get("api_access"):
            raise serializers.ValidationError(
                "ميزة الوصول عبر API غير مفعّلة في المنصة ولا يمكن بيعها أو منحها كاستثناء."
            )
        unknown = set(value) - set(FEATURES)
        if unknown:
            raise serializers.ValidationError(
                f"مفاتيح ميزات غير معروفة: {', '.join(sorted(unknown))}."
            )
        return value

    def validate_limit_overrides(self, value):
        unknown = set(value) - set(LIMITS)
        if unknown:
            raise serializers.ValidationError(
                f"مفاتيح حدود غير معروفة: {', '.join(sorted(unknown))}."
            )
        return value


class _PlatformAnnouncementSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=80)
    detail = serializers.CharField(max_length=160, allow_blank=True, required=False, default="")

    def validate_title(self, value):
        return value.strip()

    def validate_detail(self, value):
        return value.strip()


class _PlatformAboutSectionSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=100, allow_blank=True, required=False, default="")
    body = serializers.CharField(max_length=2000, allow_blank=True, required=False, default="")

    def validate_title(self, value):
        return value.strip()

    def validate_body(self, value):
        return value.strip()


class PlatformBrandingSerializer(serializers.Serializer):
    platform_name = serializers.CharField(max_length=80, required=False)
    logo_url = serializers.URLField(required=False, allow_blank=True)
    primary_color = serializers.CharField(max_length=7, required=False)
    accent_color = serializers.CharField(max_length=7, required=False)
    secondary_color = serializers.CharField(max_length=7, required=False)
    hero_image_url = serializers.URLField(required=False, allow_blank=True)
    dashboard_image_url = serializers.URLField(required=False, allow_blank=True)
    carousel_slides = serializers.ListField(child=serializers.DictField(), required=False, max_length=8)
    carousel_autoplay = serializers.BooleanField(required=False)
    carousel_interval_seconds = serializers.IntegerField(required=False, min_value=3, max_value=15)
    carousel_transition_ms = serializers.IntegerField(required=False, min_value=200, max_value=2000)
    hero_cta_label = serializers.CharField(max_length=60, required=False)
    hero_secondary_label = serializers.CharField(max_length=60, required=False)
    dashboard_welcome = serializers.CharField(max_length=120, required=False)
    dashboard_subtitle = serializers.CharField(max_length=240, required=False, allow_blank=True)
    institution_title = serializers.CharField(max_length=140, required=False)
    institution_subtitle = serializers.CharField(max_length=320, required=False, allow_blank=True)
    institution_cards = _PlatformAnnouncementSerializer(many=True, required=False, max_length=8)
    benefits = _PlatformAnnouncementSerializer(many=True, required=False, max_length=8)
    final_cta_title = serializers.CharField(max_length=140, required=False)
    final_cta_subtitle = serializers.CharField(max_length=320, required=False, allow_blank=True)
    final_cta_label = serializers.CharField(max_length=60, required=False)
    footer_text = serializers.CharField(max_length=320, required=False, allow_blank=True)
    social_links = _PlatformAnnouncementSerializer(many=True, required=False, max_length=8)
    pricing_title = serializers.CharField(max_length=140, required=False)
    pricing_subtitle = serializers.CharField(max_length=400, required=False, allow_blank=True)
    pricing_note = serializers.CharField(max_length=240, required=False, allow_blank=True)
    hero_eyebrow = serializers.CharField(max_length=80, required=False, allow_blank=True)
    hero_title = serializers.CharField(max_length=140, required=False)
    hero_subtitle = serializers.CharField(max_length=320, required=False, allow_blank=True)
    contact_email = serializers.EmailField(required=False, allow_blank=True)
    contact_phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    announcements = _PlatformAnnouncementSerializer(many=True, required=False, max_length=6)
    about_title = serializers.CharField(max_length=140, required=False, allow_blank=True)
    about_intro = serializers.CharField(max_length=4000, required=False, allow_blank=True)
    about_sections = _PlatformAboutSectionSerializer(many=True, required=False, max_length=8)
    copy_texts = serializers.DictField(required=False)
    default_currency = serializers.CharField(max_length=3, required=False)
    trial_enabled = serializers.BooleanField(required=False)
    trial_default_days = serializers.IntegerField(min_value=1, max_value=365, required=False)
    trial_max_days = serializers.IntegerField(min_value=1, max_value=365, required=False)

    def validate_copy_texts(self, value):
        """Plain-text interface copy: allowlisted keys only, bounded length.

        Empty values are dropped so the frontend falls back to the
        professional default. HTML/control characters are rejected; the
        values are rendered as React text, never as markup.
        """
        import re

        from .copy_texts import DEFAULT_COPY_TEXTS, copy_text_max_length

        if not isinstance(value, dict):
            raise serializers.ValidationError("نصوص الواجهة يجب أن تكون مجموعة مفاتيح وقيم نصية.")
        unknown = sorted(set(value) - set(DEFAULT_COPY_TEXTS))
        if unknown:
            raise serializers.ValidationError(
                f"مفاتيح نصوص غير معروفة: {', '.join(unknown)}."
            )
        cleaned = {}
        for key, raw in value.items():
            if not isinstance(raw, str):
                raise serializers.ValidationError(f"قيمة «{key}» يجب أن تكون نصًا.")
            text = raw.strip()
            if not text:
                continue
            if len(text) > copy_text_max_length(key):
                raise serializers.ValidationError(
                    f"نص «{key}» أطول من الحد المسموح ({copy_text_max_length(key)} حرفًا)."
                )
            if re.search(r"[<>\x00-\x08\x0b\x0c\x0e-\x1f]", text):
                raise serializers.ValidationError(f"نص «{key}» يجب أن يكون نصًا عاديًا دون أكواد HTML.")
            cleaned[key] = text
        return cleaned

    def validate_default_currency(self, value):
        import re
        value = (value or "").strip().upper()
        if not re.fullmatch(r"[A-Z]{3}", value):
            raise serializers.ValidationError("اكتب رمز عملة من ٣ أحرف، مثل EGP أو SAR أو USD.")
        return value

    def validate(self, attrs):
        from .models import PlatformBranding
        current = PlatformBranding.load()
        default_days = attrs.get("trial_default_days", current.trial_default_days)
        max_days = attrs.get("trial_max_days", current.trial_max_days)
        if default_days > max_days:
            raise serializers.ValidationError(
                {"trial_default_days": "المدة الافتراضية للتجربة لا يمكن أن تتجاوز الحد الأقصى."}
            )
        return attrs

    def validate_about_title(self, value):
        return value.strip()

    def validate_about_intro(self, value):
        return value.strip()

    def validate_about_sections(self, value):
        # Drop fully-empty rows (e.g. an "add section" the owner left blank);
        # a body without a title is a mistake worth surfacing.
        sections = []
        for section in value:
            if not section["title"] and not section["body"]:
                continue
            if not section["title"]:
                raise serializers.ValidationError("كل قسم في صفحة «عن المنصة» يحتاج عنوانًا.")
            sections.append(section)
        return sections

    def _color(self, value):
        import re
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", value or ""):
            raise serializers.ValidationError("اللون يجب أن يكون بصيغة #RRGGBB.")
        return value.upper()

    validate_primary_color = _color
    validate_accent_color = _color
    validate_secondary_color = _color

    def _https(self, value, label="الرابط"):
        value = (value or "").strip()
        if value and not value.lower().startswith("https://"):
            raise serializers.ValidationError(f"{label} يجب أن يبدأ بـ https://")
        return value

    def validate_logo_url(self, value):
        return self._https(value, "رابط الشعار")

    def validate_hero_image_url(self, value):
        return self._https(value, "رابط صورة الواجهة")

    def validate_dashboard_image_url(self, value):
        return self._https(value, "رابط صورة لوحة التحكم")

    def validate_carousel_slides(self, value):
        slides = []
        for item in value:
            image = self._https(str(item.get("image_url", "")).strip(), "رابط صورة الشريحة")
            if not image:
                continue
            slides.append({
                "image_url": image,
                "title": str(item.get("title", "")).strip()[:90],
                "subtitle": str(item.get("subtitle", "")).strip()[:180],
            })
        return slides

    def validate_social_links(self, value):
        links = []
        for item in value:
            title = (item.get("title") or "").strip()
            url = (item.get("detail") or "").strip()
            if not title and not url:
                continue
            if not title or not url.lower().startswith("https://"):
                raise serializers.ValidationError("كل رابط اجتماعي يحتاج اسمًا ورابط https://")
            links.append({"title": title, "detail": url})
        return links

    def _clean_cards(self, value):
        return [{"title":(i.get("title") or "").strip(),"detail":(i.get("detail") or "").strip()} for i in value if (i.get("title") or "").strip()]
    validate_institution_cards = _clean_cards
    validate_benefits = _clean_cards

    def validate_platform_name(self, value):
        value = value.strip()
        if len(value) < 2:
            raise serializers.ValidationError("اسم المنصة قصير جدًا.")
        return value

    def validate_hero_title(self, value):
        value = value.strip()
        if len(value) < 3:
            raise serializers.ValidationError("عنوان الواجهة قصير جدًا.")
        return value


class PlatformEmailSettingsSerializer(serializers.Serializer):
    contact_email=serializers.EmailField(required=False,allow_blank=True)
    smtp_enabled=serializers.BooleanField(required=False)
    smtp_host=serializers.CharField(max_length=255,required=False,allow_blank=True)
    smtp_port=serializers.IntegerField(min_value=1,max_value=65535,required=False)
    smtp_username=serializers.CharField(max_length=254,required=False,allow_blank=True)
    smtp_from_email=serializers.EmailField(required=False,allow_blank=True)
    smtp_use_tls=serializers.BooleanField(required=False)
    smtp_password=serializers.CharField(max_length=512,required=False,allow_blank=True,write_only=True,trim_whitespace=False)
    clear_smtp_password=serializers.BooleanField(required=False,write_only=True)
    def validate_smtp_host(self,v):
        import ipaddress
        import re

        v=v.strip().lower().rstrip(".")
        if not v:
            return v
        if "://" in v or "/" in v or " " in v or "_" in v:
            raise serializers.ValidationError("اكتب اسم خادم SMTP فقط، مثال smtp.gmail.com")
        if v in {"localhost"} or v.endswith(".local") or v.endswith(".internal"):
            raise serializers.ValidationError("لا يمكن استخدام خادم SMTP محلي أو داخلي من إعدادات المنصة.")
        try:
            ip = ipaddress.ip_address(v)
        except ValueError:
            ip = None
        if ip is not None and (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved):
            raise serializers.ValidationError("لا يمكن استخدام عنوان SMTP خاص أو محلي.")
        if ip is None and not re.fullmatch(r"[a-z0-9.-]+", v):
            raise serializers.ValidationError("اسم خادم SMTP غير صالح.")
        return v
