"""Conflict checks for timetable slots. Two slots clash when they share a weekday and their
time ranges overlap (touching ends, e.g. 09:00-10:00 and 10:00-11:00, do not clash)."""

from .models import TimetableSlot


def find_conflicts(tenant, *, group, teacher, room, weekday, start_time, end_time, exclude_id=None):
    """Return a list of Arabic conflict messages (empty = no conflict)."""
    qs = TimetableSlot.objects.for_tenant(tenant).filter(
        weekday=weekday, start_time__lt=end_time, end_time__gt=start_time
    )
    if exclude_id:
        qs = qs.exclude(pk=exclude_id)
    msgs = []
    if qs.filter(teacher=teacher).exists():
        msgs.append("المعلم لديه حصة أخرى في نفس الوقت.")
    if qs.filter(group=group).exists():
        msgs.append("المجموعة لديها حصة أخرى في نفس الوقت.")
    if room and qs.filter(room__iexact=room).exists():
        msgs.append("القاعة محجوزة في نفس الوقت.")
    return msgs


def suggest_slots(tenant, *, group, teacher, minutes=45, room="", day_start=8 * 60, day_end=14 * 60,
                  days=(5, 6, 0, 1, 2, 3), limit=8):  # fmt: skip
    """Conflict-free slots for (group, teacher[, room]), best first.

    Ranking (a heuristic, not an optimiser): prefer days where the group and the teacher have
    fewer lessons already, so the week stays balanced; then earlier in the day."""
    from datetime import time

    def t(m):
        return time(m // 60, m % 60)

    days = tuple(d for d in days if d != 4)  # Friday is never suggested
    all_slots = list(TimetableSlot.objects.for_tenant(tenant).filter(weekday__in=days))
    out = []
    for d in days:
        today = [s for s in all_slots if s.weekday == d]
        g_load = sum(1 for s in today if s.group_id == group.id)
        t_load = sum(1 for s in today if s.teacher_id == teacher.id)
        for start in range(day_start, day_end - minutes + 1, 15):
            st, en = t(start), t(start + minutes)
            busy = any(
                s.start_time < en
                and s.end_time > st
                and (
                    s.group_id == group.id
                    or s.teacher_id == teacher.id
                    or (room and s.room.lower() == room.lower())
                )
                for s in today
            )
            if not busy:
                out.append((g_load + t_load, start, d))
    out.sort()
    # at most 2 suggestions per day so the list shows variety
    picked, per_day = [], {}
    for _load, start, d in out:
        if per_day.get(d, 0) >= 2:
            continue
        per_day[d] = per_day.get(d, 0) + 1
        picked.append({"weekday": d, "start_time": t(start).strftime("%H:%M"),
                       "end_time": t(start + minutes).strftime("%H:%M")})  # fmt: skip
        if len(picked) >= limit:
            break
    return picked
