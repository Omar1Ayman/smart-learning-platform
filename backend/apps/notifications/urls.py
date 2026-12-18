from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    NotificationCenterView,
    NotificationPreferenceView,
    NotificationViewSet,
)

router = DefaultRouter()
router.register("notifications", NotificationViewSet, basename="notification")

urlpatterns = [
    path("notifications/center/", NotificationCenterView.as_view(), name="notification-center"),
    path(
        "notifications/preferences/",
        NotificationPreferenceView.as_view(), name="notification-preferences",
    ),
] + router.urls
