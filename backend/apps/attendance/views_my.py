"""Student/parent attendance + parent absence excuses.

- GET /attendance/my/            student: own records; parent: ?student=<linked child>
- GET/POST /attendance/excuses/  parent: own excuses / submit; staff: scoped list
- POST /attendance/excuses/<id>/review/  OWNER/ADMIN, or TEACHER of that student
"""

import uuid
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import ParentChild, User
from apps.billing.permissions import HasFeature
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember
from apps.dashboard.risk import teacher_scope_enrollments, teacher_student_ids
from apps.messaging.views import _teachers_of_student
from apps.notifications.models import Notification
from apps.notifications.services import notify, notify_many

from .models import AbsenceExcuse, AttendanceRecord
from .services import attendance_rate


def _name(u):
    return f"{u.first_name} {u.last_name}".strip() or getattr(u, "student_code", "") or "مستخدم"


class MyAttendanceView(TenantContextMixin, APIView):
    permission_classes = [IsAuthenticated, IsTenantMember, HasRole("STUDENT", "PARENT"), HasFeature("attendance")]

    def get(self, request):
        tenant, user = request.tenant, request.user
        if user.role == "STUDENT":
            student = user
        else:
            sid = request.query_params.get("student")
            try:
                sid = str(uuid.UUID(str(sid))) if sid else None
            except (ValueError, TypeError, AttributeError):
                sid = None
            if not sid:
                return Response(
                    {"detail": "حدد الطالب."}, status=status.HTTP_400_BAD_REQUEST
                )
            link = ParentChild.objects.filter(
                tenant=tenant, parent=user, student_id=sid
            ).select_related("student").first()
            if link is None:
                return Response(
                    {"detail": "الطالب غير موجود."}, status=status.HTTP_404_NOT_FOUND
                )
            student = link.student
        qs = (
            AttendanceRecord.objects.for_tenant(tenant)
            .filter(student=student, session__status="CLOSED")
            .select_related("session__group", "session__course")
            .order_by("-session__date", "-session__start_time")
        )
        agg = qs.aggregate(
            total=Count("id"),
            present=Count("id", filter=Q(status="PRESENT")),
            late=Count("id", filter=Q(status="LATE")),
            absent=Count("id", filter=Q(status="ABSENT")),
            excused=Count("id", filter=Q(status="EXCUSED")),
        )
        # Canonical rate (services.attendance_rate): attended =
        # present+late, denominator excludes excused. attended/
        # counted_total are exposed so clients never re-derive it.
        attended, counted_total, pct = attendance_rate(
            present=agg["present"], late=agg["late"],
            total=agg["total"], excused=agg["excused"],
        )
        return Response(
            {
                "student_id": str(student.id),
                "student": _name(student),
                "summary": {**agg, "attended": attended, "counted_total": counted_total, "percentage": pct},
                "records": [
                    {
                        "id": str(r.id),
                        "date": r.session.date.isoformat(),
                        "start_time": r.session.start_time.strftime("%H:%M"),
                        "end_time": r.session.end_time.strftime("%H:%M"),
                        "group_name": r.session.group.name,
                        "course_name": r.session.course.name if r.session.course_id else None,
                        "status": r.status,
                        "check_in_at": r.check_in_at.isoformat() if r.check_in_at else None,
                    }
                    for r in qs[:100]
                ],
            }
        )


class ExcuseSerializer(serializers.Serializer):
    student_id = serializers.UUIDField()
    date_from = serializers.DateField()
    date_to = serializers.DateField()
    reason = serializers.CharField(max_length=1000, trim_whitespace=True)

    def validate(self, attrs):
        if attrs["date_to"] < attrs["date_from"]:
            raise serializers.ValidationError("تاريخ نهاية الغياب قبل بدايته.")
        if (attrs["date_to"] - attrs["date_from"]).days > 60:
            raise serializers.ValidationError("مدة العذر أطول من ٦٠ يومًا؛ تواصل مع الإدارة.")
        if attrs["date_from"] > timezone.localdate() + timedelta(days=30):
            raise serializers.ValidationError("لا يمكن تقديم عذر لغياب بعد أكثر من شهر.")
        return attrs


def _excuse_row(e):
    return {
        "id": str(e.id),
        "student_id": str(e.student_id),
        "student": _name(e.student),
        "parent": _name(e.parent),
        "date_from": e.date_from.isoformat(),
        "date_to": e.date_to.isoformat(),
        "reason": e.reason,
        "status": e.status,
        "review_note": e.review_note,
        "reviewed_by": _name(e.reviewed_by) if e.reviewed_by_id else None,
        "created_at": e.created_at,
    }


