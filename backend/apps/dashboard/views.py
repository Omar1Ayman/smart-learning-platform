from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember

from .health import parent_gaps, school_health
from .pulse import class_pulse
from .risk import (
    at_risk_students,
    parent_notification_draft,
    teacher_student_ids,
)
from .services import (
    admin_dashboard,
    admin_reports,
    normalize_days,
    student_dashboard,
    student_weak_areas,
    teacher_dashboard,
)
from .timeline import student_timeline


class AdminDashboardView(TenantContextMixin, APIView):
    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN")]

    def get(self, request):
        days = normalize_days(request.query_params.get("days"), default=7)
        return Response(admin_dashboard(request.tenant, days=days))


class TeacherDashboardView(TenantContextMixin, APIView):
    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("TEACHER")]

    def get(self, request):
        days = normalize_days(request.query_params.get("days"), default=30)
        return Response(teacher_dashboard(request.tenant, request.user, days=days))


class StudentDashboardView(TenantContextMixin, APIView):
    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("STUDENT")]

    def get(self, request):
        days = normalize_days(request.query_params.get("days"), default=30)
        return Response(student_dashboard(request.tenant, request.user, days=days))


class StudentWeakAreasView(TenantContextMixin, APIView):
    """GET /dashboard/student/weak-areas/ — the student's own weak areas."""

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("STUDENT")]

    def get(self, request):
        days = normalize_days(request.query_params.get("days"), default=90)
        return Response(student_weak_areas(request.tenant, request.user, days=days))


class AdminReportsView(TenantContextMixin, APIView):
    """GET /dashboard/reports/ — operational reports for OWNER/ADMIN.

    Batch 18 (Milestone 5): aggregates attendance, exam, and teacher
    activity data over a configurable range. Admin-only — reports reveal
    cross-tenant-performer data (teacher activity, exam volumes) that a
    regular user shouldn't see.
    """

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN")]

    def get(self, request):
        days = normalize_days(request.query_params.get("days"), default=7)
        return Response(admin_reports(request.tenant, days=days))


class AtRiskStudentsView(TenantContextMixin, APIView):
    """GET /dashboard/at-risk/ — early-warning list.

    OWNER/ADMIN see the whole school; a TEACHER sees only students in their
    own assigned groups.
    """

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN", "TEACHER")]

    def get(self, request):
        days = normalize_days(request.query_params.get("days"), default=30)
        ids = None
        if request.user.role == "TEACHER":
            ids = teacher_student_ids(request.tenant, request.user)
        return Response(at_risk_students(request.tenant, days=days, student_ids=ids))


class AtRiskParentDraftView(TenantContextMixin, APIView):
    """GET /dashboard/at-risk/<student_id>/parent-draft/ — a DRAFT message.

    Never sends anything. Teachers can only draft for students in their scope,
    and only for students currently flagged at risk.
    """

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN", "TEACHER")]

    def get(self, request, student_id):
        ids = None
        if request.user.role == "TEACHER":
            ids = teacher_student_ids(request.tenant, request.user)
            if student_id not in ids:
                return Response({"detail": "غير موجود."}, status=404)
        data = at_risk_students(request.tenant, days=30, student_ids=ids)
        row = next((r for r in data["students"] if r["student_id"] == str(student_id)), None)
        if row is None:
            return Response({"detail": "الطالب ليس ضمن قائمة المتابعة."}, status=404)
        student = User.objects.get(pk=student_id, tenant=request.tenant)
        return Response(parent_notification_draft(request.tenant, student, row))


class StudentTimelineView(TenantContextMixin, APIView):
    """GET /dashboard/students/<id>/timeline/ — 12-week progress for one student.

    OWNER/ADMIN: any student of the school. TEACHER: only students in scope.
    """

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN", "TEACHER")]

    def get(self, request, student_id):
        if request.user.role == "TEACHER":
            if student_id not in teacher_student_ids(request.tenant, request.user):
                return Response({"detail": "غير موجود."}, status=404)
        student = User.objects.filter(pk=student_id, tenant=request.tenant, role="STUDENT").first()
        if student is None:
            return Response({"detail": "غير موجود."}, status=404)
        return Response(student_timeline(request.tenant, student))


