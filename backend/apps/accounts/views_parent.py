"""Parent portal endpoints — read-only aggregations + admin linking."""

import uuid

from django.db.models import Count, Q
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.attendance.models import AttendanceRecord
from apps.billing.permissions import HasFeature
from apps.attendance.services import attendance_rate
from apps.audit.services import log_action
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import IsTenantMember
from apps.exam_engine.models import ExamAttempt
from apps.people.models import Enrollment

from .models import ParentChild
from .permissions_parent import IsParent
from .serializers_parent import (
    ChildDetailSerializer,
    ChildSummarySerializer,
    ParentChildLinkSerializer,
)


def _build_child_summary(student, link):
    """Aggregate one child's high-level stats."""
    enrollment = (
        Enrollment.objects.for_tenant(student.tenant)
        .filter(student=student, status=Enrollment.Status.ACTIVE)
        .select_related("group__grade__stage", "academic_year")
        .order_by("-academic_year__start_date")
        .first()
    )

    attendance = (
        AttendanceRecord.objects.for_tenant(student.tenant)
        .filter(student=student, session__status="CLOSED")
        .aggregate(
            total=Count("id"),
            present=Count("id", filter=Q(status="PRESENT")),
            late=Count("id", filter=Q(status="LATE")),
            excused=Count("id", filter=Q(status="EXCUSED")),
        )
    )
    total_att = attendance["total"] or 0
    # Canonical rate (attendance.services.attendance_rate): same
    # definition the student sees, (present+late)/(total-excused).
    attended, counted_total, attendance_pct = attendance_rate(
        present=attendance["present"] or 0,
        late=attendance["late"] or 0,
        total=total_att,
        excused=attendance["excused"] or 0,
    )

    from apps.exam_engine.result_state import result_percentage

    attempts = ExamAttempt.objects.for_tenant(student.tenant).filter(
        student=student, status__in=["GRADED", "EXPIRED"]
    ).select_related("assessment")
    percentages = [
        pct for pct in (result_percentage(a) for a in attempts) if pct is not None
    ]
    graded = percentages
    avg_pct = round(sum(percentages) / len(percentages), 1) if percentages else None

    return {
        "id": student.id,
        "first_name": student.first_name,
        "last_name": student.last_name,
        "email": student.email,
        "phone": student.phone,
        "student_code": student.student_code,
        "_relationship": link.relationship,
        "_is_primary": link.is_primary,
        "group_name": enrollment.group.name if enrollment else None,
        "grade_name": enrollment.group.grade.name if enrollment else None,
        "stage_name": enrollment.group.grade.stage.name if enrollment else None,
        "academic_year_name": (enrollment.academic_year.name if enrollment else None),
        "attendance_total_sessions": total_att,
        "attendance_attended": attended,
        "attendance_counted_total": counted_total,
        "attendance_excused": attendance["excused"] or 0,
        "attendance_pct": attendance_pct,
        "avg_percentage": avg_pct,
        "total_attempts": len(graded),
    }


class ParentChildrenView(TenantContextMixin, APIView):
    """GET /api/v1/parent/children/ — the parent's list of children."""

    permission_classes = [IsAuthenticated, IsTenantMember, IsParent, HasFeature("parent_portal")]

    def get(self, request):
        links = (
            ParentChild.objects.filter(tenant=request.tenant, parent=request.user)
            .select_related("student")
            .order_by("-is_primary", "student__first_name")
        )
        if not links:
            return Response([])
        data = [_build_child_summary(link.student, link) for link in links]
        return Response(ChildSummarySerializer(data, many=True).data)


