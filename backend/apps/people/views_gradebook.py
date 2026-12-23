"""Teacher gradebook / roster: GET /teacher/gradebook/?group=<id>

TEACHER sees only groups covered by their assignments; OWNER/ADMIN see all
tenant groups. Returns the group list (for the selector), the roster of the
selected group with attendance + graded-exam aggregates, and a grade matrix
(latest graded percentage per student x recent assessment).
"""

from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.academics.models import Group
from apps.attendance.models import AttendanceRecord
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember
from apps.exam_engine.models import ExamAttempt
from apps.messaging.views_announcements import teacher_group_ids

from .models import Enrollment


def _name(u):
    return f"{u.first_name} {u.last_name}".strip() or u.email


class GradebookView(TenantContextMixin, APIView):
    permission_classes = [
        IsAuthenticated,
        IsTenantMember,
        HasRole("TEACHER", "OWNER", "ADMIN"),
    ]

    def get(self, request):
        tenant, user = request.tenant, request.user
        groups_qs = (
            Group.objects.for_tenant(tenant)
            .select_related("grade")
            .order_by("grade__order", "name")
        )
        if user.role == "TEACHER":
            groups_qs = groups_qs.filter(id__in=teacher_group_ids(tenant, user))
        groups = list(groups_qs[:200])
        group_rows = [
            {"id": str(g.id), "name": g.name, "grade_name": g.grade.name} for g in groups
        ]
        gid = request.query_params.get("group")
        if gid:
            group = get_object_or_404(groups_qs, pk=gid)
        elif groups:
            group = groups[0]
        else:
            return Response({"groups": [], "group": None, "students": [], "assessments": []})

        enrollments = (
            Enrollment.objects.for_tenant(tenant)
            .filter(group=group, status=Enrollment.Status.ACTIVE)
            .select_related("student")
            .order_by("student__first_name", "student__last_name", "student__email")
        )
        students = [e.student for e in enrollments]
        sids = [s.id for s in students]

        att = {
            r["student_id"]: r
            for r in AttendanceRecord.objects.for_tenant(tenant)
            .filter(student_id__in=sids, session__status="CLOSED")
            .values("student_id")
            .annotate(
                total=Count("id"),
                present=Count("id", filter=Q(status="PRESENT")),
                late=Count("id", filter=Q(status="LATE")),
                absent=Count("id", filter=Q(status="ABSENT")),
                excused=Count("id", filter=Q(status="EXCUSED")),
            )
        }
        attempts = (
            ExamAttempt.objects.for_tenant(tenant)
            .filter(student_id__in=sids, status="GRADED", score__isnull=False)
        )
        if user.role == "TEACHER":
            attempts = attempts.filter(assessment__created_by=user)
        attempts = (
            attempts
            .select_related("assessment")
            .order_by("submitted_at", "started_at")
        )
        per_student, assessments = {}, {}
        for a in attempts:
            pct = round(a.percentage, 1)
            row = per_student.setdefault(
                a.student_id, {"graded": 0, "sum": 0.0, "cells": {}}
            )
            # latest graded attempt per assessment wins (ordered ascending)
            prev = row["cells"].get(a.assessment_id)
            if prev is None:
                row["graded"] += 1
                row["sum"] += pct
            else:
                row["sum"] += pct - prev
            row["cells"][a.assessment_id] = pct
            assessments[a.assessment_id] = {
                "id": str(a.assessment_id),
                "title": a.assessment.title,
                "at": a.submitted_at or a.started_at,
            }
        assessment_rows = sorted(
            assessments.values(), key=lambda x: x["at"], reverse=True
        )[:20]
        assessment_rows.reverse()
        for r in assessment_rows:
            r.pop("at", None)

        rows = []
        for s in students:
            a = att.get(s.id, {"total": 0, "present": 0, "late": 0, "absent": 0, "excused": 0})
            denom = a["total"] - a["excused"]
            g = per_student.get(s.id, {"graded": 0, "sum": 0.0, "cells": {}})
            rows.append(
                {
                    "student_id": str(s.id),
                    "student": _name(s),
                    "student_code": getattr(s, "student_code", None),
                    "attendance": {
                        **a,
                        "percentage": round(100 * (a["present"] + a["late"]) / denom, 1)
                        if denom > 0
                        else None,
                    },
                    "exams": {
                        "graded": g["graded"],
                        "avg_percentage": round(g["sum"] / g["graded"], 1)
                        if g["graded"]
                        else None,
                    },
                    "cells": {str(k): v for k, v in g["cells"].items()},
                }
            )
        return Response(
            {
                "groups": group_rows,
                "group": {"id": str(group.id), "name": group.name, "grade_name": group.grade.name},
                "students": rows,
                "assessments": assessment_rows,
            }
        )
