from django.db.models import Count, IntegerField, Q, Value
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import ParentChild, User
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import HasRole, IsTenantMember
from apps.dashboard.risk import teacher_scope_enrollments
from apps.notifications.models import Notification
from apps.notifications.services import notify

from .models import Message, Thread

# OWNER/ADMIN get oversight access to every tenant thread (list/read/reply in
# /messages); starting a NEW thread stays teacher<->parent only (see post below).
ROLES = HasRole("OWNER", "ADMIN", "TEACHER", "PARENT")


class BodySerializer(serializers.Serializer):
    body = serializers.CharField(max_length=2000, trim_whitespace=True)


def _name(u):
    # Never fall back to an email address: a parent/teacher with no
    # display name must not have their login email shown to the other side.
    return f"{u.first_name} {u.last_name}".strip() or "مستخدم"


def _thread_row(t, me):
    if me.role in ("OWNER", "ADMIN"):
        other = f"{_name(t.teacher)} ↔ {_name(t.parent)}"
    elif me.role == "TEACHER":
        other = _name(t.parent)
    else:
        other = _name(t.teacher)
    return {
        "id": str(t.id),
        "other": other,
        "teacher": _name(t.teacher),
        "parent": _name(t.parent),
        "student": _name(t.student),
        "last_message_at": t.last_message_at,
        "unread": getattr(t, "unread", 0),
    }


def _my_threads(request):
    u = request.user
    qs = Thread.objects.for_tenant(request.tenant)
    if u.role == "OWNER":
        return qs  # owner oversight only; ADMIN is not a participant
    if u.role == "ADMIN":
        return qs.none()
    field = "teacher" if u.role == "TEACHER" else "parent"
    return qs.filter(**{field: u})


def _allowed_pair(tenant, teacher, parent, student):
    """The only way to open a conversation: the student is linked to this parent AND
    sits in this teacher's scope."""
    return (
        ParentChild.objects.filter(tenant=tenant, parent=parent, student=student).exists()
        and teacher_scope_enrollments(tenant, teacher).filter(student=student).exists()
    )


def _teachers_of_student(tenant, student_id):
    """Active teachers whose assignment covers the student's group (same scope rule as
    teacher_scope_enrollments, but resolved in one query instead of one per teacher)."""
    from django.db.models import Q

    from apps.people.models import Enrollment, TeacherAssignment

    groups = list(
        Enrollment.objects.for_tenant(tenant)
        .filter(student_id=student_id, status=Enrollment.Status.ACTIVE)
        .values("group_id", "group__grade_id", "group__academic_year_id")
    )
    if not groups:
        return []
    cond = Q()
    for g in groups:
        cond |= Q(groups=g["group_id"]) | Q(
            groups__isnull=True,
            course__grade_id=g["group__grade_id"],
            course__academic_year_id=g["group__academic_year_id"],
        )
    ids = TeacherAssignment.objects.for_tenant(tenant).filter(cond).values("teacher_id")
    return list(User.objects.filter(tenant=tenant, role="TEACHER", is_active=True, id__in=ids))


class ContactsView(TenantContextMixin, APIView):
    """GET /messaging/contacts/ — who the caller may start a conversation with."""

    permission_classes = [IsAuthenticated, IsTenantMember, ROLES]

    def get(self, request):
        t, u = request.tenant, request.user
        out = []
        if u.role in ("OWNER", "ADMIN"):
            return Response(out)
        if u.role == "TEACHER":
            sids = teacher_scope_enrollments(t, u).values("student_id")
            links = ParentChild.objects.filter(tenant=t, student_id__in=sids).select_related(
                "parent", "student"
            )
            for l in links:
                out.append({"user_id": str(l.parent_id), "name": _name(l.parent),
                            "student_id": str(l.student_id), "student": _name(l.student)})  # fmt: skip
        else:
            for l in ParentChild.objects.filter(tenant=t, parent=u).select_related("student"):
                for te in _teachers_of_student(t, l.student_id):
                    out.append({"user_id": str(te.id), "name": _name(te),
                                "student_id": str(l.student_id), "student": _name(l.student)})  # fmt: skip
        seen, unique = set(), []
        for row in out:
            key = (row["user_id"], row["student_id"])
            if key not in seen:
                seen.add(key)
                unique.append(row)
        return Response(unique)


