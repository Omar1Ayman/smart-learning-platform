from django.db.models import Q
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.common.mixins import TenantContextMixin, UUIDLookupMixin

from .models import Notification, NotificationPreference
from .serializers import NotificationSerializer

_ANNOUNCEMENT_LINK_RE = r"^/messages\?announcement=[0-9a-fA-F-]{36}$"


def visible_notifications(user):
    """Own notifications, with announcement-audience defense in depth.

    An ANNOUNCEMENT bell item pointing at a specific announcement is
    visible only to a role-valid recipient of that announcement (or its
    sender). A bad seed / legacy recipient row therefore cannot leak a
    parents-only announcement into a student's bell even before the
    purge migration runs. Generic /messages announcement items (seeded
    before specific links) are matched by announcement title in the
    title/message and hidden the same way.
    """
    from apps.messaging.models import (
        Announcement,
        AnnouncementRecipient,
        audience_allows_role,
    )

    valid_ids = {
        str(r.announcement_id)
        for r in AnnouncementRecipient.objects.filter(user=user).select_related(
            "announcement"
        )
        if audience_allows_role(r.announcement.audience, user.role)
    }
    valid_ids |= {
        str(i)
        for i in Announcement.objects.filter(sender=user).values_list("id", flat=True)
    }
    valid_links = [f"/messages?announcement={i}" for i in valid_ids]
    qs = Notification.objects.filter(user=user).filter(
        ~Q(type=Notification.Type.ANNOUNCEMENT, link__regex=_ANNOUNCEMENT_LINK_RE)
        | Q(link__in=valid_links)
    )
    # Generic-link announcement items: hide when they name an announcement
    # (in the same tenant) this user is not a role-valid recipient/sender of.
    generic = list(
        qs.filter(type=Notification.Type.ANNOUNCEMENT)
        .exclude(link__regex=_ANNOUNCEMENT_LINK_RE)
        .values("id", "tenant_id", "title", "message")
    )
    if generic:
        tenant_ids = {g["tenant_id"] for g in generic if g["tenant_id"]}
        anns = list(
            Announcement.objects.filter(tenant_id__in=tenant_ids).values(
                "id", "tenant_id", "title"
            )
        ) if tenant_ids else []
        bad = []
        for g in generic:
            text = f"{g['title']} {g['message']}"
            named = [
                a for a in anns
                if a["tenant_id"] == g["tenant_id"] and a["title"] and a["title"] in text
            ]
            if named and not any(str(a["id"]) in valid_ids for a in named):
                bad.append(g["id"])
        if bad:
            qs = qs.exclude(id__in=bad)
    return qs



