from django.urls import path

from .views import (
    AdminDashboardView,
    AdminReportsView,
    AtRiskParentDraftView,
    AtRiskStudentsView,
    AttendanceAnomaliesView,
    AttendanceReportView,
    ClassPulseView,
    ParentGapsView,
    PrincipalReportExportView,
    PrincipalReportPdfView,
    SchoolHealthView,
    StudentDashboardView,
    StudentProgressSummaryView,
    StudentTimelineView,
    StudentWeakAreasView,
    TeacherDashboardView,
)

urlpatterns = [
    path("dashboard/admin/", AdminDashboardView.as_view(), name="dashboard-admin"),
    path("dashboard/teacher/", TeacherDashboardView.as_view(), name="dashboard-teacher"),
    path("dashboard/student/", StudentDashboardView.as_view(), name="dashboard-student"),
    path(
        "dashboard/student/weak-areas/",
        StudentWeakAreasView.as_view(),
        name="dashboard-student-weak",
    ),
    path("dashboard/at-risk/", AtRiskStudentsView.as_view(), name="dashboard-at-risk"),
    path(
        "dashboard/at-risk/<uuid:student_id>/parent-draft/",
        AtRiskParentDraftView.as_view(),
        name="dashboard-at-risk-draft",
    ),
    path(
        "dashboard/students/<uuid:student_id>/timeline/",
        StudentTimelineView.as_view(),
        name="dashboard-student-timeline",
    ),
    path(
        "dashboard/reports/export/",
        PrincipalReportExportView.as_view(),
        name="dashboard-report-export",
    ),
    path("dashboard/school-health/", SchoolHealthView.as_view(), name="dashboard-school-health"),
    path("dashboard/parent-gaps/", ParentGapsView.as_view(), name="dashboard-parent-gaps"),
    path(
        "dashboard/reports/export-pdf/",
        PrincipalReportPdfView.as_view(),
        name="dashboard-report-pdf",
    ),
    path("dashboard/teacher/class-pulse/", ClassPulseView.as_view(), name="dashboard-class-pulse"),
    path(
        "dashboard/attendance-report/",
        AttendanceReportView.as_view(),
        name="dashboard-attendance-report",
    ),
    path(
        "dashboard/attendance-anomalies/",
        AttendanceAnomaliesView.as_view(),
        name="dashboard-attendance-anomalies",
    ),
    path(
        "dashboard/students/<uuid:student_id>/progress-summary/",
        StudentProgressSummaryView.as_view(),
        name="dashboard-student-progress-summary",
    ),
    # Batch 18 (Milestone 5)
    path("dashboard/reports/", AdminReportsView.as_view(), name="dashboard-reports"),
]
