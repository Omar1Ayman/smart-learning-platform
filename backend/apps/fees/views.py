import uuid
from decimal import Decimal

from django.db import transaction
from django.db.models import DecimalField, F, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import ParentChild, User
from apps.audit.services import log_action
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember
from apps.common.utils import arabic_date, arabic_money
from apps.people.models import Enrollment

from .models import FeeCharge, FeeInstallment, FeePayment, _doc_number

ADMIN = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN")]
MONEY = dict(
    max_digits=10, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("99999999")
)


def _annotated(qs):
    paid = (
        FeePayment.objects.filter(charge=OuterRef("pk"))
        .values("charge")
        .annotate(s=Sum("amount"))
        .values("s")
    )
    return qs.annotate(
        paid=Coalesce(
            Subquery(paid, output_field=DecimalField()),
            Value(Decimal("0")),
            output_field=DecimalField(),
        )
    )


def tenant_currency(tenant) -> str:
    """School currency from tenant settings (finance_policy.currency),
    never hardcoded per-row; EGP default for existing tenants."""
    policy = {}
    if tenant is not None and hasattr(tenant, "get_policy"):
        policy = tenant.get_policy("finance_policy") or {}
    raw = str(policy.get("currency") or "").strip().upper()
    return raw if len(raw) == 3 and raw.isalpha() else "EGP"


def _search(qs, request):
    q = (request.query_params.get("q") or request.query_params.get("search") or "").strip()[:100]
    if q:
        qs = qs.filter(
            Q(title__icontains=q) | Q(invoice_number__icontains=q)
            | Q(student__first_name__icontains=q) | Q(student__last_name__icontains=q)
            | Q(student__student_code__icontains=q)
        )
    return qs


def _paginate(qs, request, today, currency):
    """List by default (back-compat); envelope when page/page_size given."""
    qs = qs.order_by("due_date", "created_at")
    if "page" not in request.query_params and "page_size" not in request.query_params:
        return Response([_row(c, today, currency) for c in qs[:500]])
    try:
        page = max(int(request.query_params.get("page", 1)), 1)
        page_size = min(max(int(request.query_params.get("page_size", 50)), 1), 200)
    except (TypeError, ValueError):
        return Response({"detail": "ترقيم صفحات غير صالح."}, status=400)
    total = qs.count()
    start = (page - 1) * page_size
    rows = [_row(c, today, currency) for c in qs[start:start + page_size]]
    return Response({
        "count": total, "page": page, "page_size": page_size,
        "pages": (total + page_size - 1) // page_size if total else 0,
        "currency": currency, "results": rows,
    })


def _row(c, today, currency="EGP"):
    return {
        "id": str(c.id),
        "student_id": str(c.student_id),
        "student": f"{c.student.first_name} {c.student.last_name}".strip(),
        "title": c.title,
        "amount": str(c.amount),
        "discount_amount": str(c.discount_amount),
        "discount_reason": c.discount_reason,
        "net_amount": str(c.net_amount),
        "invoice_number": c.invoice_number,
        "paid": str(c.paid),
        # A cancelled invoice owes nothing; payments stay on record.
        "remaining": "0" if c.is_cancelled else str(c.net_amount - c.paid),
        "cancelled_at": c.cancelled_at.isoformat() if c.cancelled_at else None,
        "cancel_reason": c.cancel_reason,
        "due_date": c.due_date.isoformat(),
        "status": c.status_for(c.paid, today),
        "currency": currency,
        "student_code": c.student.student_code or "",
    }



def _apply_status(qs, request, today):
    st = request.query_params.get("status")
    if not st:
        return qs, None
    net = F("amount") - F("discount_amount")
    if st == "CANCELLED":
        return qs.filter(cancelled_at__isnull=False), None
    qs = qs.filter(cancelled_at__isnull=True)
    if st == "PAID":
        return qs.filter(paid__gte=net), None
    if st == "OVERDUE":
        return qs.filter(paid__lt=net, due_date__lt=today), None
    if st == "PARTIAL":
        return qs.filter(paid__gt=0, paid__lt=net, due_date__gte=today), None
    if st == "UNPAID":
        return qs.filter(paid=0, due_date__gte=today), None
    return qs, Response({"detail": "حالة رسوم غير صالحة."}, status=400)


class ChargeSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=150)
    amount = serializers.DecimalField(**MONEY)
    due_date = serializers.DateField()
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    discount_amount = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, default=Decimal("0"),
        min_value=Decimal("0"),
    )
    discount_reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    student_id = serializers.UUIDField(required=False)
    group_id = serializers.UUIDField(required=False)

    def validate(self, a):
        if bool(a.get("student_id")) == bool(a.get("group_id")):
            raise serializers.ValidationError("حدد طالبًا واحدًا أو مجموعة (وليس الاثنين).")
        if a.get("discount_amount", Decimal("0")) > a["amount"]:
            raise serializers.ValidationError("الخصم أكبر من مبلغ الرسوم.")
        if a.get("discount_amount", Decimal("0")) > 0 and not a.get("discount_reason"):
            raise serializers.ValidationError("اذكر سبب الخصم (منحة/أخوة/….).")
        return a


class ChargesView(TenantContextMixin, APIView):
    """GET /fees/charges/?status=&student= | POST creates a charge for a student or for
    every active student in a group (records only, nothing is charged anywhere)."""

    permission_classes = ADMIN

    def get(self, request):
        t, today = request.tenant, timezone.localdate()
        qs = _annotated(FeeCharge.objects.for_tenant(t).select_related("student"))
        if sid := request.query_params.get("student"):
            try:
                sid = uuid.UUID(sid)
            except (TypeError, ValueError, AttributeError):
                return Response({"detail": "معرّف الطالب غير صالح."}, status=400)
            qs = qs.filter(student_id=sid)
        # Status/search filters run in the database before pagination/caps.
        qs, error = _apply_status(qs, request, today)
        if error:
            return error
        return _paginate(_search(qs, request), request, today, tenant_currency(t))

    @transaction.atomic
    def post(self, request):
        s = ChargeSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d, t = s.validated_data, request.tenant
        if d.get("student_id"):
            ids = list(
                User.objects.filter(tenant=t, role="STUDENT", is_active=True, pk=d["student_id"]).values_list(
                    "id", flat=True
                )
            )
        else:
            ids = list(
                Enrollment.objects.for_tenant(t)
                .filter(group_id=d["group_id"], status=Enrollment.Status.ACTIVE, student__is_active=True)
                .values_list("student_id", flat=True)
                .distinct()
            )
        if not ids:
            return Response({"detail": "لا يوجد طلاب مطابقون."}, status=status.HTTP_400_BAD_REQUEST)
        # A double click (or a repeated bulk run) must not bill the same item twice.
        already = set(
            FeeCharge.objects.for_tenant(t)
            .filter(
                cancelled_at__isnull=True,
                student_id__in=ids,
                title=d["title"],
                amount=d["amount"],
                discount_amount=d["discount_amount"],
                due_date=d["due_date"],
            )
            .values_list("student_id", flat=True)
        )
        skipped = len(already)
        ids = [i for i in ids if i not in already]
        if not ids:
            return Response(
                {"detail": "هذا البند مسجَّل بالفعل لكل هؤلاء الطلاب."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # bulk_create skips save(), so invoice numbers are assigned here.
        charges = [
            FeeCharge(
                tenant=t, student_id=i, title=d["title"], amount=d["amount"],
                discount_amount=d["discount_amount"], discount_reason=d["discount_reason"],
                invoice_number=_doc_number("INV"), due_date=d["due_date"], note=d["note"],
            )
            for i in ids
        ]
        FeeCharge.objects.bulk_create(charges)
        log_action(actor=request.user, tenant=t, action="fee_charge.created", obj=charges[0],
                   metadata={"count": len(charges), "title": d["title"], "amount": str(d["amount"]),
                             "discount_amount": str(d["discount_amount"])})
        from apps.notifications.services import notify_many

        students = list(User.objects.filter(tenant=t, id__in=ids, is_active=True))
        parent_ids = ParentChild.objects.filter(tenant=t, student_id__in=ids).values_list(
            "parent_id", flat=True
        )
        parents = list(User.objects.filter(tenant=t, id__in=parent_ids, is_active=True))
        net = d["amount"] - d["discount_amount"]
        notify_many(
            students + parents, "FEE_DUE", f"رسوم مستحقة: {d['title']}",
            f"المبلغ المستحق {arabic_money(net, tenant_currency(t))} — "
            f"الاستحقاق {arabic_date(d['due_date'])}", "/fees",
        )
        out = {"created": len(ids)}
        if skipped:
            out["skipped"] = skipped
        return Response(out, status=status.HTTP_201_CREATED)


class PaymentSerializer(serializers.Serializer):
    amount = serializers.DecimalField(**MONEY)
    paid_on = serializers.DateField(required=False)
    method = serializers.ChoiceField(choices=FeePayment.Method.choices, default="CASH")
    reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")


class PaymentView(TenantContextMixin, APIView):
    permission_classes = ADMIN

    @transaction.atomic
    def post(self, request, pk):
        s = PaymentSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        # lock the charge row so two simultaneous payments cannot overpay it
        charge = get_object_or_404(
            FeeCharge.objects.for_tenant(request.tenant).select_for_update(), pk=pk
        )
        if charge.is_cancelled:
            return Response(
                {"detail": "هذه الفاتورة ملغاة، فلا يمكن تسجيل دفعة عليها."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Pentest F1: replay protection via Idempotency-Key header or a
        # non-empty reference — same charge+key returns the original receipt.
        idem = (request.headers.get("Idempotency-Key") or "").strip()[:80]
        ref = d["reference"] or (f"idem:{idem}" if idem else "")
        if ref:
            existing = FeePayment.objects.filter(tenant=request.tenant, charge=charge, reference=ref).first()
            if existing:
                return Response(
                    {"remaining": str(charge.net_amount - charge.paid_total()),
                     "receipt_number": existing.receipt_number,
                     "invoice_number": charge.invoice_number, "duplicate": True},
                    status=status.HTTP_200_OK,
                )
        remaining = charge.net_amount - charge.paid_total()
        if d["amount"] > remaining:
            return Response(
                {"detail": "المبلغ أكبر من المتبقي "
                           f"({arabic_money(remaining, tenant_currency(request.tenant))})."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if d.get("paid_on") and d["paid_on"] > timezone.localdate():
            return Response(
                {"detail": "تاريخ الدفع في المستقبل."}, status=status.HTTP_400_BAD_REQUEST
            )
        payment = FeePayment.objects.create(
            tenant=request.tenant, charge=charge, amount=d["amount"],
            paid_on=d.get("paid_on") or timezone.localdate(), method=d["method"],
            reference=ref, recorded_by=request.user,
        )  # fmt: skip
        log_action(actor=request.user, tenant=request.tenant, action="fee_payment.recorded",
                   obj=payment, metadata={"amount": str(d["amount"]), "method": d["method"],
                                          "invoice_number": charge.invoice_number})
        return Response(
            {"remaining": str(remaining - d["amount"]),
             "receipt_number": payment.receipt_number,
             "invoice_number": charge.invoice_number},
            status=status.HTTP_201_CREATED,
        )


class SummaryView(TenantContextMixin, APIView):
    """GET /fees/summary/ — totals, overdue list head, collection rate."""

    permission_classes = ADMIN

    def get(self, request):
        t, today = request.tenant, timezone.localdate()
        all_charges = list(_annotated(FeeCharge.objects.for_tenant(t).select_related("student")))
        charges = [c for c in all_charges if not c.is_cancelled]
        cancelled = [c for c in all_charges if c.is_cancelled]
        gross = sum((c.amount for c in charges), Decimal("0"))
        discounts = sum((c.discount_amount for c in charges), Decimal("0"))
        billed = gross - discounts
        collected = sum((c.paid for c in charges), Decimal("0"))
        by_status = {"PAID": 0, "PARTIAL": 0, "UNPAID": 0, "OVERDUE": 0,
                     "CANCELLED": len(cancelled)}
        overdue = []
        for c in charges:
            st = c.status_for(c.paid, today)
            by_status[st] += 1
            if st == "OVERDUE":
                overdue.append(c)
        overdue.sort(key=lambda c: c.net_amount - c.paid, reverse=True)
        return Response(
            {
                "gross": str(gross),
                "discounts": str(discounts),
                "billed": str(billed),
                "collected": str(collected),
                "outstanding": str(billed - collected),
                "cancelled_count": len(cancelled),
                "cancelled_amount": str(sum((c.net_amount for c in cancelled), Decimal("0"))),
                "paid_on_cancelled": str(sum((c.paid for c in cancelled), Decimal("0"))),
                "collection_rate": round(float(100 * collected / billed), 1) if billed else None,
                "by_status": by_status,
                "currency": tenant_currency(t),
                "top_overdue": [_row(c, today, tenant_currency(t)) for c in overdue[:10]],
            }
        )


class MyFeesView(TenantContextMixin, APIView):
    """GET /fees/my/ — student: own fees; parent: linked children's fees
    (optionally narrowed with ?student=<linked child id>). Read-only."""

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("PARENT", "STUDENT")]

    def get(self, request):
        t, today = request.tenant, timezone.localdate()
        if request.user.role == "STUDENT":
            student_ids = [request.user.id]
        else:
            kids = list(
                ParentChild.objects.filter(tenant=t, parent=request.user).values_list(
                    "student_id", flat=True
                )
            )
            sid = request.query_params.get("student")
            if sid:
                # unlinked id simply yields no rows (no existence leak)
                student_ids = [k for k in kids if str(k) == sid]
            else:
                student_ids = kids
        qs = _annotated(
            FeeCharge.objects.for_tenant(t)
            .filter(student_id__in=student_ids, cancelled_at__isnull=True)
            .select_related("student")
        )
        qs, error = _apply_status(qs, request, today)
        if error:
            return error
        return _paginate(_search(qs, request), request, today, tenant_currency(t))


class ReminderDraftsView(TenantContextMixin, APIView):
    """GET /fees/reminders/ — DRAFT reminder texts for parents with overdue fees, largest balance
    first. Nothing is sent: the school copies the text. Students with no linked parent are
    counted separately so no overdue balance is silently skipped."""

    permission_classes = ADMIN

    def get(self, request):
        t, today = request.tenant, timezone.localdate()
        overdue = [
            c
            for c in _annotated(FeeCharge.objects.for_tenant(t).select_related("student"))
            if c.status_for(c.paid, today) == "OVERDUE"
        ]
        by_student = {}
        for c in overdue:
            by_student.setdefault(c.student_id, []).append(c)
        links = ParentChild.objects.filter(tenant=t, student_id__in=by_student).select_related(
            "parent"
        )
        parents = {}
        linked = set()
        for l in links:
            linked.add(l.student_id)
            parents.setdefault(l.parent_id, {"parent": l.parent, "students": set()})[
                "students"
            ].add(l.student_id)
        drafts = []
        for p in parents.values():
            lines, total = [], Decimal("0")
            for sid in sorted(p["students"], key=str):
                for c in by_student[sid]:
                    rem = c.net_amount - c.paid
                    total += rem
                    name = f"{c.student.first_name} {c.student.last_name}".strip()
                    lines.append(f"- {name}: {c.title}، المتبقي {arabic_money(rem, tenant_currency(t))}، كان الاستحقاق {arabic_date(c.due_date)}")
            pname = f"{p['parent'].first_name} {p['parent'].last_name}".strip()
            text = (
                f"السلام عليكم {pname}،\nنود تذكيركم بوجود رسوم دراسية متأخرة:\n"
                + "\n".join(lines)
                + f"\nالإجمالي المتبقي: {arabic_money(total, tenant_currency(t))}.\nنرجو التفضل بالسداد أو التواصل مع الإدارة إن كان هناك أي استفسار. شكرًا لكم."
            )
            drafts.append({"parent_id": str(p["parent"].id), "parent": pname, "total": str(total), "currency": tenant_currency(t),
                           "message": text, "sent": False})  # fmt: skip
        drafts.sort(key=lambda d: Decimal(d["total"]), reverse=True)
        return Response(
            {"drafts": drafts, "students_without_parent": len(set(by_student) - linked)}
        )


def _installment_rows(charge, paid):
    """FIFO allocation of payments across the installment schedule."""
    rows, remaining_paid, today = [], paid, timezone.localdate()
    for inst in charge.installments.all():
        covered = min(max(remaining_paid, Decimal("0")), inst.amount)
        remaining_paid -= covered
        if covered >= inst.amount:
            st = "PAID"
        elif inst.due_date < today:
            st = "OVERDUE"
        elif covered > 0:
            st = "PARTIAL"
        else:
            st = "UNPAID"
        rows.append({
            "id": str(inst.id), "sequence": inst.sequence,
            "amount": str(inst.amount), "paid": str(covered),
            "remaining": str(inst.amount - covered),
            "due_date": inst.due_date.isoformat(), "status": st,
        })
    return rows


class InvoiceView(TenantContextMixin, APIView):
    """GET /fees/charges/<id>/invoice/ — printable invoice + receipts +
    installment schedule. Admin, or the student/parent it belongs to."""

    permission_classes = [IsAuthenticated, IsTenantMember]

    def get(self, request, pk):
        charge = get_object_or_404(
            _annotated(FeeCharge.objects.for_tenant(request.tenant).select_related("student")),
            pk=pk,
        )
        role = request.user.role
        allowed = role in ("OWNER", "ADMIN") or (
            role == "STUDENT" and charge.student_id == request.user.id
        ) or (
            role == "PARENT"
            and ParentChild.objects.filter(
                tenant=request.tenant, parent=request.user, student_id=charge.student_id
            ).exists()
        )
        if charge.is_cancelled and role not in ("OWNER", "ADMIN"):
            allowed = False
        if not allowed:
            return Response({"detail": "غير موجود."}, status=status.HTTP_404_NOT_FOUND)
        today = timezone.localdate()
        currency = tenant_currency(request.tenant)
        row = _row(charge, today, currency)
        guardian = ""
        if role == "STUDENT":
            guardian = charge.student.parent_name or ""
        elif role == "PARENT":
            guardian = (f"{request.user.first_name} {request.user.last_name}".strip()
                        or request.user.email or request.user.phone or "")
        else:
            link = ParentChild.objects.filter(
                tenant=request.tenant, student_id=charge.student_id, is_primary=True
            ).select_related("parent").first() or ParentChild.objects.filter(
                tenant=request.tenant, student_id=charge.student_id
            ).select_related("parent").first()
            if link:
                guardian = (f"{link.parent.first_name} {link.parent.last_name}".strip()
                            or link.parent.email or link.parent.phone or "")
        row.update({
            "school": request.tenant.name,
            "currency": currency,
            "guardian": guardian,
            "issued_on": charge.created_at.date().isoformat(),
            "note": charge.note,
            "payments": [
                {
                    "id": str(p.id), "receipt_number": p.receipt_number,
                    "amount": str(p.amount), "paid_on": p.paid_on.isoformat(),
                    "method": p.method, "reference": p.reference,
                }
                for p in charge.payments.all()
            ],
            "installments": _installment_rows(charge, charge.paid),
        })
        return Response(row)


class InstallmentsView(TenantContextMixin, APIView):
    """POST /fees/charges/<id>/installments/ {count, first_due, interval_days}
    — split the net amount into an installment schedule (replaces any
    existing schedule only while nothing has been paid)."""

    permission_classes = ADMIN

    @transaction.atomic
    def post(self, request, pk):
        charge = get_object_or_404(
            FeeCharge.objects.for_tenant(request.tenant).select_for_update(), pk=pk
        )
        if charge.is_cancelled:
            return Response({"detail": "هذه الفاتورة ملغاة."}, status=400)
        if charge.paid_total() > 0:
            return Response(
                {"detail": "لا يمكن تغيير جدول التقسيط بعد تسجيل دفعات."}, status=400
            )
        if isinstance(request.data.get("count"), bool) or isinstance(
            request.data.get("interval_days"), bool
        ):
            return Response({"detail": "عدد الأقساط غير صالح."}, status=400)
        try:
            count = int(request.data.get("count", 0))
            interval = int(request.data.get("interval_days", 30))
        except (TypeError, ValueError):
            return Response({"detail": "عدد الأقساط غير صالح."}, status=400)
        if not (2 <= count <= 24) or not (1 <= interval <= 366):
            return Response({"detail": "عدد الأقساط بين 2 و24."}, status=400)
        from datetime import date, timedelta

        try:
            first_due = date.fromisoformat(str(request.data.get("first_due")))
        except ValueError:
            return Response({"detail": "تاريخ أول قسط غير صالح."}, status=400)
        net = charge.net_amount
        base = (net / count).quantize(Decimal("0.01"))
        amounts = [base] * (count - 1) + [net - base * (count - 1)]
        if any(a <= 0 for a in amounts):
            return Response({"detail": "المبلغ أصغر من أن يُقسّط بهذا العدد."}, status=400)
        charge.installments.all().delete()
        FeeInstallment.objects.bulk_create([
            FeeInstallment(
                tenant=request.tenant, charge=charge, sequence=i + 1,
                amount=amounts[i], due_date=first_due + timedelta(days=interval * i),
            )
            for i in range(count)
        ])
        charge.refresh_from_db()
        return Response(
            {"installments": _installment_rows(charge, Decimal("0"))},
            status=status.HTTP_201_CREATED,
        )


class CancelChargeSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255, trim_whitespace=True)
    # Required explicit acknowledgement when money was already collected:
    # voiding a paid invoice implies a refund/credit outside the system.
    confirm_paid_void = serializers.BooleanField(required=False, default=False)

    def validate_reason(self, value):
        if len(value.strip()) < 3:
            raise serializers.ValidationError("اذكر سبب إلغاء الفاتورة.")
        return value.strip()


class CancelChargeView(TenantContextMixin, APIView):
    """POST /fees/charges/<id>/cancel/ {reason, confirm_paid_void?}

    Void, never delete: invoice + payments remain for audit, balances
    and the parent/student views exclude the charge. A fully/partially
    paid invoice additionally requires confirm_paid_void so collected
    money is never silently written off.
    """

    permission_classes = ADMIN

    @transaction.atomic
    def post(self, request, pk):
        s = CancelChargeSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        charge = get_object_or_404(
            FeeCharge.objects.for_tenant(request.tenant)
            .select_related("student").select_for_update(),
            pk=pk,
        )
        if charge.is_cancelled:
            return Response({"detail": "هذه الفاتورة ملغاة بالفعل."}, status=400)
        paid = charge.paid_total()
        if paid > 0 and not s.validated_data["confirm_paid_void"]:
            return Response(
                {"detail": "هذه الفاتورة عليها دفعات مسجلة "
                           f"({arabic_money(paid, tenant_currency(request.tenant))}). "
                           "إلغاؤها يعني ردّ المبلغ أو احتسابه رصيدًا للطالب؛ "
                           "أكّد الإلغاء صراحة للمتابعة.",
                 "code": "confirm_paid_void"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        charge.cancelled_at = timezone.now()
        charge.cancel_reason = s.validated_data["reason"]
        charge.cancelled_by = request.user
        charge.save(update_fields=["cancelled_at", "cancel_reason", "cancelled_by", "updated_at"])
        log_action(
            actor=request.user, tenant=request.tenant,
            action="fee_charge.cancelled", obj=charge,
            metadata={
                "invoice_number": charge.invoice_number,
                "reason": charge.cancel_reason,
                "net_amount": str(charge.net_amount),
                "paid_amount": str(paid),
                "student_id": str(charge.student_id),
            },
        )
        from apps.notifications.services import notify_many

        parent_ids = ParentChild.objects.filter(
            tenant=request.tenant, student_id=charge.student_id
        ).values_list("parent_id", flat=True)
        recipients = list(
            User.objects.filter(
                tenant=request.tenant,
                id__in=[charge.student_id, *parent_ids],
                is_active=True,
            )
        )
        notify_many(
            recipients, "SYSTEM", f"أُلغيت فاتورة: {charge.title}",
            "لم تعد هذه الفاتورة مستحقة. تواصلوا مع إدارة المدرسة إن كان "
            "قد سُدّد مبلغ عنها لترتيب الرد أو احتسابه رصيدًا.",
            "/fees",
        )
        annotated = _annotated(
            FeeCharge.objects.for_tenant(request.tenant).select_related("student")
        ).get(pk=charge.pk)
        return Response(_row(annotated, timezone.localdate(), tenant_currency(request.tenant)))
