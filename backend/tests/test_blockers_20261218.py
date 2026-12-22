"""2026-12-18 blockers: announcement audience leak, notification
links/badge, AI exact count, fees pagination/search/currency/parent
invoice, teacher student scoping, timetable Friday, attendance
yesterday guard, duplicate apply, demo seed enrichment, TEST AUDIT
cleanup command."""

import importlib
from datetime import time, timedelta
from io import StringIO

import pytest
from django.apps import apps as django_apps
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import ParentChild
from apps.attendance.models import AttendanceSession
from apps.content.models import Content
from apps.fees.models import FeeCharge
from apps.messaging.models import Announcement, AnnouncementRecipient
from apps.notifications.models import Notification
from apps.notifications.services import notify, safe_link
from apps.people.models import TeacherAssignment
from apps.school_ops.ai_local import generate_draft_questions
from apps.school_ops.models import AdmissionApplication
from apps.tenants.models import Tenant

from .factories import (
    CourseFactory,
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherUserFactory,
    UserFactory,
)
from .test_at_risk import _client

pytestmark = pytest.mark.django_db
ANN = "/api/v1/messaging/announcements/"


def _world():
    g = GroupFactory()
    t = g.tenant
    owner = UserFactory(tenant=t, role="OWNER")
    teacher = TeacherUserFactory(tenant=t)
    student = EnrollmentFactory(group=g).student
    parent = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=parent, student=student)
    return g, t, owner, teacher, student, parent


def test_announcement_wrong_role_recipient_row_is_hidden():
    g, t, owner, teacher, student, parent = _world()
    a = Announcement.objects.create(
        tenant=t, sender=owner, title="لأولياء الأمور فقط", body="سر",
        audience="PARENTS", recipient_count=2,
    )
    # Legacy/bad-seed rows: student + teacher wrongly addressed.
    for u in (parent, student, teacher):
        AnnouncementRecipient.objects.create(tenant=t, announcement=a, user=u)
    assert [x["title"] for x in _client(parent).get(ANN).json()] == ["لأولياء الأمور فقط"]
    assert _client(student).get(ANN).json() == []
    assert _client(teacher).get(ANN).json() == []
    assert _client(student).post(f"{ANN}{a.id}/read/").status_code == 404
    assert _client(parent).post(f"{ANN}{a.id}/read/").status_code == 200


def test_notifications_is_read_filter_links_and_badge_sync():
    g, t, owner, teacher, student, parent = _world()
    a = Announcement.objects.create(
        tenant=t, sender=owner, title="إعلان", body="نص", audience="STUDENTS",
        recipient_count=1,
    )
    AnnouncementRecipient.objects.create(tenant=t, announcement=a, user=student)
    n = Notification.objects.create(
        user=student, tenant=t, type="ANNOUNCEMENT", title="إعلان",
        link=f"/messages?announcement={a.id}",
    )
    Notification.objects.create(
        user=student, tenant=t, type="FEE_DUE", title="رسوم", link="", is_read=True
    )
    c = _client(student)
    unread = c.get("/api/v1/notifications/?is_read=false").json()
    rows = unread["results"] if isinstance(unread, dict) else unread
    assert [r["id"] for r in rows] == [str(n.id)]
    assert c.get("/api/v1/notifications/unread_count/").json() == {"count": 1}
    # legacy empty link falls back to a real page; unsafe links rejected
    assert safe_link("", "FEE_DUE") == "/fees"
    assert safe_link("//evil.example/x", "SYSTEM") == "/notifications"
    assert safe_link("https://evil.example", "SYSTEM") == "/notifications"
    made = notify(student, "FEE_DUE", "x", "y", "javascript:alert(1)")
    assert made.link == "/fees"
    # reading the bell item marks the announcement read too (badge sync)
    assert c.post(f"/api/v1/notifications/{n.id}/read/").status_code == 200
    assert AnnouncementRecipient.objects.get(announcement=a, user=student).read_at
    assert c.get("/api/v1/notifications/unread_count/").json() == {"count": 1}  # fee one


