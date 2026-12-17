from django.urls import path

from .views import ContactsView, ThreadDetailView, ThreadListView

urlpatterns = [
    path("messaging/contacts/", ContactsView.as_view(), name="messaging-contacts"),
    path("messaging/threads/", ThreadListView.as_view(), name="messaging-threads"),
    path("messaging/threads/<uuid:pk>/", ThreadDetailView.as_view(), name="messaging-thread"),
]
