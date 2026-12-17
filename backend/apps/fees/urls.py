from django.urls import path

from .views import ChargesView, MyFeesView, PaymentView, ReminderDraftsView, SummaryView

urlpatterns = [
    path("fees/charges/", ChargesView.as_view(), name="fees-charges"),
    path("fees/charges/<uuid:pk>/payments/", PaymentView.as_view(), name="fees-payment"),
    path("fees/summary/", SummaryView.as_view(), name="fees-summary"),
    path("fees/my/", MyFeesView.as_view(), name="fees-my"),
    path("fees/reminders/", ReminderDraftsView.as_view(), name="fees-reminders"),
]
