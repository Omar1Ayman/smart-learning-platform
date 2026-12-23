from django.urls import path

from .views import ContactsView, ThreadDetailView, ThreadListView
from .views_announcements import (
    AnnouncementDetailView,
    AnnouncementListView,
    AnnouncementReadView,
)

urlpatterns = [
    path("messaging/contacts/", ContactsView.as_view(), name="messaging-contacts"),
    path("messaging/threads/", ThreadListView.as_view(), name="messaging-threads"),
    path("messaging/threads/<uuid:pk>/", ThreadDetailView.as_view(), name="messaging-thread"),
    path("messaging/announcements/", AnnouncementListView.as_view(), name="announcements"),
    path(
        "messaging/announcements/<uuid:pk>/",
        AnnouncementDetailView.as_view(),
        name="announcement-detail",
    ),
    path(
        "messaging/announcements/<uuid:pk>/read/",
        AnnouncementReadView.as_view(),
        name="announcement-read",
    ),
]
