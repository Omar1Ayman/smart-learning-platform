"""Bulk announcements: OWNER/ADMIN school-wide, TEACHER own groups only.

Recipients are resolved server-side from the tenant + audience (never from a
client-supplied user list), snapshotted into AnnouncementRecipient rows, and
notified in-app (link back to /messages). Students/parents/teachers read the
announcements addressed to them; the sender also sees what they sent.
"""

from django.db import transaction
from django.db.models import Exists, OuterRef, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.academics.models import Group
from apps.accounts.models import ParentChild, User
from apps.common.mixins import TenantContextMixin
from apps.common.permissions import IsTenantMember
from apps.notifications.models import Notification
from apps.notifications.services import notify_many
from apps.people.models import Enrollment, TeacherAssignment

from .models import AUDIENCE_ROLES, Announcement, AnnouncementRecipient, audience_allows_role  # noqa: F401  (re-exported)

GROUP_AUDIENCES = ("GROUP", "GROUP_PARENTS", "GROUP_ALL")

def _name(u):
    # Never fall back to an email address: a parent/teacher with no
    # display name must not have their login email shown to the other side.
    return f"{u.first_name} {u.last_name}".strip() or "مستخدم"


def teacher_group_ids(tenant, teacher):
    """THE canonical teacher->groups resolution, used by homework,
    announcements, gradebook and attendance alike (attendance used to
    re-derive it and could disagree).

    A group counts when ANY of these say the teacher teaches it:
    - TeacherAssignment narrowed to the group, or whole-grade
      (no narrowed groups; course grade+year match the group), or
    - a TimetableSlot naming this teacher for the group.
    """
    assignments = TeacherAssignment.objects.for_tenant(tenant).filter(teacher=teacher)
    narrowed = set(
        assignments.filter(groups__isnull=False).values_list("groups__id", flat=True)
    )
    whole = assignments.filter(
        groups__isnull=True,
        course__grade_id=OuterRef("grade_id"),
        course__academic_year_id=OuterRef("academic_year_id"),
    )
    whole_ids = set(
        Group.objects.for_tenant(tenant)
        .filter(Exists(whole))
        .values_list("id", flat=True)
    )
    from apps.timetable.models import TimetableSlot

    timetable_ids = set(
        TimetableSlot.objects.for_tenant(tenant)
        .filter(teacher=teacher)
        .values_list("group_id", flat=True)
    )
    return narrowed | whole_ids | timetable_ids


def _resolve_recipients(tenant, sender, audience, group):
    """Active users in THIS tenant matching the audience, sender excluded."""
    base = User.objects.filter(tenant=tenant, is_active=True).exclude(pk=sender.pk)
    if audience == "SCHOOL":
        return list(base)
    role_for = {"STUDENTS": "STUDENT", "PARENTS": "PARENT", "TEACHERS": "TEACHER"}
    if audience in role_for:
        return list(base.filter(role=role_for[audience]))
    student_ids = (
        Enrollment.objects.for_tenant(tenant)
        .filter(group=group, status=Enrollment.Status.ACTIVE)
        .values_list("student_id", flat=True)
    )
    if audience == "GROUP":
        return list(base.filter(role="STUDENT", id__in=student_ids))
    parent_ids = ParentChild.objects.filter(tenant=tenant, student_id__in=student_ids).values(
        "parent_id"
    )
    if audience == "GROUP_PARENTS":
        return list(base.filter(role="PARENT", id__in=parent_ids))
    # GROUP_ALL
    return list(
        base.filter(
            Q(role="STUDENT", id__in=student_ids) | Q(role="PARENT", id__in=parent_ids)
        ).distinct()
    )


class AnnouncementSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200, trim_whitespace=True)
    body = serializers.CharField(max_length=4000, trim_whitespace=True)
    audience = serializers.ChoiceField(choices=Announcement.Audience.choices)
    group_id = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs):
        if attrs["audience"] in GROUP_AUDIENCES and not attrs.get("group_id"):
            raise serializers.ValidationError("اختر المجموعة المستهدفة.")
        if attrs["audience"] not in GROUP_AUDIENCES and attrs.get("group_id"):
            raise serializers.ValidationError("المجموعة تُحدد فقط لإعلانات المجموعات.")
        return attrs


def _row(a, me, read_at, is_recipient):
    return {
        "id": str(a.id),
        "title": a.title,
        "body": a.body,
        "audience": a.audience,
        "group_id": str(a.group_id) if a.group_id else None,
        "group_name": a.group.name if a.group_id else None,
        "sender": _name(a.sender),
        "sender_role": a.sender.role,
        "mine": a.sender_id == me.id,
        "is_recipient": is_recipient,
        "read_at": read_at,
        "recipient_count": a.recipient_count,
        "created_at": a.created_at,
    }


