from decimal import Decimal

from django.db import transaction
from django.db.models import DecimalField, F, OuterRef, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import ParentChild, User
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember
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


def _row(c, today):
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
        "remaining": str(c.net_amount - c.paid),
        "due_date": c.due_date.isoformat(),
        "status": c.status_for(c.paid, today),
    }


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
            qs = qs.filter(student_id=sid)
        # status filter runs in the database BEFORE the 500-row cap, otherwise a filter would
        # silently miss rows beyond the first 500
        st = request.query_params.get("status")
        if st == "PAID":
            qs = qs.filter(paid__gte=F("amount") - F("discount_amount"))
        elif st == "OVERDUE":
            qs = qs.filter(paid__lt=F("amount") - F("discount_amount"), due_date__lt=today)
        elif st == "PARTIAL":
            qs = qs.filter(paid__gt=0, paid__lt=F("amount") - F("discount_amount"), due_date__gte=today)
        elif st == "UNPAID":
            qs = qs.filter(paid=0, due_date__gte=today)
        return Response([_row(c, today) for c in qs.order_by("due_date")[:500]])

    @transaction.atomic
    def post(self, request):
        s = ChargeSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d, t = s.validated_data, request.tenant
        if d.get("student_id"):
            ids = list(
                User.objects.filter(tenant=t, role="STUDENT", pk=d["student_id"]).values_list(
                    "id", flat=True
                )
            )
        else:
            ids = list(
                Enrollment.objects.for_tenant(t)
                .filter(group_id=d["group_id"], status=Enrollment.Status.ACTIVE)
                .values_list("student_id", flat=True)
                .distinct()
            )
        if not ids:
            return Response({"detail": "لا يوجد طلاب مطابقون."}, status=status.HTTP_400_BAD_REQUEST)
        # A double click (or a repeated bulk run) must not bill the same item twice.
        already = set(
            FeeCharge.objects.for_tenant(t)
            .filter(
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
        from apps.notifications.services import notify_many

        students = list(User.objects.filter(tenant=t, id__in=ids, is_active=True))
        parent_ids = ParentChild.objects.filter(tenant=t, student_id__in=ids).values_list(
            "parent_id", flat=True
        )
        parents = list(User.objects.filter(tenant=t, id__in=parent_ids, is_active=True))
        net = d["amount"] - d["discount_amount"]
        notify_many(
            students + parents, "FEE_DUE", f"رسوم مستحقة: {d['title']}",
            f"المبلغ المستحق {net} — الاستحقاق {d['due_date']}", "/fees",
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
        remaining = charge.net_amount - charge.paid_total()
        if d["amount"] > remaining:
            return Response(
                {"detail": f"المبلغ أكبر من المتبقي ({remaining})."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if d.get("paid_on") and d["paid_on"] > timezone.localdate():
            return Response(
                {"detail": "تاريخ الدفع في المستقبل."}, status=status.HTTP_400_BAD_REQUEST
            )
        payment = FeePayment.objects.create(
            tenant=request.tenant, charge=charge, amount=d["amount"],
            paid_on=d.get("paid_on") or timezone.localdate(), method=d["method"],
            reference=d["reference"], recorded_by=request.user,
        )  # fmt: skip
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
        charges = list(_annotated(FeeCharge.objects.for_tenant(t).select_related("student")))
        gross = sum((c.amount for c in charges), Decimal("0"))
        discounts = sum((c.discount_amount for c in charges), Decimal("0"))
        billed = gross - discounts
        collected = sum((c.paid for c in charges), Decimal("0"))
        by_status = {"PAID": 0, "PARTIAL": 0, "UNPAID": 0, "OVERDUE": 0}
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
                "collection_rate": round(float(100 * collected / billed), 1) if billed else None,
                "by_status": by_status,
                "top_overdue": [_row(c, today) for c in overdue[:10]],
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
            .filter(student_id__in=student_ids)
            .select_related("student")
        )
        return Response([_row(c, today) for c in qs.order_by("due_date")])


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
                    lines.append(f"- {name}: {c.title}، المتبقي {rem}، كان الاستحقاق {c.due_date}")
            pname = f"{p['parent'].first_name} {p['parent'].last_name}".strip()
            text = (
                f"السلام عليكم {pname}،\nنود تذكيركم بوجود رسوم دراسية متأخرة:\n"
                + "\n".join(lines)
                + f"\nالإجمالي المتبقي: {total}.\nنرجو التفضل بالسداد أو التواصل مع الإدارة إن كان هناك أي استفسار. شكرًا لكم."
            )
            drafts.append({"parent_id": str(p["parent"].id), "parent": pname, "total": str(total),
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
        if not allowed:
            return Response({"detail": "غير مسموح."}, status=status.HTTP_403_FORBIDDEN)
        today = timezone.localdate()
        row = _row(charge, today)
        row.update({
            "school": request.tenant.name,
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
        if charge.paid_total() > 0:
            return Response(
                {"detail": "لا يمكن تغيير جدول التقسيط بعد تسجيل دفعات."}, status=400
            )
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
