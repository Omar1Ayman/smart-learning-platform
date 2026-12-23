from django.urls import path

from .views import (
    CancelChargeView,
    ChargesView,
    InstallmentsView,
    InvoiceView,
    MyFeesView,
    PaymentView,
    ReminderDraftsView,
    SummaryView,
)

urlpatterns = [
    path("fees/charges/", ChargesView.as_view(), name="fees-charges"),
    path("fees/charges/<uuid:pk>/payments/", PaymentView.as_view(), name="fees-payment"),
    path("fees/charges/<uuid:pk>/cancel/", CancelChargeView.as_view(), name="fees-cancel"),
    path("fees/charges/<uuid:pk>/invoice/", InvoiceView.as_view(), name="fees-invoice"),
    path(
        "fees/charges/<uuid:pk>/installments/",
        InstallmentsView.as_view(), name="fees-installments",
    ),
    path("fees/summary/", SummaryView.as_view(), name="fees-summary"),
    path("fees/my/", MyFeesView.as_view(), name="fees-my"),
    path("fees/reminders/", ReminderDraftsView.as_view(), name="fees-reminders"),
]
