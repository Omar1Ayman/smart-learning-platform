"""School fee records. Tracking only: no payment gateway, no card data."""

from decimal import Decimal

from django.db import models
from django.db.models import Sum
from django.utils import timezone

from apps.common.models import TenantScopedModel


class FeeCharge(TenantScopedModel):
    student = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="fee_charges"
    )
    title = models.CharField(max_length=150)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    due_date = models.DateField()
    note = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        ordering = ["due_date", "created_at"]
        indexes = [models.Index(fields=["tenant", "due_date"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="fee_amount_positive")
        ]

    def paid_total(self) -> Decimal:
        return self.payments.aggregate(s=Sum("amount"))["s"] or Decimal("0")

    def status_for(self, paid: Decimal, today=None) -> str:
        today = today or timezone.localdate()
        if paid >= self.amount:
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
    recorded_by = models.ForeignKey(
        "accounts.User", on_delete=models.SET_NULL, null=True, related_name="+"
    )

    class Meta:
        ordering = ["paid_on", "created_at"]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="fee_payment_positive")
        ]
