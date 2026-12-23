from django.core.cache import cache
from django.db import transaction
from django.db.models import Count, Prefetch, Q
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.sessions import revoke_all_refresh_tokens
from apps.audit.models import AuditLog
from apps.audit.services import log_action
from apps.billing.models import Plan, Subscription
from apps.common.mixins import UUIDLookupMixin
from apps.tenants.models import DemoRequest, Tenant

from .permissions import IsPlatformAdmin
from .serializers import (
    CreateTenantSerializer,
    DemoRequestAdminSerializer,
    DemoRequestCreateSerializer,
    DemoRequestUpdateSerializer,
    PlatformAssignSubscriptionSerializer,
    PlatformAuditLogSerializer,
    PlatformBillingTenantSerializer,
    PlatformEmailSettingsSerializer,
    PlatformPlanSerializer,
    PlatformUserSerializer,
    PlatformUserStatusSerializer,
    ResetOwnerPasswordSerializer,
    TenantAdminDetailSerializer,
    TenantAdminListSerializer,
    UpdateTenantStatusSerializer,
)


class PlatformTenantViewSet(UUIDLookupMixin, viewsets.ModelViewSet):
    """/platform/tenants/ — create + read tenants, platform admin only.

    NOT built on TenantScopedViewSet because that base assumes a
    single-tenant scope for the caller. This is the one place in the
    codebase that intentionally sees every tenant — enforced by
    IsPlatformAdmin.

    Writes are intentionally limited to:
      - POST /                    → create (via CreateTenantSerializer)
      - POST /<id>/update_status/ → lifecycle transitions
      - POST /<id>/reset_owner_password/ → password recovery

    No PUT/PATCH/DELETE:
      - C-12: `destroy` is disabled — a hard delete cascades every user,
        exam, attempt, answer, and content row for that school. The
        correct lifecycle is update_status → CHURNED (data retained for
        export per ToS) followed by an off-band retention process.
      - PATCH on a Tenant would silently bypass `activate()`/`close()`
        state-machine guards.
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    queryset = Tenant.objects.all()
    http_method_names = ["get", "post", "head", "options"]

    def get_serializer_class(self):
        if self.action == "list":
            return TenantAdminListSerializer
        if self.action == "create":
            return CreateTenantSerializer
        return TenantAdminDetailSerializer

    def get_queryset(self):
        """M4 fix: prefetch OWNER users once, so `get_owner_email()` in
        the list serializer becomes O(1) instead of N+1."""
        qs = (
            super()
            .get_queryset()
            .annotate(user_count=Count("users"))
            .prefetch_related(
                Prefetch(
                    "users",
                    queryset=User.objects.filter(role=User.Role.OWNER).only(
                        "id", "email", "tenant_id"
                    ),
                    to_attr="_owners_cache",
                )
            )
        )
        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(slug__icontains=search)
                | Q(contact_email__icontains=search)
                | Q(users__email__icontains=search)
            ).distinct()
        return qs.order_by("-created_at")

    def create(self, request, *args, **kwargs):
        serializer = CreateTenantSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        result = serializer.save()
        return Response(
            TenantAdminDetailSerializer(result["tenant"]).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"])
    def update_status(self, request, pk=None):
        """POST /platform/tenants/<id>/update_status/"""
        tenant = self.get_object()
        serializer = UpdateTenantStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        old_status = tenant.status
        new_status = serializer.validated_data["status"]
        if new_status != old_status and new_status in (
            Tenant.Status.TRIAL,
            Tenant.Status.ACTIVE,
        ):
            return Response(
                {
                    "error": {
                        "status": 400,
                        "detail": (
                            "تفعيل المؤسسة أو بدء الفترة التجريبية يتم من صفحة الاشتراكات "
                            "حتى تتزامن الباقة والمدة مع الحالة، وليس بتغيير الحالة وحده."
                        ),
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        tenant.status = new_status
        if "internal_notes" in serializer.validated_data:
            tenant.internal_notes = serializer.validated_data["internal_notes"]
        tenant.save(update_fields=["status", "internal_notes", "updated_at"])

        log_action(
            actor=request.user,
            tenant=tenant,
            action=f"platform.tenant_status_{tenant.status.lower()}",
            obj=tenant,
            metadata={"from": old_status, "to": tenant.status},
        )
        return Response(TenantAdminDetailSerializer(tenant).data)

    @action(detail=True, methods=["post"])
    def reset_owner_password(self, request, pk=None):
        """POST /platform/tenants/<id>/reset_owner_password/"""
        tenant = self.get_object()

        owner = tenant.users.filter(role=User.Role.OWNER).first()
        if owner is None:
            return Response(
                {"error": {"status": 404, "detail": "لا يوجد مالك لهذه المؤسسة."}},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = ResetOwnerPasswordSerializer(data=request.data, context={"owner": owner})
        serializer.is_valid(raise_exception=True)

        owner.set_password(serializer.validated_data["new_password"])
        owner.save(update_fields=["password"])
        revoke_all_refresh_tokens(owner, reason="platform_owner_password_reset")
        log_action(
            actor=request.user,
            tenant=tenant,
            action="platform.owner_password_reset",
            obj=owner,
            metadata={"owner_email": owner.email},
        )
        return Response({"detail": "تمت إعادة تعيين كلمة المرور."})


class PlatformUserViewSet(UUIDLookupMixin, viewsets.ReadOnlyModelViewSet):
    """Read-only cross-tenant account directory with limited status control."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    queryset = User.objects.none()
    serializer_class = PlatformUserSerializer
    filterset_fields = ["role", "is_active", "tenant"]
    search_fields = ["email", "phone", "student_code", "first_name", "last_name", "tenant__name"]
    ordering_fields = ["email", "date_joined", "role"]
    ordering = ["tenant__name", "role", "email"]

    def get_queryset(self):
        return (
            User.objects.filter(tenant__isnull=False, is_platform_admin=False)
            .select_related("tenant")
            .order_by(*self.ordering)
        )

    @action(detail=True, methods=["patch"], url_path="status")
    def update_status(self, request, pk=None):
        user = self.get_object()
        if user.role == User.Role.OWNER:
            return Response(
                {"error": {"status": 400, "detail": "إيقاف مالك المؤسسة غير متاح من هذه الصفحة."}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = PlatformUserStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        is_active = serializer.validated_data["is_active"]
        if user.is_active != is_active:
            previous_status = user.is_active
            user.is_active = is_active
            user.save(update_fields=["is_active", "updated_at"])
            if not is_active:
                revoke_all_refresh_tokens(user, reason="platform_account_deactivated")
            log_action(
                actor=request.user,
                tenant=user.tenant,
                action="platform.user_status_updated",
                obj=user,
                metadata={"from": previous_status, "to": is_active},
            )
        return Response(self.get_serializer(user).data)


class PlatformAuditLogViewSet(UUIDLookupMixin, viewsets.ReadOnlyModelViewSet):
    """Platform-operation audit trail; never returns tenant learning events."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    queryset = AuditLog.objects.all()
    serializer_class = PlatformAuditLogSerializer
    filterset_fields = ["action", "actor", "tenant", "object_type"]
    search_fields = ["action", "actor__email", "tenant__name"]
    ordering_fields = ["created_at", "action"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .filter(Q(action__startswith="platform.") | Q(actor__is_platform_admin=True))
            .select_related("actor", "tenant")
            .order_by(*self.ordering)
        )


class PlatformPlanViewSet(UUIDLookupMixin, viewsets.ModelViewSet):
    """Manage the platform's sellable plans without exposing tenant data."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    queryset = Plan.objects.all()
    serializer_class = PlatformPlanSerializer
    http_method_names = ["get", "post", "put", "patch", "delete", "head", "options"]

    def get_queryset(self):
        from apps.billing.default_plans import ensure_default_plans

        ensure_default_plans()
        return super().get_queryset().order_by("display_order", "price_monthly")

    def perform_create(self, serializer):
        plan = serializer.save()
        from django.core.cache import cache

        cache.delete("public-plans-v1")
        log_action(
            actor=self.request.user,
            action="platform.plan_created",
            obj=plan,
            metadata={"plan_key": plan.key},
        )

    def perform_update(self, serializer):
        plan = serializer.save()
        from django.core.cache import cache

        cache.delete("public-plans-v1")
        log_action(
            actor=self.request.user,
            action="platform.plan_updated",
            obj=plan,
            metadata={"plan_key": plan.key},
        )

    def destroy(self, request, *args, **kwargs):
        plan = self.get_object()
        if plan.key == "free":
            return Response(
                {"detail": "الباقة المجانية ملغاة وموقوفة؛ تُحفظ فقط لسجل الاشتراكات القديمة."},
                status=status.HTTP_409_CONFLICT,
            )

        plan_key = plan.key
        from django.core.cache import cache

        cache.delete("public-plans-v1")
        try:
            plan.delete()
        except ProtectedError:
            return Response(
                {
                    "detail": (
                        "لا يمكن حذف باقة مرتبطة باشتراكات قائمة. "
                        "أخفِها من صفحة الأسعار أو أوقف إتاحتها بدلًا من حذفها."
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )

        log_action(
            actor=request.user,
            action="platform.plan_deleted",
            obj=plan,
            metadata={"plan_key": plan_key},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class PlatformBillingTenantViewSet(UUIDLookupMixin, viewsets.ReadOnlyModelViewSet):
    """Platform-wide billing view; does not expose educational records."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    queryset = Tenant.objects.all()
    serializer_class = PlatformBillingTenantSerializer

    def get_queryset(self):
        from apps.billing.default_plans import ensure_default_plans

        ensure_default_plans()
        queryset = super().get_queryset().select_related("subscription__plan")
        status_filter = self.request.query_params.get("status")
        search = self.request.query_params.get("search")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(slug__icontains=search)
                | Q(contact_email__icontains=search)
            )
        return queryset.order_by("name")

    @action(detail=True, methods=["patch"], url_path="subscription")
    def update_subscription(self, request, pk=None):
        """Activate / extend / suspend a tenant's subscription.

        Trial length and paid period are explicit choices by the
        platform owner: TRIALING requires trial_days; activating an
        expired/inactive subscription requires period_days (extending
        an already-active one may omit it to keep the current end).
        Tenant lifecycle status is kept in sync with the subscription.
        """
        tenant = self.get_object()
        serializer = PlatformAssignSubscriptionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        plan = values["plan_key"]
        new_status = values["status"]
        now = timezone.now()

        try:
            previous = tenant.subscription
        except Subscription.DoesNotExist:
            previous = None

        if new_status == Subscription.Status.TRIALING:
            from .models import PlatformBranding
            policy = PlatformBranding.load()
            if not policy.trial_enabled:
                return Response(
                    {"error": {"status": 400, "detail": "الفترة التجريبية معطّلة حاليًا من إعدادات صاحب المنصة."}},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            values["trial_days"] = values.get("trial_days") or policy.trial_default_days
            if values["trial_days"] > policy.trial_max_days:
                return Response(
                    {"error": {"status": 400, "detail": f"أقصى مدة تجريبية مسموحة هي {policy.trial_max_days} يومًا."}},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        if new_status == Subscription.Status.ACTIVE and not values.get("period_days"):
            period_still_valid = (
                previous is not None
                and previous.status == Subscription.Status.ACTIVE
                and previous.current_period_end is not None
                and previous.current_period_end > now
            )
            if not period_still_valid:
                return Response(
                    {
                        "error": {
                            "status": 400,
                            "detail": "حدّد مدة الاشتراك المدفوع بالأيام عند التفعيل.",
                        }
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        from apps.billing.services import assign_plan

        with transaction.atomic():
            subscription = assign_plan(
                tenant,
                plan.key,
                status=new_status,
                actor=request.user,
                trial_days=values.get("trial_days"),
                period_days=values.get("period_days"),
            )
            updated_fields = set()
            if "feature_overrides" in values:
                subscription.feature_overrides = values["feature_overrides"]
                updated_fields.add("feature_overrides")
            if "limit_overrides" in values:
                subscription.limit_overrides = values["limit_overrides"]
                updated_fields.add("limit_overrides")
            if updated_fields:
                subscription.save(update_fields=[*updated_fields, "updated_at"])

            tenant.status = {
                Subscription.Status.TRIALING: Tenant.Status.TRIAL,
                Subscription.Status.ACTIVE: Tenant.Status.ACTIVE,
                Subscription.Status.PAUSED: Tenant.Status.SUSPENDED,
                Subscription.Status.PAST_DUE: Tenant.Status.SUSPENDED,
                Subscription.Status.CANCELED: Tenant.Status.CHURNED,
            }[new_status]
            tenant.trial_ends_at = subscription.trial_end
            tenant.save(update_fields=["status", "trial_ends_at", "updated_at"])

        log_action(
            actor=request.user,
            tenant=tenant,
            action="platform.subscription_updated",
            obj=subscription,
            metadata={
                "plan_key": plan.key,
                "status": subscription.status,
                "trial_days": values.get("trial_days"),
                "period_days": values.get("period_days"),
                "feature_override_keys": sorted(subscription.feature_overrides),
                "limit_override_keys": sorted(subscription.limit_overrides),
            },
        )
        tenant.refresh_from_db()
        return Response(PlatformBillingTenantSerializer(tenant).data)


def _business_metrics(now):
    """SaaS business indicators for the platform owner.

    MRR counts ACTIVE subscriptions at their plan's monthly price, grouped
    by currency (never mixed). Trial conversion / churn are lifetime ratios
    from tenant status — labeled as such, not cohort analytics.
    """
    from datetime import timedelta
    from decimal import Decimal

    active_subs = Subscription.objects.filter(
        status=Subscription.Status.ACTIVE
    ).select_related("plan")
    mrr_by_currency = {}
    subs_by_plan = {}
    for sub in active_subs:
        cur = sub.plan.currency or "EGP"
        mrr_by_currency[cur] = mrr_by_currency.get(cur, Decimal("0")) + sub.plan.price_monthly
        subs_by_plan[sub.plan.key] = subs_by_plan.get(sub.plan.key, 0) + 1
    subs_by_status = {
        row["status"]: row["count"]
        for row in Subscription.objects.values("status").annotate(count=Count("id"))
    }
    tenant_counts = {
        row["status"]: row["count"]
        for row in Tenant.objects.values("status").annotate(count=Count("id"))
    }
    active_t = tenant_counts.get("ACTIVE", 0)
    trial_t = tenant_counts.get("TRIAL", 0)
    churned_t = tenant_counts.get("CHURNED", 0)
    decided = active_t + churned_t
    mrr_total = sum(mrr_by_currency.values(), Decimal("0"))
    return {
        "mrr_by_currency": {k: str(v) for k, v in mrr_by_currency.items()},
        "arr_by_currency": {k: str(v * 12) for k, v in mrr_by_currency.items()},
        "active_subscriptions": active_subs.count(),
        "subscriptions_by_status": subs_by_status,
        "subscriptions_by_plan": subs_by_plan,
        "arpa_monthly": str((mrr_total / active_t).quantize(Decimal("0.01"))) if active_t else None,
        "trial_conversion_rate": round(100 * active_t / decided, 1) if decided else None,
        "churn_rate": round(100 * churned_t / decided, 1) if decided else None,
        "trials_expiring_7d": Tenant.objects.filter(
            status=Tenant.Status.TRIAL,
            trial_ends_at__isnull=False,
            trial_ends_at__gte=now,
            trial_ends_at__lte=now + timedelta(days=7),
        ).count(),
        "new_tenants_30d": Tenant.objects.filter(
            created_at__gte=now - timedelta(days=30)
        ).count(),
        "demo_requests_30d": DemoRequest.objects.filter(
            created_at__gte=now - timedelta(days=30)
        ).count(),
    }


class PlatformMetricsView(APIView):
    """GET /platform/metrics/ — business metrics for the platform admin.

    Extended for an ONLINE EXAM product: alongside tenant counts, we
    surface exam activity — assessments published, live attempts right
    now, pending grading, and top tenants by exam usage.

    M5 fix: results are cached for 60s. This endpoint runs 10+ aggregate
    queries per call; the platform dashboard doesn't need sub-minute
    freshness.
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    CACHE_KEY = "platform_metrics_v2"
    CACHE_TTL = 60  # seconds

    def get(self, request):
        cached = cache.get(self.CACHE_KEY)
        if cached is not None:
            return Response(cached)

        from datetime import timedelta

        from django.db.models import Count, Q

        from apps.assessments.models import Assessment
        from apps.exam_engine.models import ExamAttempt

        # ---- Tenant counts ----
        tenant_counts = {
            row["status"]: row["count"]
            for row in Tenant.objects.values("status").annotate(count=Count("id"))
        }
        total_users = User.objects.filter(tenant__isnull=False).count()
        demo_requests_new = DemoRequest.objects.filter(status=DemoRequest.Status.NEW).count()

        # ---- Exam-level metrics ----
        now = timezone.now()
        today = timezone.localdate()
        week_ago = now - timedelta(days=7)

        published_assessments = Assessment.objects.filter(
            status=Assessment.Status.PUBLISHED
        ).count()

        attempts_in_progress_now = ExamAttempt.objects.filter(
            status=ExamAttempt.Status.IN_PROGRESS,
            expires_at__gt=now,
        ).count()

        pending_grading = ExamAttempt.objects.filter(status=ExamAttempt.Status.SUBMITTED).count()

        submissions_this_week = ExamAttempt.objects.filter(
            submitted_at__gte=week_ago,
        ).count()

        submissions_today = ExamAttempt.objects.filter(
            submitted_at__date=today,
        ).count()

        suspicious_attempts_week = (
            ExamAttempt.objects.filter(
                submitted_at__gte=week_ago,
                events__isnull=False,
            )
            .distinct()
            .count()
        )

        # ---- Per-tenant exam usage (top 10 by submissions) ----
        top_tenants = (
            Tenant.objects.annotate(
                published_exams=Count(
                    "assessments",
                    filter=Q(assessments__status=Assessment.Status.PUBLISHED),
                    distinct=True,
                ),
                attempts=Count("assessments__attempts", distinct=True),
                submissions=Count(
                    "assessments__attempts",
                    filter=Q(assessments__attempts__submitted_at__isnull=False),
                    distinct=True,
                ),
            )
            .filter(attempts__gt=0)
            .order_by("-submissions")[:10]
        )

        top_tenants_data = [
            {
                "id": str(t.id),
                "name": t.name,
                "status": t.status,
                "published_exams": t.published_exams,
                "attempts": t.attempts,
                "submissions": t.submissions,
            }
            for t in top_tenants
        ]

        data = {
            "tenants": {
                "total": sum(tenant_counts.values()),
                "lead": tenant_counts.get("LEAD", 0),
                "pending": tenant_counts.get("PENDING", 0),
                "trial": tenant_counts.get("TRIAL", 0),
                "active": tenant_counts.get("ACTIVE", 0),
                "suspended": tenant_counts.get("SUSPENDED", 0),
                "churned": tenant_counts.get("CHURNED", 0),
            },
            "total_users": total_users,
            "demo_requests_new": demo_requests_new,
            "exams": {
                "published_total": published_assessments,
                "in_progress_now": attempts_in_progress_now,
                "pending_grading": pending_grading,
                "submissions_today": submissions_today,
                "submissions_this_week": submissions_this_week,
                "suspicious_attempts_week": suspicious_attempts_week,
            },
            "top_tenants": top_tenants_data,
            "business": _business_metrics(now),
            "generated_at": now,
        }
        cache.set(self.CACHE_KEY, data, self.CACHE_TTL)
        return Response(data)


class PlatformDemoRequestViewSet(UUIDLookupMixin, viewsets.ModelViewSet):
    """/platform/demo-requests/ — review inbound leads.

    M6 fix: removed `patch` from `http_method_names`. The serializer is
    fully read-only, so PATCH used to return 200 with no changes — a
    silent no-op endpoint. Status updates go through `update_status`
    (POST) instead.
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    queryset = DemoRequest.objects.all()
    serializer_class = DemoRequestAdminSerializer
    http_method_names = ["get", "delete"]

    def destroy(self, request, pk=None):
        """Archive a DECLINED lead: hidden from lists, row kept for audit.
        Open/converted leads can never be archived away."""
        demo = self.get_object()
        if demo.status == DemoRequest.Status.ARCHIVED:
            return Response(
                {"error": {"status": 400, "detail": "هذا الطلب مؤرشف بالفعل."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if demo.status != DemoRequest.Status.DECLINED:
            return Response(
                {"error": {"status": 400,
                           "detail": "لا يمكن أرشفة إلا طلب مرفوض ومغلق."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        demo.status = DemoRequest.Status.ARCHIVED
        demo.reviewed_by = request.user
        demo.reviewed_at = timezone.now()
        demo.save(update_fields=["status", "reviewed_by", "reviewed_at", "updated_at"])
        log_action(
            actor=request.user, action="platform.demo_request_archived",
            obj=demo, metadata={"from": "DECLINED", "school_name": demo.school_name},
        )
        return Response(DemoRequestAdminSerializer(demo).data)

    def get_queryset(self):
        qs = (
            super()
            .get_queryset()
            .select_related("desired_plan", "reviewed_by", "converted_tenant")
        )
        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        elif self.action == "list":
            qs = qs.exclude(status=DemoRequest.Status.ARCHIVED)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(school_name__icontains=search)
                | Q(contact_name__icontains=search)
                | Q(email__icontains=search)
                | Q(phone__icontains=search)
                | Q(desired_plan_name__icontains=search)
            )
        return qs

    @action(detail=True, methods=["post"])
    def update_status(self, request, pk=None):
        demo = self.get_object()
        serializer = DemoRequestUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_status = serializer.validated_data["status"]

        if demo.status == DemoRequest.Status.CONVERTED:
            return Response(
                {"error": {"status": 400, "detail": "تم تحويل هذا الطلب بالفعل ولا يمكن تغيير حالته."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if new_status == DemoRequest.Status.CONVERTED:
            # Conversion must create the tenant + subscription; it goes
            # through POST /platform/tenants/ with demo_request_id.
            return Response(
                {
                    "error": {
                        "status": 400,
                        "detail": "التحويل يتم بإنشاء المؤسسة من صفحة إنشاء مؤسسة، وليس بتغيير الحالة فقط.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        allowed_transitions = {
            DemoRequest.Status.NEW: {
                DemoRequest.Status.NEW,
                DemoRequest.Status.CONTACTED,
                DemoRequest.Status.DECLINED,
            },
            DemoRequest.Status.CONTACTED: {
                DemoRequest.Status.CONTACTED,
                DemoRequest.Status.DECLINED,
            },
            DemoRequest.Status.DECLINED: {
                DemoRequest.Status.DECLINED,
                DemoRequest.Status.CONTACTED,
            },
        }
        if new_status not in allowed_transitions.get(demo.status, set()):
            return Response(
                {
                    "error": {
                        "status": 400,
                        "detail": "انتقال حالة طلب العرض غير منطقي من الحالة الحالية.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if new_status == DemoRequest.Status.DECLINED and not (
            serializer.validated_data.get("decline_reason") or demo.decline_reason
        ).strip():
            return Response(
                {
                    "error": {
                        "status": 400,
                        "detail": "اكتب سبب رفض طلب العرض حتى يكون القرار موثقًا.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        old_status = demo.status
        demo.status = new_status
        if "notes" in serializer.validated_data:
            demo.notes = serializer.validated_data["notes"]
        if new_status == DemoRequest.Status.DECLINED:
            demo.decline_reason = serializer.validated_data.get("decline_reason", "")
        elif "decline_reason" in serializer.validated_data:
            demo.decline_reason = serializer.validated_data["decline_reason"]
        demo.reviewed_by = request.user
        demo.reviewed_at = timezone.now()
        demo.save(
            update_fields=[
                "status",
                "notes",
                "decline_reason",
                "reviewed_by",
                "reviewed_at",
                "updated_at",
            ]
        )
        log_action(
            actor=request.user,
            action=f"platform.demo_request_{new_status.lower()}",
            obj=demo,
            metadata={
                "from": old_status,
                "to": new_status,
                "decline_reason": demo.decline_reason,
            },
        )
        return Response(DemoRequestAdminSerializer(demo).data)


class PublicDemoRequestView(APIView):
    """POST /api/v1/demo-requests/ — public, no auth."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "demo_request"

    def post(self, request):
        serializer = DemoRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        demo = serializer.save()
        return Response(
            {
                "id": str(demo.id),
                "detail": "تم استلام طلبك، وسيتواصل معك صاحب المنصة بعد مراجعته.",
            },
            status=status.HTTP_201_CREATED,
        )


class PlatformBrandingView(APIView):
    """GET public / PATCH platform-owner-only white-label settings."""

    def get_authenticators(self):
        # Public GET must never fail because a visitor's browser still
        # holds an expired token: with default JWT auth, DRF rejects an
        # invalid Authorization header with 401 before AllowAny runs,
        # and the homepage silently fell back to default texts — saved
        # white-label changes then never appeared publicly.
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return []
        return super().get_authenticators()

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [AllowAny()]
        return [IsAuthenticated(), IsPlatformAdmin()]

    def get(self, request):
        from .models import PlatformBranding
        b = PlatformBranding.load()
        fields = ["platform_name","logo_url","primary_color","accent_color","secondary_color","hero_image_url","dashboard_image_url","carousel_slides","carousel_autoplay","carousel_interval_seconds","carousel_transition_ms","hero_eyebrow","hero_title","hero_subtitle","hero_cta_label","hero_secondary_label","dashboard_welcome","dashboard_subtitle","institution_title","institution_subtitle","institution_cards","benefits","final_cta_title","final_cta_subtitle","final_cta_label","footer_text","social_links","pricing_title","pricing_subtitle","pricing_note","contact_email","contact_phone","announcements","about_title","about_intro","about_sections","copy_texts","default_currency","trial_enabled","trial_default_days","trial_max_days"]
        data = {f: getattr(b, f) for f in fields}
        from .copy_texts import DEFAULT_COPY_TEXTS
        data["copy_texts"] = {**DEFAULT_COPY_TEXTS, **(b.copy_texts or {})}
        response = Response(data)
        # White-label edits must reflect on the public homepage at once;
        # no browser/CDN copy of this payload may outlive a save.
        response["Cache-Control"] = "no-store"
        return response

    def patch(self, request):
        from .models import PlatformBranding
        from .serializers import PlatformBrandingSerializer
        serializer = PlatformBrandingSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        b = PlatformBranding.load()
        for field, value in serializer.validated_data.items():
            setattr(b, field, value)
        if serializer.validated_data:
            b.save(update_fields=[*serializer.validated_data.keys(), "updated_at"])
            log_action(actor=request.user, action="platform.branding_updated",
                       metadata={"fields": list(serializer.validated_data.keys())})
        return self.get(request)


class PlatformEmailSettingsView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def _data(self, branding):
        return {
            "contact_email": branding.contact_email,
            "smtp_enabled": branding.smtp_enabled,
            "smtp_host": branding.smtp_host,
            "smtp_port": branding.smtp_port,
            "smtp_username": branding.smtp_username,
            "smtp_from_email": branding.smtp_from_email,
            "smtp_use_tls": branding.smtp_use_tls,
            "smtp_password_set": bool(branding.smtp_password_encrypted),
        }

    def get(self, request):
        from .models import PlatformBranding

        return Response(self._data(PlatformBranding.load()))

    def patch(self, request):
        from apps.common.emailing import encrypt_secret

        from .models import PlatformBranding

        serializer = PlatformEmailSettingsSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        branding = PlatformBranding.load()
        data = dict(serializer.validated_data)
        password = data.pop("smtp_password", None)
        clear_password = data.pop("clear_smtp_password", False)
        merged = {
            "smtp_enabled": data.get("smtp_enabled", branding.smtp_enabled),
            "smtp_host": data.get("smtp_host", branding.smtp_host),
            "smtp_port": data.get("smtp_port", branding.smtp_port),
            "smtp_username": data.get("smtp_username", branding.smtp_username),
            "smtp_from_email": data.get("smtp_from_email", branding.smtp_from_email),
            "smtp_use_tls": data.get("smtp_use_tls", branding.smtp_use_tls),
        }
        if merged["smtp_port"] == 465:
            # 465 is implicit SSL in the mail layer; STARTTLS must not also
            # be requested or Django raises a connection configuration error.
            merged["smtp_use_tls"] = False
            data["smtp_use_tls"] = False
        if merged["smtp_port"] == 587 and not merged["smtp_use_tls"]:
            return Response(
                {"detail": "منفذ 587 يتطلب تفعيل TLS (STARTTLS)."}, status=400
            )
        password_available = bool(password) or (
            bool(branding.smtp_password_encrypted) and not clear_password
        )
        if merged["smtp_enabled"] and not (
            merged["smtp_host"]
            and merged["smtp_from_email"]
            and merged["smtp_username"]
            and password_available
        ):
            return Response(
                {
                    "detail": (
                        "قبل تفعيل الإرسال أكمل خادم SMTP وبريد الإرسال "
                        "واسم المستخدم وكلمة مرور التطبيق."
                    )
                },
                status=400,
            )
        for field, value in data.items():
            setattr(branding, field, value)
        if clear_password:
            branding.smtp_password_encrypted = ""
        elif password:
            branding.smtp_password_encrypted = encrypt_secret(password)
        # Contact email and From email are separate owner-controlled values;
        # changing one must never silently overwrite the other.
        branding.save()
        log_action(
            actor=request.user,
            action="platform.email_settings_updated",
            metadata={
                "fields": list(data.keys()),
                "password_changed": bool(password or clear_password),
            },
        )
        return Response(self._data(branding))

    def post(self, request):
        from django.core.exceptions import ValidationError as DjangoValidationError
        from django.core.validators import validate_email

        from apps.common.emailing import email_disabled, send_platform_mail

        from .models import PlatformBranding

        throttle_key = f"platform-email-test:{request.user.id}"
        attempts = cache.get(throttle_key, 0)
        if attempts >= 5:
            return Response(
                {"detail": "تم تجاوز حد رسائل الاختبار مؤقتًا. حاول بعد ساعة."},
                status=429,
            )
        branding = PlatformBranding.load()
        recipient = (request.data.get("to") or branding.contact_email or "").strip()
        try:
            validate_email(recipient)
        except DjangoValidationError:
            return Response({"detail": "اكتب بريدًا صحيحًا للاختبار."}, status=400)
        cache.set(throttle_key, attempts + 1, timeout=3600)
        if email_disabled():
            return Response(
                {
                    "detail": (
                        "الإرسال غير مفعّل بعد: فعّل SMTP واحفظ "
                        "كلمة مرور التطبيق أولًا."
                    )
                },
                status=400,
            )
        try:
            sent = send_platform_mail(
                "رسالة اختبار — منصة التعلم الذكية",
                "نجح إعداد بريد المنصة. هذه رسالة اختبار من لوحة تحكم صاحب المنصة.",
                [recipient],
            )
        except Exception as exc:
            import smtplib

            if isinstance(exc, smtplib.SMTPAuthenticationError):
                detail = (
                    "رفض خادم البريد تسجيل الدخول: راجع اسم مستخدم SMTP "
                    "وكلمة مرور التطبيق (App Password) ثم احفظ وحاول مجددًا."
                )
            elif isinstance(exc, (smtplib.SMTPException, OSError)):
                detail = (
                    "تعذّر الاتصال بخادم SMTP: راجع اسم الخادم والمنفذ "
                    "وإعداد TLS ثم احفظ وحاول مجددًا."
                )
            else:
                detail = (
                    "فشل الإرسال. راجع خادم SMTP وكلمة مرور التطبيق "
                    "وإعدادات الأمان."
                )
            return Response({"detail": detail}, status=502)
        if sent != 1:
            return Response({"detail": "لم يتم إرسال رسالة الاختبار."}, status=502)
        log_action(
            actor=request.user,
            action="platform.email_test_sent",
            metadata={"to": recipient},
        )
        return Response({"detail": f"تم إرسال رسالة اختبار إلى {recipient}"})
