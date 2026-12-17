from django.db import models

from apps.common.models import TenantScopedModel


class TimetableSlot(TenantScopedModel):
    """One weekly recurring lesson: a group, a course, a teacher, a weekday and a time range.

    Weekday follows Python's `date.weekday()`: 0 = Monday ... 6 = Sunday.
    """

    class Weekday(models.IntegerChoices):
        MON = 0, "الاثنين"
        TUE = 1, "الثلاثاء"
        WED = 2, "الأربعاء"
        THU = 3, "الخميس"
        FRI = 4, "الجمعة"
        SAT = 5, "السبت"
        SUN = 6, "الأحد"

    group = models.ForeignKey("academics.Group", on_delete=models.CASCADE, related_name="slots")
    course = models.ForeignKey("academics.Course", on_delete=models.CASCADE, related_name="slots")
    teacher = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="timetable_slots"
    )
    weekday = models.PositiveSmallIntegerField(choices=Weekday.choices)
    start_time = models.TimeField()
    end_time = models.TimeField()
    room = models.CharField(max_length=50, blank=True, default="")

    class Meta:
        ordering = ["weekday", "start_time"]
        indexes = [
            models.Index(fields=["tenant", "weekday"]),
            models.Index(fields=["tenant", "teacher", "weekday"]),
        ]
