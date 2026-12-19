from rest_framework import serializers

from apps.academics.models import Course, Group
from apps.accounts.models import User

from .models import TimetableSlot
from .services import find_conflicts


class TimetableSlotSerializer(serializers.ModelSerializer):
    group_name = serializers.CharField(source="group.name", read_only=True)
    course_name = serializers.CharField(source="course.name", read_only=True)
    teacher_name = serializers.SerializerMethodField()
    weekday_label = serializers.CharField(source="get_weekday_display", read_only=True)

    class Meta:
        model = TimetableSlot
        fields = [
            "id", "group", "group_name", "course", "course_name", "teacher", "teacher_name",
            "weekday", "weekday_label", "start_time", "end_time", "room",
        ]  # fmt: skip

    def get_teacher_name(self, obj):
        return f"{obj.teacher.first_name} {obj.teacher.last_name}".strip()

    def validate(self, attrs):
        tenant = self.context["request"].tenant
        inst = self.instance
        g = attrs.get("group", getattr(inst, "group", None))
        c = attrs.get("course", getattr(inst, "course", None))
        t = attrs.get("teacher", getattr(inst, "teacher", None))
        start = attrs.get("start_time", getattr(inst, "start_time", None))
        end = attrs.get("end_time", getattr(inst, "end_time", None))
        if not Group.objects.for_tenant(tenant).filter(pk=g.pk).exists():
            raise serializers.ValidationError({"group": "المجموعة غير موجودة."})
        if not Course.objects.for_tenant(tenant).filter(pk=c.pk).exists():
            raise serializers.ValidationError({"course": "المادة غير موجودة."})
        if t.tenant_id != tenant.id or t.role != User.Role.TEACHER or not t.is_active:
            raise serializers.ValidationError({"teacher": "المعلم غير صالح."})
        if c.grade_id != g.grade_id or c.academic_year_id != g.academic_year_id:
            raise serializers.ValidationError(
                {"course": "المقرر لا ينتمي إلى صف المجموعة وسنتها الدراسية."}
            )
        # Normalize the room so " Room 1 " and "room 1" are one room.
        room = " ".join(str(attrs.get("room", getattr(inst, "room", "")) or "").split())
        attrs["room"] = room
        weekday = attrs.get("weekday", getattr(inst, "weekday", None))
        if weekday == 4:  # Friday — weekend, no lessons
            raise serializers.ValidationError(
                {"weekday": "يوم الجمعة إجازة — لا تُجدول حصص فيه."}
            )
        if start >= end:
            raise serializers.ValidationError({"end_time": "وقت النهاية يجب أن يكون بعد البداية."})
        msgs = find_conflicts(
            tenant,
            group=g,
            teacher=t,
            room=room,
            weekday=weekday,
            start_time=start,
            end_time=end,
            exclude_id=inst.pk if inst else None,
        )
        if msgs:
            raise serializers.ValidationError({"conflicts": msgs})
        return attrs