class ThreadListView(TenantContextMixin, APIView):
    permission_classes = [IsAuthenticated, IsTenantMember, ROLES]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "message_send"

    def get_throttles(self):
        return super().get_throttles() if self.request.method == "POST" else []

    def get(self, request):
        qs = (
            _my_threads(request)
            .select_related("teacher", "parent", "student")
            .annotate(
                unread=Value(0, output_field=IntegerField())
                if request.user.role in ("OWNER", "ADMIN")
                else Count(
                    "messages",
                    filter=Q(messages__read_at__isnull=True) & ~Q(messages__sender=request.user),
                )
            )
        )
        return Response([_thread_row(t, request.user) for t in qs[:100]])

    def post(self, request):
        """Start (or reuse) a thread and send the first message.
        body: {user_id (the other person), student_id, body}"""
        if request.user.role in ("OWNER", "ADMIN"):
            return Response(
                {"detail": "الإدارة ترد داخل المحادثات القائمة أو ترسل إعلانًا عامًا."},
                status=status.HTTP_403_FORBIDDEN,
            )
        s = BodySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        t, u = request.tenant, request.user
        other = get_object_or_404(User, pk=request.data.get("user_id"), tenant=t)
        student = get_object_or_404(
            User, pk=request.data.get("student_id"), tenant=t, role="STUDENT"
        )
        teacher, parent = (u, other) if u.role == "TEACHER" else (other, u)
        if not other.is_active:
            return Response(
                {"detail": "لا يمكنك مراسلة هذا الشخص."}, status=status.HTTP_403_FORBIDDEN
            )
        if teacher.role != "TEACHER" or parent.role != "PARENT":
            return Response({"detail": "غير مسموح."}, status=status.HTTP_403_FORBIDDEN)
        if not _allowed_pair(t, teacher, parent, student):
            return Response(
                {"detail": "لا يمكنك مراسلة هذا الشخص."}, status=status.HTTP_403_FORBIDDEN
            )
        thread, _ = Thread.objects.get_or_create(
            tenant=t, teacher=teacher, parent=parent, student=student
        )
        return _send(thread, u, other, s.validated_data["body"])


def _send(thread, sender, recipient, body):
    m = Message.objects.create(tenant=thread.tenant, thread=thread, sender=sender, body=body)
    Thread.objects.filter(pk=thread.pk).update(last_message_at=m.created_at)
    recipients = recipient if isinstance(recipient, (list, tuple)) else [recipient]
    for r in recipients:
        if r.id == sender.id:
            continue
        notify(
            r,
            Notification.Type.SYSTEM,
            "رسالة جديدة",
            f"من {_name(sender)}",
            f"/messages?thread={thread.id}",
        )
    return Response({"id": str(m.id), "thread_id": str(thread.id)}, status=status.HTTP_201_CREATED)


class ThreadDetailView(TenantContextMixin, APIView):
    permission_classes = [IsAuthenticated, IsTenantMember, ROLES]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "message_send"

    def get_throttles(self):
        return super().get_throttles() if self.request.method == "POST" else []

    def _thread(self, request, pk):
        return get_object_or_404(_my_threads(request).select_related("teacher", "parent"), pk=pk)

    def get(self, request, pk):
        th = self._thread(request, pk)
        if request.user.role != "OWNER" and not _allowed_pair(
            request.tenant, th.teacher, th.parent, th.student
        ):
            return Response({"detail": "لم تعد المراسلة متاحة."}, status=status.HTTP_403_FORBIDDEN)
        if request.user.role not in ("OWNER", "ADMIN"):
            Message.objects.filter(thread=th, read_at__isnull=True).exclude(
                sender=request.user
            ).update(read_at=timezone.now())
        msgs = th.messages.select_related("sender")
        return Response(
            {
                **_thread_row(th, request.user),
                "messages": [
                    {
                        "id": str(m.id),
                        "mine": m.sender_id == request.user.id,
                        "body": m.body,
                        "at": m.created_at,
                    }
                    for m in msgs  # fmt: skip
                ],
            }
        )

    def post(self, request, pk):
        s = BodySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        th = self._thread(request, pk)
        if request.user.role == "OWNER":
            other = [th.teacher, th.parent]
        else:
            other = th.parent if request.user.id == th.teacher_id else th.teacher
        # re-check the relationship still holds (e.g. child unenrolled or link removed)
        if not _allowed_pair(request.tenant, th.teacher, th.parent, th.student):
            return Response({"detail": "لم تعد المراسلة متاحة."}, status=status.HTTP_403_FORBIDDEN)
        return _send(th, request.user, other, s.validated_data["body"])
