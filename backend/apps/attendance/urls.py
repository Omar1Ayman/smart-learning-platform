from django.urls import path
from rest_framework.routers import DefaultRouter

from .views_my import ExcuseListView, ExcuseReviewView, MyAttendanceView
from .views import (
    AttendanceSessionViewSet,
    GroupScheduleViewSet,
    LookupStudentByCodeView,
    MarkQRView,
)

router = DefaultRouter()
router.register(
    "attendance/sessions",
    AttendanceSessionViewSet,
    basename="attendance-session",
)
router.register(
    "attendance/schedules",
    GroupScheduleViewSet,
    basename="group-schedule",
)

urlpatterns = [
    path("attendance/my/", MyAttendanceView.as_view(), name="attendance-my"),
    path("attendance/excuses/", ExcuseListView.as_view(), name="absence-excuses"),
    path(
        "attendance/excuses/<uuid:pk>/review/",
        ExcuseReviewView.as_view(),
        name="absence-excuse-review",
    ),
    path("attendance/mark-qr/", MarkQRView.as_view(), name="attendance-mark-qr"),
    path(
        "attendance/lookup-by-code/",
        LookupStudentByCodeView.as_view(),
        name="attendance-lookup-by-code",
    ),
] + router.urls