class ParentChildDetailView(TenantContextMixin, APIView):
    """GET /api/v1/parent/children/{student_id}/ — child profile."""

    permission_classes = [IsAuthenticated, IsTenantMember, IsParent, HasFeature("parent_portal")]

    def get(self, request, student_id):
        link = (
            ParentChild.objects.filter(
                tenant=request.tenant,
                parent=request.user,
            ).filter(Q(student_id=student_id) | Q(id=student_id))
            .select_related("student")
            .first()
        )
        if link is None:
            return Response(
                {"error": {"status": 404, "detail": "الطالب غير موجود."}},
                status=status.HTTP_404_NOT_FOUND,
            )

        student = link.student
        summary = _build_child_summary(student, link)

        recent_att = (
            AttendanceRecord.objects.for_tenant(request.tenant)
            .filter(student=student, session__status="CLOSED")
            .select_related("session__group")
            .order_by("-session__date", "-session__start_time")[:20]
        )
        recent_attendance = [
            {
                "date": r.session.date.isoformat(),
                "start_time": r.session.start_time.strftime("%H:%M"),
                "end_time": r.session.end_time.strftime("%H:%M"),
                "group_name": r.session.group.name,
                "status": r.status,
                "check_in_at": r.check_in_at.isoformat() if r.check_in_at else None,
            }
            for r in recent_att
        ]

        recent_attempts_qs = (
            ExamAttempt.objects.for_tenant(request.tenant)
            .filter(
                student=student,
                status__in=["GRADED", "SUBMITTED", "EXPIRED"],
            )
            .select_related("assessment")
            .order_by("-submitted_at")[:10]
        )
        from apps.exam_engine.result_state import attempt_result

        recent_attempts = [
            {
                "attempt_id": str(a.id),
                "assessment_title": a.assessment.title,
                "attempt_number": a.attempt_number,
                "status": a.status,
                "score": str(a.score) if a.score is not None else None,
                "max_score": str(a.max_score),
                # Final percentage only (None while awaiting grading),
                # plus grading_state so a GRADED attempt on an exam
                # without a passing threshold (is_passed=None) is not
                # shown as "غير مصححة".
                "percentage": attempt_result(a)["percentage"],
                "is_passed": attempt_result(a)["is_passed"],
                "grading_state": attempt_result(a)["grading_state"],
                "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None,
            }
            for a in recent_attempts_qs
        ]

        detail = {
            **summary,
            "current_enrollment": (
                {
                    "group_name": summary["group_name"],
                    "grade_name": summary["grade_name"],
                    "stage_name": summary["stage_name"],
                    "academic_year_name": summary["academic_year_name"],
                }
                if summary["group_name"]
                else None
            ),
            "attendance": {
                "total_sessions": summary["attendance_total_sessions"],
                "attended": summary["attendance_attended"],
                "counted_total": summary["attendance_counted_total"],
                "excused": summary["attendance_excused"],
                "percentage": summary["attendance_pct"],
            },
            "exams": {
                "total_graded": summary["total_attempts"],
                "average_percentage": summary["avg_percentage"],
            },
            "recent_attendance": recent_attendance,
            "recent_attempts": recent_attempts,
        }
        return Response(ChildDetailSerializer(detail).data)


class AdminParentLinkViewSet(TenantContextMixin, APIView):
    """Admin-side parent-child linking. Mounted at /api/v1/admin/parent-links/."""

    permission_classes = [IsAuthenticated, IsTenantMember]

    def _check_admin(self, request):
        if request.user.role not in ("OWNER", "ADMIN"):
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("هذا الإجراء متاح لمالك أو مسؤول المؤسسة.")

    def get(self, request):
        """GET ?student=<id> — all parents linked to a student."""
        self._check_admin(request)
        student_id = request.query_params.get("student")
        if not student_id:
            return Response(
                {"error": {"status": 400, "detail": "student مطلوب."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            student_id = uuid.UUID(student_id)
        except (TypeError, ValueError, AttributeError):
            return Response(
                {"error": {"status": 400, "detail": "معرّف الطالب غير صالح."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        links = (
            ParentChild.objects.filter(tenant=request.tenant, student_id=student_id)
            .select_related("parent")
            .order_by("-is_primary", "relationship")
        )
        return Response(
            [
                {
                    "id": str(link.id),
                    "parent_id": str(link.parent.id),
                    "parent_email": link.parent.email,
                    "parent_phone": link.parent.phone,
                    "parent_name": f"{link.parent.first_name} {link.parent.last_name}".strip()
                    or link.parent.email
                    or link.parent.phone,
                    "relationship": link.relationship,
                    "is_primary": link.is_primary,
                }
                for link in links
            ]
        )

    def post(self, request):
        """POST {parent, student, relationship?, is_primary?}"""
        self._check_admin(request)
        serializer = ParentChildLinkSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        v = serializer.validated_data

        link = ParentChild.objects.create(
            tenant=request.tenant,
            parent=v["parent_obj"],
            student=v["student_obj"],
            relationship=v["relationship"],
            is_primary=v["is_primary"],
        )
        log_action(
            actor=request.user,
            tenant=request.tenant,
            action="parent_link.created",
            obj=link,
            metadata={
                "parent_id": str(link.parent_id),
                "student_id": str(link.student_id),
                "relationship": link.relationship,
                "is_primary": link.is_primary,
            },
        )
        return Response(
            {
                "id": str(link.id),
                "parent_id": str(link.parent.id),
                "student_id": str(link.student.id),
            },
            status=status.HTTP_201_CREATED,
        )

    def delete(self, request, link_id=None):
        """DELETE /api/v1/admin/parent-links/{link_id}/"""
        self._check_admin(request)
        link = ParentChild.objects.filter(tenant=request.tenant, id=link_id).first()
        if link is None:
            return Response(
                {"error": {"status": 404, "detail": "الرابط غير موجود."}},
                status=status.HTTP_404_NOT_FOUND,
            )
        metadata = {
            "parent_id": str(link.parent_id),
            "student_id": str(link.student_id),
            "relationship": link.relationship,
            "is_primary": link.is_primary,
        }
        link.delete()
        log_action(
            actor=request.user,
            tenant=request.tenant,
            action="parent_link.deleted",
            metadata=metadata,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ParentWeeklyDigestView(TenantContextMixin, APIView):
    """GET /api/v1/parent/weekly-digest/ — last 7 days for each linked child."""

    permission_classes = [IsAuthenticated, IsTenantMember, IsParent, HasFeature("parent_portal")]

    def get(self, request):
        from .digest import parent_weekly_digest

        return Response(parent_weekly_digest(request.tenant, request.user))