def test_ai_exactly_requested_count():
    text = "المعادلة الخطية لها حل وحيد عندما يكون معامل المتغير غير صفري أبدًا."
    for count in (1, 3, 5, 10):
        drafts = generate_draft_questions(text, count=count)
        assert len(drafts) == count
        assert len({d["text"] for d in drafts}) == count
    assert generate_draft_questions(text, count=0) == []
    long_text = " ".join(
        f"الجملة رقم {i} تشرح مفهومًا مهمًا في الدرس بشكل واضح ومفصل للطلاب."
        for i in range(20)
    )
    assert len(generate_draft_questions(long_text, count=7)) == 7


def test_fees_pagination_search_currency_parent_invoice():
    g, t, owner, teacher, student, parent = _world()
    t.settings = {**(t.settings or {}), "finance_policy": {"currency": "SAR"}}
    t.save(update_fields=["settings"])
    other = EnrollmentFactory(group=g).student
    for i in range(5):
        FeeCharge.objects.create(
            tenant=t, student=student if i < 3 else other,
            title=f"قسط {i}", amount=100 + i,
            due_date=timezone.localdate() + timedelta(days=i + 1),
        )
    c = _client(owner)
    page1 = c.get("/api/v1/fees/charges/?page=1&page_size=2").json()
    assert page1["count"] == 5 and page1["pages"] == 3 and page1["currency"] == "SAR"
    assert len(page1["results"]) == 2
    assert all(r["currency"] == "SAR" for r in page1["results"])
    page3 = c.get("/api/v1/fees/charges/?page=3&page_size=2").json()
    assert len(page3["results"]) == 1
    found = c.get("/api/v1/fees/charges/?q=قسط 4").json()
    assert len(found) == 1 and found[0]["title"] == "قسط 4"
    assert c.get("/api/v1/fees/summary/").json()["currency"] == "SAR"
    mine = _client(parent).get("/api/v1/fees/my/?page=1&page_size=2").json()
    assert mine["count"] == 3 and mine["currency"] == "SAR"
    charge_id = mine["results"][0]["id"]
    inv = _client(parent).get(f"/api/v1/fees/charges/{charge_id}/invoice/")
    assert inv.status_code == 200, inv.data
    assert inv.data["currency"] == "SAR" and inv.data["invoice_number"].startswith("INV-")
    assert inv.data["guardian"] and inv.data["school"] == t.name
    stranger = UserFactory(tenant=t, role="PARENT")
    assert _client(stranger).get(
        f"/api/v1/fees/charges/{charge_id}/invoice/"
    ).status_code == 403


def test_teacher_students_scoping():
    g, t, owner, teacher, student, parent = _world()
    course = CourseFactory(tenant=t, grade=g.grade, academic_year=g.academic_year)
    assignment = TeacherAssignment.objects.create(tenant=t, teacher=teacher, course=course)
    assignment.groups.set([g])
    outsider_group = GroupFactory(tenant=t)
    outsider = EnrollmentFactory(group=outsider_group).student
    rows = _client(teacher).get("/api/v1/users/?role=STUDENT&page_size=100").json()
    rows = rows["results"] if isinstance(rows, dict) else rows
    ids = {r["id"] for r in rows}
    assert str(student.id) in ids and str(outsider.id) not in ids
    # no staff/parent leakage in the unfiltered roster either
    all_rows = _client(teacher).get("/api/v1/users/?page_size=100").json()
    all_rows = all_rows["results"] if isinstance(all_rows, dict) else all_rows
    assert {r["role"] for r in all_rows} <= {"TEACHER", "STUDENT"}
    assert str(parent.id) not in {r["id"] for r in all_rows}
    # student still only sees self
    srows = _client(student).get("/api/v1/users/?page_size=100").json()
    srows = srows["results"] if isinstance(srows, dict) else srows
    assert [r["id"] for r in srows] == [str(student.id)]


def test_timetable_friday_rejected():
    g, t, owner, teacher, student, parent = _world()
    course = CourseFactory(tenant=t, grade=g.grade, academic_year=g.academic_year)
    body = {"group": str(g.id), "course": str(course.id), "teacher": str(teacher.id),
            "weekday": 4, "start_time": "09:00", "end_time": "10:00", "room": "A1"}
    r = _client(owner).post("/api/v1/timetable/", body, format="json")
    assert r.status_code == 400 and "الجمعة" in str(r.json())
    body["weekday"] = 3  # Thursday fine
    assert _client(owner).post("/api/v1/timetable/", body, format="json").status_code == 201


