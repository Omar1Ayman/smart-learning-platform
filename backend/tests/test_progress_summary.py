import pytest

from apps.accounts.models import ParentChild

from .factories import EnrollmentFactory, GroupFactory, StudentUserFactory, UserFactory
from .test_at_risk import _attend, _client, _exam, _teacher_with_course

pytestmark = pytest.mark.django_db


def _url(s):
    return f"/api/v1/dashboard/students/{s.id}/progress-summary/"


def test_summary_text_trends_and_access():
    g = GroupFactory()
    t = g.tenant
    teacher = _teacher_with_course(g)
    s = EnrollmentFactory(group=g).student
    # recent 4 weeks (days 1-27 ago): half absent; earlier weeks: all present
    _attend(g, teacher, s, ["ABSENT", "PRESENT", "ABSENT", "PRESENT"])
    _exam(t, s, 4)
    owner = UserFactory(tenant=t, role="OWNER")
    r = _client(owner).get(_url(s))
    assert r.status_code == 200
    d = r.json()
    assert d["draft"] is True and d["attendance_now"] == 50.0
    assert "التواصل مع ولي الأمر" in d["text"]  # attendance < 75 -> parent contact step
    # student with no data: honest "no data" lines, no crash
    empty = EnrollmentFactory(group=g).student
    d2 = _client(owner).get(_url(empty)).json()
    assert "لا توجد حصص" in d2["text"] and d2["attendance_now"] is None


def test_scope_teacher_parent_other_roles():
    g = GroupFactory()
    t = g.tenant
    teacher = _teacher_with_course(g)
    mine = EnrollmentFactory(group=g).student
    outsider = EnrollmentFactory(group=GroupFactory(tenant=t)).student
    parent = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=parent, student=mine)
    assert _client(teacher).get(_url(mine)).status_code == 200
    assert _client(teacher).get(_url(outsider)).status_code == 404
    assert _client(parent).get(_url(mine)).status_code == 200
    assert _client(parent).get(_url(outsider)).status_code == 404
    assert _client(StudentUserFactory(tenant=t)).get(_url(mine)).status_code == 403
    other = UserFactory(role="OWNER")  # other school
    assert _client(other).get(_url(mine)).status_code == 404


def test_attendance_report_pagination():
    g = GroupFactory()
    teacher = _teacher_with_course(g)
    kids = [EnrollmentFactory(group=g).student for _ in range(5)]
    for k in kids:
        _attend(g, teacher, k, ["PRESENT"])
    owner = UserFactory(tenant=g.tenant, role="OWNER")
    u = "/api/v1/dashboard/attendance-report/?days=30"
    p1 = _client(owner).get(u + "&page_size=2&page=1").json()
    p3 = _client(owner).get(u + "&page_size=2&page=3").json()
    assert p1["total"] == 5 and len(p1["students"]) == 2 and len(p3["students"]) == 1
    assert _client(owner).get(u + "&page=abc&page_size=zzz").status_code == 200
    assert (
        len(_client(owner).get(u + "&page=99&page_size=2").json()["students"]) == 1
    )  # clamped to last
    from io import BytesIO

    from openpyxl import load_workbook

    x = _client(owner).get(u + "&export=xlsx&page_size=2")
    assert load_workbook(BytesIO(x.content)).active.max_row == 6  # all 5 + header


def test_progress_summary_is_throttled(settings):
    from rest_framework.throttling import ScopedRateThrottle

    from apps.dashboard.views import StudentProgressSummaryView

    assert ScopedRateThrottle in StudentProgressSummaryView.throttle_classes
    assert StudentProgressSummaryView.throttle_scope == "progress_summary"


def _setup():
    g = GroupFactory()
    teacher = _teacher_with_course(g)
    s = EnrollmentFactory(group=g).student
    owner = UserFactory(tenant=g.tenant, role="OWNER")
    return g, teacher, s, owner


def _text(owner, s):
    return _client(owner).get(_url(s)).json()["text"]


def test_scenario_improving_attendance():
    g, teacher, s, owner = _setup()
    # recent 4 weeks all present, the 4 weeks before mostly absent
    _attend(g, teacher, s, ["PRESENT"] * 24 + ["ABSENT"] * 24)
    t = _text(owner, s)
    assert "تحسّن" in t and "التواصل مع ولي الأمر" not in t


def test_scenario_exam_decline_gives_review_step():
    g, teacher, s, owner = _setup()
    for _ in range(4):
        _exam(g.tenant, s, 4, days_ago=3)
        _exam(g.tenant, s, 9, days_ago=35)
    t = _text(owner, s)
    assert "تراجع" in t and "جلسة مراجعة" in t


def test_scenario_tiny_sample_makes_no_trend_claim():
    g, teacher, s, owner = _setup()
    _exam(g.tenant, s, 9, days_ago=35)
    _exam(g.tenant, s, 8, days_ago=3)
    t = _text(owner, s)
    assert "تراجع" not in t and "تحسّن" not in t


def test_scenario_attendance_and_exams_both_bad_gets_both_steps():
    g, teacher, s, owner = _setup()
    _attend(g, teacher, s, ["ABSENT", "ABSENT", "PRESENT", "ABSENT", "ABSENT", "PRESENT"])
    for _ in range(3):
        _exam(g.tenant, s, 3, days_ago=2)
    t = _text(owner, s)
    assert "التواصل مع ولي الأمر" in t and "جلسة مراجعة" in t


def test_other_tenant_owner_cannot_read_summary():
    g, teacher, s, owner = _setup()
    stranger = UserFactory(tenant=GroupFactory().tenant, role="OWNER")
    assert _client(stranger).get(_url(s)).status_code in (403, 404)