class AnnouncementListView(TenantContextMixin, APIView):
    """GET: announcements addressed to me + ones I sent.
    POST (OWNER/ADMIN/TEACHER): send to an audience in my scope."""

    permission_classes = [IsAuthenticated, IsTenantMember]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "message_send"

    def get_throttles(self):
        return super().get_throttles() if self.request.method == "POST" else []

    def get(self, request):
        mine = {
            r.announcement_id: r.read_at
            for r in AnnouncementRecipient.objects.for_tenant(request.tenant)
            .filter(user=request.user)
            .select_related("announcement")
            if audience_allows_role(r.announcement.audience, request.user.role)
        }
        qs = (
            Announcement.objects.for_tenant(request.tenant)
            .filter(Q(id__in=mine) | Q(sender=request.user))
            .select_related("sender", "group")
            .order_by("-created_at")[:100]
        )
        return Response(
            [_row(a, request.user, mine.get(a.id), a.id in mine) for a in qs]
        )

    @transaction.atomic
    def post(self, request):
        if request.user.role not in ("OWNER", "ADMIN", "TEACHER"):
            return Response({"detail": "غير مسموح."}, status=status.HTTP_403_FORBIDDEN)
        s = AnnouncementSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d, tenant, sender = s.validated_data, request.tenant, request.user
        group = None
        if d["audience"] in GROUP_AUDIENCES:
            group = get_object_or_404(Group.objects.for_tenant(tenant), pk=d["group_id"])
            if sender.role == "TEACHER" and group.id not in teacher_group_ids(tenant, sender):
                return Response(
                    {"detail": "يمكنك الإعلان لمجموعاتك فقط."},
                    status=status.HTTP_403_FORBIDDEN,
                )
        elif sender.role == "TEACHER":
            return Response(
                {"detail": "المعلم يعلن لمجموعاته فقط، والإعلان العام للإدارة."},
                status=status.HTTP_403_FORBIDDEN,
            )
        recipients = _resolve_recipients(tenant, sender, d["audience"], group)
        if not recipients:
            return Response(
                {"detail": "لا يوجد مستلمون مطابقون لهذا الجمهور."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        a = Announcement.objects.create(
            tenant=tenant,
            sender=sender,
            title=d["title"],
            body=d["body"],
            audience=d["audience"],
            group=group,
            recipient_count=len(recipients),
        )
        AnnouncementRecipient.objects.bulk_create(
            [
                AnnouncementRecipient(tenant=tenant, announcement=a, user=u)
                for u in recipients
            ]
        )
        notify_many(
            recipients,
            Notification.Type.ANNOUNCEMENT,
            f"إعلان: {a.title}",
            a.body[:200],
            f"/messages?announcement={a.id}",
        )
        return Response(_row(a, sender, None, False), status=status.HTTP_201_CREATED)


class AnnouncementReadView(TenantContextMixin, APIView):
    permission_classes = [IsAuthenticated, IsTenantMember]

    def post(self, request, pk):
        r = get_object_or_404(
            AnnouncementRecipient.objects.for_tenant(request.tenant)
            .filter(user=request.user)
            .select_related("announcement"),
            announcement_id=pk,
        )
        if not audience_allows_role(r.announcement.audience, request.user.role):
            return Response({"detail": "غير موجود."}, status=status.HTTP_404_NOT_FOUND)
        if r.read_at is None:
            r.read_at = timezone.now()
            r.save(update_fields=["read_at", "updated_at"])
        # Keep the bell badge in sync with the messages page.
        Notification.objects.filter(
            user=request.user, type=Notification.Type.ANNOUNCEMENT,
            link=f"/messages?announcement={pk}", is_read=False,
        ).update(is_read=True)
        return Response({"id": str(pk), "read_at": r.read_at})


class AnnouncementDetailView(TenantContextMixin, APIView):
    """DELETE /messaging/announcements/{id}/ — sender or OWNER/ADMIN.

    Deletes the announcement, its recipient rows (cascade) and the bell
    notifications it created (matched by their announcement link), so a
    deleted announcement leaves nothing behind in anyone's inbox.
    Cross-tenant ids are 404; other same-tenant users get 403.
    """

    permission_classes = [IsAuthenticated, IsTenantMember]

    def delete(self, request, pk):
        announcement = get_object_or_404(
            Announcement.objects.for_tenant(request.tenant), pk=pk
        )
        if announcement.sender_id != request.user.id and request.user.role not in (
            "OWNER",
            "ADMIN",
        ):
            return Response(
                {"detail": "يمكن حذف الإعلان بواسطة مرسله أو الإدارة فقط."},
                status=status.HTTP_403_FORBIDDEN,
            )
        notifications_deleted, _ = Notification.objects.filter(
            tenant=request.tenant,
            type=Notification.Type.ANNOUNCEMENT,
            link=f"/messages?announcement={announcement.id}",
        ).delete()
        announcement_id = str(announcement.id)
        announcement.delete()  # recipients cascade
        return Response(
            {
                "id": announcement_id,
                "deleted": True,
                "notifications_deleted": notifications_deleted,
                "detail": "تم حذف الإعلان وإشعاراته.",
            }
        )