def test_attendance_cannot_open_yesterday():
    g, t, owner, teacher, student, parent = _world()
    g.academic_year.activate()
    yesterday = timezone.localdate() - timedelta(days=1)
    session = AttendanceSession.objects.create(
        tenant=t, group=g, teacher=teacher, date=yesterday,
        start_time=time(8, 0), end_time=time(8, 45),
        status=AttendanceSession.Status.SCHEDULED, created_by=owner,
    )
    r = _client(owner).post(f"/api/v1/attendance/sessions/{session.id}/open/")
    assert r.status_code == 400, r.data
    session.refresh_from_db()
    assert session.status == AttendanceSession.Status.SCHEDULED
    r = _client(owner).post(
        "/api/v1/attendance/sessions/quick-start/",
        {"group": str(g.id), "date": yesterday.isoformat()}, format="json",
    )
    assert r.status_code == 400
    # today still opens
    today_session = AttendanceSession.objects.create(
        tenant=t, group=g, teacher=teacher, date=timezone.localdate(),
        start_time=time(8, 0), end_time=time(8, 45),
        status=AttendanceSession.Status.SCHEDULED, created_by=owner,
    )
    assert _client(owner).post(
        f"/api/v1/attendance/sessions/{today_session.id}/open/"
    ).status_code == 200


def test_apply_duplicate_rejected():
    g, t, owner, teacher, student, parent = _world()
    url = f"/api/v1/admissions/apply/{t.slug}/"
    payload = {"student_name": "طفل جديد", "guardian_name": "ولي أمر",
               "guardian_phone": "01001234567"}
    anon = APIClient()
    first = anon.post(url, payload, format="json")
    assert first.status_code == 201, first.data
    # same child, phone in international format, extra spaces -> duplicate
    dup = anon.post(url, {**payload, "student_name": " طفل   جديد ",
                          "guardian_phone": "+20 100 123 4567"}, format="json")
    assert dup.status_code == 409 and dup.data["duplicate"] is True
    assert "tracking_code" not in dup.data
    assert AdmissionApplication.objects.filter(tenant=t).count() == 1
    # different child same guardian is fine; rejected app may re-apply
    assert anon.post(url, {**payload, "student_name": "طفل آخر"},
                     format="json").status_code == 201
    AdmissionApplication.objects.filter(tenant=t, student_name="طفل جديد").update(
        status="REJECTED"
    )
    assert anon.post(url, payload, format="json").status_code == 201


def test_demo_seed_announcements_content_notifications(monkeypatch):
    # Test settings run DEBUG=False: use the seed double opt-in.
    from apps.common.seed_guard import DEMO_SEED_ENV_VALUE, DEMO_SEED_ENV_VAR

    monkeypatch.setenv(DEMO_SEED_ENV_VAR, DEMO_SEED_ENV_VALUE)
    call_command(
        "seed_demo_school", allow_demo_seed=True, confirm=True, stdout=StringIO()
    )
    demo = Tenant.objects.get(slug="demo-noor")
    for a in Announcement.objects.filter(tenant=demo):
        roles = set(a.recipients.values_list("user__role", flat=True))
        if a.audience == "PARENTS":
            assert roles <= {"PARENT"}, (a.title, roles)
        if a.audience == "TEACHERS":
            assert roles <= {"TEACHER"}, (a.title, roles)
        if a.audience == "GROUP":
            assert roles <= {"STUDENT"}, (a.title, roles)
        if a.audience == "GROUP_PARENTS":
            assert roles <= {"PARENT"}, (a.title, roles)
    parent_meeting = Announcement.objects.get(tenant=demo, title__contains="اجتماع أولياء")
    assert parent_meeting.audience == "PARENTS"
    content = Content.objects.filter(tenant=demo)
    assert content.filter(is_published=True).count() >= 12
    assert content.filter(is_published=False).count() == 1
    assert all(c.description for c in content)
    assert all(c.text_body for c in content)
    assert not Notification.objects.filter(tenant=demo, link="").exists()


