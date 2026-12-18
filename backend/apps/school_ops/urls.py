from django.urls import path

from .views import (
    AdmissionAdminView,
    AdmissionDetailView,
    AdmissionPublicView,
    AdmissionStatusView,
    AIAssistantView,
    AIReviewView,
    HomeworkDetailView,
    HomeworkGradeView,
    HomeworkListView,
    HomeworkSubmitView,
)

urlpatterns = [
    path("homework/", HomeworkListView.as_view(), name="homework-list"),
    path("homework/<uuid:pk>/", HomeworkDetailView.as_view(), name="homework-detail"),
    path("homework/<uuid:pk>/submit/", HomeworkSubmitView.as_view(), name="homework-submit"),
    path(
        "homework/<uuid:pk>/submissions/<uuid:sub_id>/grade/",
        HomeworkGradeView.as_view(), name="homework-grade",
    ),
    path("admissions/apply/<slug:slug>/", AdmissionPublicView.as_view(), name="admissions-apply"),
    path("admissions/status/", AdmissionStatusView.as_view(), name="admissions-status"),
    path("admissions/", AdmissionAdminView.as_view(), name="admissions-admin"),
    path("admissions/<uuid:pk>/", AdmissionDetailView.as_view(), name="admissions-detail"),
    path("admissions/<uuid:pk>/convert/", AdmissionDetailView.as_view(), name="admissions-convert"),
    path("ai-assistant/", AIAssistantView.as_view(), name="ai-assistant"),
    path("ai-assistant/<uuid:pk>/review/", AIReviewView.as_view(), name="ai-assistant-review"),
]