class PrincipalReportExportView(TenantContextMixin, APIView):
    """GET /dashboard/reports/export/?days=30 — Excel workbook for OWNER/ADMIN."""

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN")]

    def get(self, request):
        from django.http import HttpResponse

        from apps.tenants.permissions import user_can
        from rest_framework.exceptions import PermissionDenied

        if request.user.role == "ADMIN" and not user_can(request.user, "admins_can_export_data"):
            raise PermissionDenied("تصدير التقارير غير مسموح للمسؤول حسب إعدادات المؤسسة.")
        from .export import principal_report_xlsx

        days = normalize_days(request.query_params.get("days"), default=30)
        resp = HttpResponse(
            principal_report_xlsx(request.tenant, days),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        resp["Content-Disposition"] = f'attachment; filename="school-report-{days}d.xlsx"'
        return resp


class SchoolHealthView(TenantContextMixin, APIView):
    """GET /dashboard/school-health/ — one-glance summary for OWNER/ADMIN."""

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN")]

    def get(self, request):
        days = normalize_days(request.query_params.get("days"), default=30)
        return Response(school_health(request.tenant, days=days))


class ParentGapsView(TenantContextMixin, APIView):
    """GET /dashboard/parent-gaps/ — students with no parent link, parents with no child."""

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN")]

    def get(self, request):
        return Response(parent_gaps(request.tenant))


class PrincipalReportPdfView(TenantContextMixin, APIView):
    """GET /dashboard/reports/export-pdf/?days=30 — PDF report for OWNER/ADMIN."""

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN")]

    def get(self, request):
        from django.http import HttpResponse

        from apps.tenants.permissions import user_can
        from rest_framework.exceptions import PermissionDenied

        if request.user.role == "ADMIN" and not user_can(request.user, "admins_can_export_data"):
            raise PermissionDenied("تصدير التقارير غير مسموح للمسؤول حسب إعدادات المؤسسة.")
        from .pdf import principal_report_pdf

        days = normalize_days(request.query_params.get("days"), default=30)
        resp = HttpResponse(
            principal_report_pdf(request.tenant, days), content_type="application/pdf"
        )
        resp["Content-Disposition"] = f'attachment; filename="school-report-{days}d.pdf"'
        return resp


class ClassPulseView(TenantContextMixin, APIView):
    """GET /dashboard/teacher/class-pulse/ — per-group snapshot for the teacher."""

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("TEACHER")]

    def get(self, request):
        return Response(class_pulse(request.tenant, request.user))


class AttendanceReportView(TenantContextMixin, APIView):
    """GET /dashboard/attendance-report/?days=30[&export=xlsx] — per-student attendance.
    OWNER/ADMIN see the whole school; a TEACHER only their own students."""

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN", "TEACHER")]

    def get(self, request):
        from django.http import HttpResponse

        from .attendance_report import attendance_report, attendance_report_xlsx

        days = normalize_days(request.query_params.get("days"), default=30)
        teacher = request.user if request.user.role == User.Role.TEACHER else None
        if request.query_params.get("export") == "xlsx":
            from apps.tenants.permissions import user_can
            from rest_framework.exceptions import PermissionDenied

            if request.user.role == "ADMIN" and not user_can(request.user, "admins_can_export_data"):
                raise PermissionDenied("تصدير التقارير غير مسموح للمسؤول حسب إعدادات المؤسسة.")
            if request.user.role == "TEACHER" and not user_can(request.user, "teachers_can_export_data"):
                raise PermissionDenied("تصدير التقارير غير مسموح لك حسب إعدادات المؤسسة.")
            resp = HttpResponse(
                attendance_report_xlsx(request.tenant, days, teacher),
                content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
            resp["Content-Disposition"] = f'attachment; filename="attendance-{days}d.xlsx"'
            return resp

        def num(name, default):
            try:
                return int(request.query_params.get(name, default))
            except ValueError:
                return default

        # paginated by default (50 per page, max 200); the Excel export always has every row
        return Response(
            attendance_report(
                request.tenant, days, teacher, page=num("page", 1), page_size=num("page_size", 50)
            )
        )


class AttendanceAnomaliesView(TenantContextMixin, APIView):
    """GET /dashboard/attendance-anomalies/?days=60 — rule-based, explainable. A TEACHER only
    sees their own students (no school-wide mass-absence rows)."""

    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("OWNER", "ADMIN", "TEACHER")]

    def get(self, request):
        from .anomalies import attendance_anomalies

        days = normalize_days(request.query_params.get("days"), default=60)
        teacher = request.user if request.user.role == User.Role.TEACHER else None
        return Response(attendance_anomalies(request.tenant, days, teacher))


class StudentProgressSummaryView(TenantContextMixin, APIView):
    """GET /dashboard/students/<id>/progress-summary/ — auto-generated Arabic summary (a draft;
    nothing is sent). OWNER/ADMIN: any student. TEACHER: students in scope. PARENT: own children."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "progress_summary"
    permission_classes = [
        IsAuthenticated,
        IsTenantMember,
        HasRole("OWNER", "ADMIN", "TEACHER", "PARENT"),
    ]

    def get(self, request, student_id):
        from apps.accounts.models import ParentChild

        from .progress_summary import progress_summary

        role = request.user.role
        if role == "TEACHER" and student_id not in teacher_student_ids(
            request.tenant, request.user
        ):
            return Response({"detail": "غير موجود."}, status=404)
        if (
            role == "PARENT"
            and not ParentChild.objects.filter(
                tenant=request.tenant, parent=request.user, student_id=student_id
            ).exists()
        ):
            return Response({"detail": "غير موجود."}, status=404)
        student = User.objects.filter(pk=student_id, tenant=request.tenant, role="STUDENT").first()
        if student is None:
            return Response({"detail": "غير موجود."}, status=404)
        return Response(progress_summary(request.tenant, student))
