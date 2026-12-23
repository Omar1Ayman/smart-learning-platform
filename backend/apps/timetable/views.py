from django.shortcuts import get_object_or_404
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from apps.academics.models import Group
from apps.accounts.models import ParentChild, User
from apps.common.mixins import TenantContextMixin, UUIDLookupMixin
from apps.common.permissions import IsTenantMember
from apps.people.models import Enrollment

from .models import TimetableSlot
from .serializers import TimetableSlotSerializer
from .services import suggest_slots

WRITE_ROLES = ("OWNER", "ADMIN")


class ReadAnyWriteAdmin(BasePermission):
    def has_permission(self, request, view):
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return True
        return request.user.role in WRITE_ROLES


class TimetableSlotViewSet(UUIDLookupMixin, TenantContextMixin, ModelViewSet):
    """Weekly timetable. Admins manage it; everyone else reads only their own scope:
    teacher = own lessons, student = own groups, parent = children's groups."""

    serializer_class = TimetableSlotSerializer
    permission_classes = [IsAuthenticated, IsTenantMember, ReadAnyWriteAdmin]
    http_method_names = ["get", "post", "patch", "delete"]
    pagination_class = None

    def get_queryset(self):
        u, t = self.request.user, self.request.tenant
        qs = (
            TimetableSlot.objects.for_tenant(t)
            .select_related("group", "course", "teacher")
            .order_by("weekday", "start_time")
        )
        if u.role == "TEACHER":
            return qs.filter(teacher=u)
        if u.role in ("STUDENT", "PARENT"):
            if u.role == "STUDENT":
                kids = [u.id]
            else:
                kids = ParentChild.objects.filter(tenant=t, parent=u).values_list(
                    "student_id", flat=True
                )
                sid = self.request.query_params.get("student")
                if sid:
                    kids = [k for k in kids if str(k) == sid]
            groups = (
                Enrollment.objects.for_tenant(t)
                .filter(student_id__in=kids, status=Enrollment.Status.ACTIVE)
                .values("group_id")
            )
            return qs.filter(group_id__in=groups)
        if u.role not in ("OWNER", "ADMIN"):
            return qs.none()
        group = self.request.query_params.get("group")
        teacher = self.request.query_params.get("teacher")
        if group:
            qs = qs.filter(group_id=group)
        if teacher:
            qs = qs.filter(teacher_id=teacher)
        return qs

    def perform_create(self, serializer):
        serializer.save(tenant=self.request.tenant)

    @action(detail=False, methods=["get"])
    def suggest(self, request):
        """GET /timetable/suggest/?group=&teacher=&minutes=45&room= (OWNER/ADMIN):
        conflict-free time slots, balanced across the week."""
        if request.user.role not in WRITE_ROLES:
            return Response({"detail": "غير مسموح."}, status=403)
        t = request.tenant
        import uuid as _uuid

        def _pk(name):
            try:
                return _uuid.UUID(str(request.query_params.get(name)))
            except (ValueError, TypeError, AttributeError):
                return None

        group = get_object_or_404(Group.objects.for_tenant(t), pk=_pk("group"))
        teacher = get_object_or_404(
            User, pk=_pk("teacher"), tenant=t, role="TEACHER", is_active=True
        )
        try:
            minutes = int(request.query_params.get("minutes", 45))
        except ValueError:
            minutes = 45
        minutes = max(15, min(minutes, 240))
        return Response(
            suggest_slots(
                t,
                group=group,
                teacher=teacher,
                minutes=minutes,
                room=request.query_params.get("room", ""),
            )  # fmt: skip
        )