def test_cleanup_test_audit_safe_command():
    g, t, owner, teacher, student, parent = _world()
    Announcement.objects.create(
        tenant=t, sender=owner, title="TEST AUDIT announcement", body="x",
        audience="SCHOOL",
    )
    Announcement.objects.create(
        tenant=t, sender=owner, title="إعلان حقيقي", body="x", audience="SCHOOL"
    )
    Content.objects.create(
        tenant=t, title="TEST-AUDIT content", content_type="TEXT", text_body="x"
    )
    audit_student = StudentUserFactory(tenant=t, first_name="TEST", last_name="AUDIT kid")
    out = StringIO()
    call_command("cleanup_test_audit", tenant=t.slug, stdout=out)
    assert "WOULD DELETE" in out.getvalue()
    assert Announcement.objects.filter(tenant=t).count() == 2  # dry run
    call_command("cleanup_test_audit", tenant=t.slug, confirm=True, stdout=StringIO())
    assert [a.title for a in Announcement.objects.filter(tenant=t)] == ["إعلان حقيقي"]
    assert not Content.objects.filter(tenant=t).exists()
    assert not type(audit_student).objects.filter(pk=audit_student.pk).exists()
    assert type(owner).objects.filter(pk=owner.pk).exists()


def test_demo_parent_meeting_mislabeled_school_migration():
    g, t, owner, teacher, student, parent = _world()
    t.slug = "demo-noor"
    t.save(update_fields=["slug"])
    a = Announcement.objects.create(
        tenant=t, sender=owner, title="اجتماع أولياء الأمور الشهري",
        body="دعوة لأولياء الأمور", audience="SCHOOL", recipient_count=2)
    for u in (parent, student):
        AnnouncementRecipient.objects.create(tenant=t, announcement=a, user=u)
    Notification.objects.create(user=student, tenant=t, type="ANNOUNCEMENT",
        title="إعلان جديد", message="اجتماع أولياء الأمور الشهري يوم الخميس",
        link="/messages")
    mig = importlib.import_module(
        "apps.messaging.migrations.0004_fix_demo_parent_meeting_audience")
    mig.fix(django_apps, None)
    a.refresh_from_db()
    assert a.audience == "PARENTS" and a.recipient_count == 1
    assert [x["title"] for x in _client(parent).get(ANN).json()] == [a.title]
    assert _client(student).get(ANN).json() == []
    assert not Notification.objects.filter(user=student, type="ANNOUNCEMENT").exists()


def test_notification_audience_filtering_and_purge_migration():
    g, t, owner, teacher, student, parent = _world()
    a = Announcement.objects.create(
        tenant=t, sender=owner, title="اجتماع أولياء الأمور الشهري",
        body="دعوة", audience="PARENTS", recipient_count=2,
    )
    # Bad legacy rows: student addressed + notified (specific + generic).
    for u in (parent, student):
        AnnouncementRecipient.objects.create(tenant=t, announcement=a, user=u)
        Notification.objects.create(
            user=u, tenant=t, type="ANNOUNCEMENT", title=f"إعلان: {a.title}",
            message="دعوة", link=f"/messages?announcement={a.id}",
        )
        Notification.objects.create(
            user=u, tenant=t, type="ANNOUNCEMENT", title="إعلان جديد",
            message=f"{a.title} يوم الخميس", link="/messages",
        )
    # Read path hides both leaks from student; parent sees both + list.
    sc, pc = _client(student), _client(parent)
    srows = sc.get("/api/v1/notifications/").json()
    srows = srows["results"] if isinstance(srows, dict) else srows
    assert [r for r in srows if r["type"] == "ANNOUNCEMENT"] == []
    assert sc.get("/api/v1/notifications/unread_count/").json() == {"count": 0}
    assert sc.get("/api/v1/notifications/center/").json()["unread_total"] == 0
    prows = pc.get("/api/v1/notifications/").json()
    prows = prows["results"] if isinstance(prows, dict) else prows
    assert len([r for r in prows if r["type"] == "ANNOUNCEMENT"]) == 2
    assert [x["audience"] for x in pc.get(ANN).json()] == ["PARENTS"]
    assert sc.get(ANN).json() == []
    # Migration purges student rows, rewrites parent generic link specific.
    mig = importlib.import_module(
        "apps.messaging.migrations.0005_purge_mismatched_announcement_notifications")
    mig.purge(django_apps, None)
    assert not Notification.objects.filter(user=student, type="ANNOUNCEMENT").exists()
    assert not AnnouncementRecipient.objects.filter(
        announcement=a, user=student).exists()
    parent_links = set(Notification.objects.filter(
        user=parent, type="ANNOUNCEMENT").values_list("link", flat=True))
    assert parent_links == {f"/messages?announcement={a.id}"}
    a.refresh_from_db()
    assert a.recipient_count == 1
