import pytest
from django.core.management import call_command

from apps.notifications.models import Notification

from .factories import EnrollmentFactory, GroupFactory, UserFactory
from .test_at_risk import _attend, _exam, _teacher_with_course

pytestmark = pytest.mark.django_db


def test_alerts_created_once_per_week_for_owner_and_teacher():
    g = GroupFactory()
    t = g.tenant
    teacher = _teacher_with_course(g)
    s = EnrollmentFactory(group=g).student
    _attend(g, teacher, s, ["ABSENT", "ABSENT", "PRESENT", "ABSENT"])
    _exam(t, s, 3)
    owner = UserFactory(tenant=t, role="OWNER")
    call_command("notify_risk_alerts", tenant=t.slug)
    got = set(Notification.objects.filter(tenant=t).values_list("user_id", flat=True))
    assert owner.id in got and teacher.id in got
    n = Notification.objects.count()
    call_command("notify_risk_alerts", tenant=t.slug)
    assert Notification.objects.count() == n  # idempotent within a week
