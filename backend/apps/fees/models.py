"""School fee records. Tracking only: no payment gateway, no card data.

Phase 2: numbered invoices/receipts, discounts, and installment schedules.
`amount` is the gross charge; what the family actually owes is
`net_amount = amount - discount_amount`. All balances use the net amount.
"""

import secrets
from decimal import Decimal

from django.db import models
from django.db.models import Sum
from django.utils import timezone

from apps.common.models import TenantScopedModel


def _doc_number(prefix: str) -> str:
    return f"{prefix}-{timezone.localdate():%Y}-{secrets.token_hex(4).upper()}"


class FeeCharge(TenantScopedModel):
    student = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="fee_charges"
    )
    title = models.CharField(max_length=150)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_reason = models.CharField(max_length=255, blank=True, default="")
    invoice_number = models.CharField(max_length=30, blank=True, default="", db_index=True)
    due_date = models.DateField()
    note = models.CharField(max_length=255, blank=True, default="")
    # Cancellation is a void, never a delete: the invoice and any payments
    # stay on record for audit; balances/parent views exclude it.
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.CharField(max_length=255, blank=True, default="")
    cancelled_by = models.ForeignKey(
        "accounts.User", null=True, blank=True,
        on_delete=models.SET_NULL, related_name="+",
    )

    class Meta:
        ordering = ["due_date", "created_at"]
        indexes = [models.Index(fields=["tenant", "due_date"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="fee_amount_positive"),
            models.CheckConstraint(
                condition=models.Q(discount_amount__gte=0)
                & models.Q(discount_amount__lte=models.F("amount")),
                name="fee_discount_within_amount",
            ),
            models.UniqueConstraint(
                fields=["tenant", "invoice_number"],
                condition=~models.Q(invoice_number=""),
                name="uniq_invoice_number_per_tenant",
            ),
        ]

    @property
    def net_amount(self) -> Decimal:
        return self.amount - self.discount_amount

    def save(self, *args, **kwargs):
        if not self.invoice_number:
            for _ in range(5):
                candidate = _doc_number("INV")
                if not FeeCharge.objects.filter(
                    tenant_id=self.tenant_id, invoice_number=candidate
                ).exists():
                    self.invoice_number = candidate
                    break
        super().save(*args, **kwargs)

    def paid_total(self) -> Decimal:
        return self.payments.aggregate(s=Sum("amount"))["s"] or Decimal("0")

    @property
    def is_cancelled(self) -> bool:
        return self.cancelled_at is not None

    def status_for(self, paid: Decimal, today=None) -> str:
        if self.is_cancelled:
            return "CANCELLED"
        today = today or timezone.localdate()
        if paid >= self.net_amount:
            return "PAID"
        if self.due_date < today:
            return "OVERDUE"
        return "PARTIAL" if paid > 0 else "UNPAID"


class FeePayment(TenantScopedModel):
    class Method(models.TextChoices):
        CASH = "CASH", "نقدًا"
        BANK = "BANK", "تحويل بنكي"
        OTHER = "OTHER", "أخرى"

    charge = models.ForeignKey(FeeCharge, on_delete=models.CASCADE, related_name="payments")
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    paid_on = models.DateField(default=timezone.localdate)
    method = models.CharField(max_length=10, choices=Method.choices, default=Method.CASH)
    reference = models.CharField(max_length=100, blank=True, default="")
    receipt_number = models.CharField(max_length=30, blank=True, default="", db_index=True)
    recorded_by = models.ForeignKey(
        "accounts.User", on_delete=models.SET_NULL, null=True, related_name="+"
    )

    class Meta:
        ordering = ["paid_on", "created_at"]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="fee_payment_positive"),
            models.UniqueConstraint(
                fields=["tenant", "receipt_number"],
                condition=~models.Q(receipt_number=""),
                name="uniq_receipt_number_per_tenant",
            ),
        ]

    def save(self, *args, **kwargs):
        if not self.receipt_number:
            for _ in range(5):
                candidate = _doc_number("REC")
                if not FeePayment.objects.filter(
                    tenant_id=self.tenant_id, receipt_number=candidate
                ).exists():
                    self.receipt_number = candidate
                    break
        super().save(*args, **kwargs)


class FeeInstallment(TenantScopedModel):
    """One scheduled slice of a charge. Paid state is derived FIFO from the
    charge's payments, so recording a payment never needs installment edits."""

    charge = models.ForeignKey(FeeCharge, on_delete=models.CASCADE, related_name="installments")
    sequence = models.PositiveSmallIntegerField()
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    due_date = models.DateField()

    class Meta:
        ordering = ["sequence"]
        constraints = [
            models.UniqueConstraint(fields=["charge", "sequence"], name="uniq_installment_seq"),
            models.CheckConstraint(
                condition=models.Q(amount__gt=0), name="fee_installment_positive"
            ),
        ]