class ExcuseListView(TenantContextMixin, APIView):
    permission_classes = [
        IsAuthenticated,
        IsTenantMember,
        HasRole("PARENT", "OWNER", "ADMIN", "TEACHER"),
    ]

    def get(self, request):
        tenant, user = request.tenant, request.user
        qs = (
            AbsenceExcuse.objects.for_tenant(tenant)
            .select_related("student", "parent", "reviewed_by")
            .order_by("-created_at")
        )
        if user.role == "PARENT":
            qs = qs.filter(parent=user)
            if sid := request.query_params.get("student"):
                try:
                    qs = qs.filter(student_id=uuid.UUID(str(sid)))
                except (ValueError, TypeError, AttributeError):
                    qs = qs.none()
        elif user.role == "TEACHER":
            qs = qs.filter(student_id__in=teacher_student_ids(tenant, user))
        if st := request.query_params.get("status"):
            if st in AbsenceExcuse.Status.values:
                qs = qs.filter(status=st)
        return Response([_excuse_row(e) for e in qs[:200]])

    def post(self, request):
        if request.user.role != "PARENT":
            return Response(
                {"detail": "تقديم العذر متاح لولي الأمر فقط."},
                status=status.HTTP_403_FORBIDDEN,
            )
        s = ExcuseSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d, tenant = s.validated_data, request.tenant
        link = ParentChild.objects.filter(
            tenant=tenant, parent=request.user, student_id=d["student_id"]
        ).select_related("student").first()
        if link is None:
            return Response(
                {"detail": "الطالب غير مرتبط بحسابك."}, status=status.HTTP_404_NOT_FOUND
            )
        duplicate = AbsenceExcuse.objects.for_tenant(tenant).filter(
            parent=request.user,
            student=link.student,
            status=AbsenceExcuse.Status.PENDING,
            date_from__lte=d["date_to"],
            date_to__gte=d["date_from"],
        ).exists()
        if duplicate:
            return Response(
                {"detail": "يوجد عذر قيد المراجعة يغطي هذه الفترة بالفعل."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        excuse = AbsenceExcuse.objects.create(
            tenant=tenant,
            parent=request.user,
            student=link.student,
            date_from=d["date_from"],
            date_to=d["date_to"],
            reason=d["reason"],
        )
        staff = list(
            User.objects.filter(
                tenant=tenant, role__in=["OWNER", "ADMIN"], is_active=True
            )
        ) + _teachers_of_student(tenant, link.student.id)
        # de-duplicate while preserving order
        seen, recipients = set(), []
        for u in staff:
            if u.id not in seen:
                seen.add(u.id)
                recipients.append(u)
        notify_many(
            recipients,
            Notification.Type.ABSENCE_ALERT,
            "عذر غياب جديد",
            f"{_name(link.student)}: {d['date_from']} إلى {d['date_to']}",
            "/absence-excuses",
        )
        return Response(_excuse_row(excuse), status=status.HTTP_201_CREATED)


class ExcuseReviewView(TenantContextMixin, APIView):
    permission_classes = [
        IsAuthenticated,
        IsTenantMember,
        HasRole("OWNER", "ADMIN", "TEACHER"),
    ]

    @transaction.atomic
    def post(self, request, pk):
        tenant, user = request.tenant, request.user
        excuse = get_object_or_404(
            AbsenceExcuse.objects.for_tenant(tenant)
            .select_related("student", "parent")
            .select_for_update(),
            pk=pk,
        )
        if user.role == "TEACHER":
            from apps.tenants.permissions import user_can

            if not user_can(user, "teachers_can_mark_attendance"):
                return Response({"detail": "غير مسموح."}, status=status.HTTP_403_FORBIDDEN)
        if user.role == "TEACHER" and not teacher_scope_enrollments(tenant, user).filter(
            student=excuse.student
        ).exists():
            return Response({"detail": "غير مسموح."}, status=status.HTTP_403_FORBIDDEN)
        if excuse.status != AbsenceExcuse.Status.PENDING:
            return Response(
                {"detail": "تمت مراجعة هذا العذر بالفعل."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        decision = request.data.get("status")
        if decision not in ("APPROVED", "REJECTED"):
            return Response(
                {"detail": "القرار يجب أن يكون قبولًا أو رفضًا."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        note = str(request.data.get("note") or "")[:500]
        excuse.status = decision
        excuse.reviewed_by = user
        excuse.reviewed_at = timezone.now()
        excuse.review_note = note
        excuse.save(
            update_fields=["status", "reviewed_by", "reviewed_at", "review_note", "updated_at"]
        )
        updated = 0
        if decision == "APPROVED":
            # Only sessions that actually ran and closed: approving a
            # future excuse must not pre-mark an open/scheduled session
            # EXCUSED (that would also block the student's QR check-in).
            updated = AttendanceRecord.objects.for_tenant(tenant).filter(
                student=excuse.student,
                status=AttendanceRecord.Status.ABSENT,
                session__status="CLOSED",
                session__date__gte=excuse.date_from,
                session__date__lte=excuse.date_to,
            ).update(status=AttendanceRecord.Status.EXCUSED)
        notify(
            excuse.parent,
            Notification.Type.ABSENCE_ALERT,
            "تم قبول عذر الغياب" if decision == "APPROVED" else "تم رفض عذر الغياب",
            f"{_name(excuse.student)}: {excuse.date_from} إلى {excuse.date_to}"
            + (f" — {note}" if note else ""),
            "/absence-excuses",
        )
        row = _excuse_row(excuse)
        row["records_excused"] = updated
        return Response(row)