class NotificationViewSet(UUIDLookupMixin, TenantContextMixin, ReadOnlyModelViewSet):
    """Read-only + mark-read + bulk-delete notifications.

    A user only ever sees their own notifications — enforced by the
    queryset, not a permission class, so guessing an ID returns 404
    rather than 403 (attacker learns nothing about whether the ID exists).

    Batch 12 (Milestone 3): added
      - `?type__in=A,B,C` filter (comma-separated notification types)
      - POST /notifications/bulk_delete/  body: {ids: [...]}
      - POST /notifications/<id>/mark_unread/ — undo a mark-read
    """

    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post"]

    def get_queryset(self):
        qs = visible_notifications(self.request.user)

        # Batch 12: type__in filter (comma-separated list).
        is_read = self.request.query_params.get("is_read")
        if is_read is not None:
            lowered = is_read.strip().lower()
            if lowered in ("true", "1", "yes"):
                qs = qs.filter(is_read=True)
            elif lowered in ("false", "0", "no"):
                qs = qs.filter(is_read=False)
        single_type = self.request.query_params.get("type")
        if single_type:
            qs = qs.filter(type=single_type)
        type_in = self.request.query_params.get("type__in")
        if type_in:
            types = [t.strip() for t in type_in.split(",") if t.strip()]
            if types:
                qs = qs.filter(type__in=types)

        return qs

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        """Mark a single notification as read."""
        n = self.get_object()
        if not n.is_read:
            n.is_read = True
            n.save(update_fields=["is_read"])
            _sync_announcement_read(request.user, [n])
        return Response(self.get_serializer(n).data)

    @action(detail=True, methods=["post"], url_path="mark_unread")
    def mark_unread(self, request, pk=None):
        """Batch 12: undo an accidental mark-as-read."""
        n = self.get_object()
        if n.is_read:
            n.is_read = False
            n.save(update_fields=["is_read"])
        return Response(self.get_serializer(n).data)

    @action(detail=False, methods=["post"])
    def mark_all_read(self, request):
        """Mark every unread notification as read."""
        unread_qs = visible_notifications(request.user).filter(is_read=False)
        unread = list(unread_qs.values("type", "link"))
        count = unread_qs.update(is_read=True)
        _sync_announcement_read(request.user, unread)
        return Response({"marked_read": count})

    @action(detail=False, methods=["get"])
    def unread_count(self, request):
        count = visible_notifications(request.user).filter(is_read=False).count()
        return Response({"count": count})

    @action(detail=False, methods=["post"], url_path="bulk_delete")
    def bulk_delete(self, request):
        """Batch 12: delete a batch of the caller's own notifications.

        Scope is enforced at the queryset level — a malicious caller
        passing someone else's IDs simply gets those IDs silently
        ignored (never deleted, never leaked as "not found" vs "exists").
        """
        ids = request.data.get("ids")
        if not isinstance(ids, list) or not ids:
            return Response(
                {"error": {"status": 400, "detail": "يجب اختيار إشعار واحد على الأقل."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(ids) > 100:
            return Response(
                {
                    "error": {
                        "status": 400,
                        "detail": "الحد الأقصى 100 إشعار في الدفعة الواحدة.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        import uuid as _uuid

        clean_ids = []
        for raw in ids:
            try:
                clean_ids.append(_uuid.UUID(str(raw)))
            except (ValueError, TypeError, AttributeError):
                continue
        # Only own notifications are visible — others are silently ignored.
        deleted_qs = Notification.objects.filter(user=request.user, id__in=clean_ids)
        count = deleted_qs.count()
        deleted_qs.delete()

        return Response({"deleted": count})


class NotificationCenterView(TenantContextMixin, APIView):
    """GET /notifications/center/ — unread counts by category for the
    notification center header. Own notifications only."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        from django.db.models import Count

        rows = (
            visible_notifications(request.user).filter(is_read=False)
            .values("type")
            .annotate(count=Count("id"))
        )
        by_type = {r["type"]: r["count"] for r in rows}
        return Response({
            "unread_total": sum(by_type.values()),
            "unread_by_type": by_type,
            "channels_live": ["in_app"],
            "channels_pending": ["email", "push", "whatsapp"],
        })


class NotificationPreferenceView(TenantContextMixin, APIView):
    """GET/PATCH /notifications/preferences/ — own preferences only."""

    permission_classes = [IsAuthenticated]

    def _row(self, pref):
        return {
            "in_app": pref.in_app, "email": pref.email, "push": pref.push,
            "whatsapp": pref.whatsapp, "muted_types": pref.muted_types,
            "channels_live": ["in_app"],
            "channels_note": "الإشعارات داخل المنصة فعالة الآن؛ البريد والدفع وواتساب تفضيلات محفوظة لحين ربط المزودين.",
        }

    def get(self, request):
        pref, _ = NotificationPreference.objects.get_or_create(user=request.user)
        return Response(self._row(pref))

    def patch(self, request):
        pref, _ = NotificationPreference.objects.get_or_create(user=request.user)
        for field in ("in_app", "email", "push", "whatsapp"):
            if field in request.data:
                value = request.data[field]
                if not isinstance(value, bool):
                    return Response(
                        {"detail": f"قيمة {field} يجب أن تكون صحيحة أو خاطئة."}, status=400
                    )
                setattr(pref, field, value)
        if "muted_types" in request.data:
            muted = request.data["muted_types"]
            if not isinstance(muted, list):
                return Response({"detail": "muted_types يجب أن تكون قائمة."}, status=400)
            valid = set(Notification.Type.values)
            pref.muted_types = list(dict.fromkeys(m for m in muted if m in valid))[:30]
        pref.save()
        return Response(self._row(pref))


def _sync_announcement_read(user, notifications):
    """Reading an ANNOUNCEMENT bell item also marks the announcement
    itself read, so bell badge and messages badge never disagree."""
    import re

    from django.utils import timezone

    from apps.messaging.models import AnnouncementRecipient

    ids = []
    for n in notifications:
        ntype = n["type"] if isinstance(n, dict) else n.type
        link = n["link"] if isinstance(n, dict) else n.link
        if ntype == Notification.Type.ANNOUNCEMENT:
            m = re.match(r"^/messages\?announcement=([0-9a-fA-F-]{36})$", link or "")
            if m:
                ids.append(m.group(1))
    if ids:
        AnnouncementRecipient.objects.filter(
            user=user, announcement_id__in=ids, read_at__isnull=True
        ).update(read_at=timezone.now())
