"""Demo-school seed + full role journeys lived through the API.

The seeded «مدارس النور الأهلية» tenant is the world; each role logs
in with its real identifier (owner email / admin+teacher+parent
phone / student code) and performs the CRUD flows of its day.
Also covers seed idempotency/refresh safety and TEST-tenant cleanup.

No demo password is hard-coded here: the seed generates a unique random
password per account and prints it once; ``seed()`` parses those
``SEED_CREDENTIAL`` lines (exactly like an operator would capture them).
Test settings run DEBUG=False, so seeding uses the documented double
opt-in (flag + environment confirmation).
"""

import os
import re
import secrets
from io import StringIO
from unittest import mock

import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.assessments.models import Assessment
from apps.common.seed_guard import DEMO_SEED_ENV_VALUE, DEMO_SEED_ENV_VAR
from apps.exam_engine.models import ExamAttempt
from apps.questions.models import Question
from apps.tenants.models import DemoRequest, Tenant

pytestmark = pytest.mark.django_db

# identifier -> journey role name
_IDENTIFIERS = {
    "owner@demo-noor.school": "owner",
    "01005550101": "admin",
    "01005550111": "teacher",  # math
    "01005550112": "physics",
    "NOOR-1001": "student",
    "NOOR-1008": "student2",  # 1ث-ب, physics not started
    "01005550201": "parent",
}
CREDS = {}  # role -> (identifier, password), filled from seed output

_CREDENTIAL_RE = re.compile(
    r"^SEED_CREDENTIAL role=\S+ identifier=(\S+) password=(\S+)$", re.M
)


def seed(**kwargs):
    out = StringIO()
    with mock.patch.dict(os.environ, {DEMO_SEED_ENV_VAR: DEMO_SEED_ENV_VALUE}):
        call_command(
            "seed_demo_school",
            allow_demo_seed=True,
            confirm=True,  # required for --refresh with DEBUG=False
            stdout=out,
            **kwargs,
        )
    output = out.getvalue()
    for identifier, password in _CREDENTIAL_RE.findall(output):
        role = _IDENTIFIERS.get(identifier)
        if role:
            CREDS[role] = (identifier, password)
    return output


def login(role):
    ident, pw = CREDS[role]
    client = APIClient()
    resp = client.post(
        "/api/v1/auth/login/", {"identifier": ident, "password": pw}, format="json"
    )
    assert resp.status_code == 200, (role, resp.data)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")
    return client


def rows_of(resp):
    data = resp.data
    return data["results"] if isinstance(data, dict) and "results" in data else data


@pytest.fixture
def demo():
    seed()
    return Tenant.objects.get(slug="demo-noor")


def test_seed_contents_and_idempotency(demo):
    assert demo.name == "مدارس النور الأهلية"
    assert demo.status == Tenant.Status.ACTIVE
    sub = demo.subscription
    assert sub.plan.key == "pro" and sub.status == "ACTIVE"
    assert (sub.current_period_end - sub.current_period_start).days >= 365 * 4
    users = User.objects.filter(tenant=demo)
    assert users.filter(role="TEACHER").count() == 8
    assert users.filter(role="STUDENT").count() == 48
    assert users.filter(role="PARENT").count() == 24
    # Identity model: students code-only, teachers/parents phone-only.
    assert not users.filter(role="STUDENT", email__isnull=False).exists()
    assert not users.filter(role="TEACHER", phone="").exists()
    approved = Question.objects.filter(tenant=demo, review_status="APPROVED")
    assert approved.count() == 32
    assert set(approved.values_list("question_type", flat=True)) == {
        "MCQ", "TRUE_FALSE", "SHORT_ANSWER", "ESSAY"
    }
    statuses = set(Assessment.objects.filter(tenant=demo).values_list("status", flat=True))
    assert {"PUBLISHED", "CLOSED", "DRAFT"} <= statuses
    attempts = set(ExamAttempt.objects.filter(tenant=demo).values_list("status", flat=True))
    assert {"GRADED", "SUBMITTED", "IN_PROGRESS"} <= attempts
    # Re-run: no duplicates, no credentials re-printed, and the
    # originally issued passwords still work.
    rerun_output = seed()
    assert "SEED_CREDENTIAL" not in rerun_output
    assert User.objects.filter(tenant=demo).count() == 82
    login("owner")
    assert Tenant.objects.filter(slug="demo-noor").count() == 1


def test_seed_refresh_only_touches_demo_tenant(demo):
    other = Tenant.objects.create(name="مدرسة حقيقية", slug="real-school", status="ACTIVE")
    owner = User.objects.create_user(
        email="real@example.test", password=secrets.token_urlsafe(24), tenant=other, role="OWNER"
    )
    seed(refresh=True)
    assert Tenant.objects.filter(pk=other.pk).exists()
    assert User.objects.filter(pk=owner.pk).exists()
    assert User.objects.filter(tenant__slug="demo-noor").count() == 82


def test_owner_journey(demo):
    c = login("owner")
    assert c.get("/api/v1/dashboard/admin/").status_code == 200
    assert c.get("/api/v1/dashboard/reports/").status_code == 200
    assert c.get("/api/v1/billing/me/").data["plan"]["key"] == "pro"
    # Academics CRUD
    r = c.post("/api/v1/subjects/", {"name": "الحاسب الآلي", "code": "CS"}, format="json")
    assert r.status_code == 201, r.data
    sid = r.data["id"]
    assert c.patch(f"/api/v1/subjects/{sid}/", {"code": "COMP"}, format="json").status_code == 200
    stage = c.get("/api/v1/stages/").data
    stage_id = (stage["results"] if isinstance(stage, dict) else stage)[0]["id"]
    r = c.post("/api/v1/grades/", {"stage": stage_id, "name": "صف تجريبي", "order": 9},
               format="json")
    assert r.status_code == 201, r.data
    grade_id = r.data["id"]
    years = c.get("/api/v1/academic-years/").data
    year_id = (years["results"] if isinstance(years, dict) else years)[0]["id"]
    r = c.post("/api/v1/groups/",
               {"grade": grade_id, "academic_year": year_id, "name": "تجريبي-أ", "capacity": 25},
               format="json")
    assert r.status_code == 201, r.data
    group_id = r.data["id"]
    r = c.post("/api/v1/courses/",
               {"subject": sid, "grade": grade_id, "academic_year": year_id,
                "name": "حاسب — صف تجريبي"}, format="json")
    assert r.status_code == 201, r.data
    course_id = r.data["id"]
    r = c.post("/api/v1/chapters/", {"course": course_id, "name": "مقدمة", "order": 1},
               format="json")
    assert r.status_code == 201, r.data
    r = c.post("/api/v1/lessons/", {"chapter": r.data["id"], "name": "ما الحاسب؟", "order": 1},
               format="json")
    assert r.status_code == 201, r.data
    # People CRUD: teacher by phone, student gets a code
    r = c.post("/api/v1/users/",
               {"role": "TEACHER", "first_name": "جديد", "last_name": "معلم",
                "phone": "01005550999"}, format="json")
    assert r.status_code == 201, r.data
    teacher_id = r.data["id"]
    r = c.post("/api/v1/users/",
               {"role": "STUDENT", "first_name": "طالب", "last_name": "جديد"}, format="json")
    assert r.status_code == 201, r.data
    student_id, code = r.data["id"], r.data["student_code"]
    assert code
    r = c.post("/api/v1/enrollments/",
               {"student": student_id, "group": group_id, "academic_year": year_id},
               format="json")
    assert r.status_code == 201, r.data
    r = c.post("/api/v1/teacher-assignments/",
               {"teacher": teacher_id, "course": course_id, "groups": [group_id]},
               format="json")
    assert r.status_code == 201, r.data
    # Timetable CRUD
    r = c.post("/api/v1/timetable/",
               {"group": group_id, "course": course_id, "teacher": teacher_id,
                "weekday": 6, "start_time": "08:00", "end_time": "08:45", "room": "معمل 1"},
               format="json")
    assert r.status_code == 201, r.data
    slot_id = r.data["id"]
    assert c.patch(f"/api/v1/timetable/{slot_id}/", {"room": "معمل 2"},
                   format="json").status_code == 200
    assert c.delete(f"/api/v1/timetable/{slot_id}/").status_code in (200, 204)
    # Approve a pending question
    pending = Question.objects.filter(tenant=demo, review_status="PENDING").first()
    r = c.post(f"/api/v1/questions/{pending.id}/approve/", {}, format="json")
    assert r.status_code == 200, r.data
    pending.refresh_from_db()
    assert pending.review_status == "APPROVED"
    # Fees + announcement
    r = c.post("/api/v1/fees/charges/",
               {"title": "رسوم اختبار", "amount": "100", "due_date": "2027-01-01",
                "student_id": student_id}, format="json")
    assert r.status_code == 201, r.data
    r = c.post("/api/v1/messaging/announcements/",
               {"title": "تنبيه", "body": "نص التنبيه", "audience": "TEACHERS"}, format="json")
    assert r.status_code == 201, r.data
    # Cleanup of journey artifacts
    assert c.delete(f"/api/v1/courses/{course_id}/").status_code in (200, 204)
    assert c.delete(f"/api/v1/groups/{group_id}/").status_code in (200, 204)
    assert c.delete(f"/api/v1/subjects/{sid}/").status_code in (200, 204)


def test_admin_journey(demo):
    c = login("admin")
    assert c.get("/api/v1/dashboard/admin/").status_code == 200
    assert c.get("/api/v1/fees/summary/").status_code == 200
    assert c.get("/api/v1/billing/me/").status_code == 403  # owner-only
    # Cannot mint an owner
    r = c.post("/api/v1/users/",
               {"role": "OWNER", "first_name": "x", "email": "x2@example.test"}, format="json")
    assert r.status_code in (400, 403), r.data
    # Student + parent link lifecycle
    r = c.post("/api/v1/users/",
               {"role": "STUDENT", "first_name": "طالبة", "last_name": "إدارة"}, format="json")
    assert r.status_code == 201, r.data
    student_id = r.data["id"]
    r = c.post("/api/v1/users/",
               {"role": "PARENT", "first_name": "ولي", "last_name": "أمر",
                "phone": "01005550888"}, format="json")
    assert r.status_code == 201, r.data
    parent_id = r.data["id"]
    r = c.post("/api/v1/admin/parent-links/",
               {"parent": parent_id, "student": student_id, "relationship": "MOTHER"},
               format="json")
    assert r.status_code in (200, 201), r.data
    link_id = r.data.get("id")
    if link_id:
        assert c.delete(f"/api/v1/admin/parent-links/{link_id}/").status_code in (200, 204)
    # Review the pending absence excuse
    excuses = c.get("/api/v1/attendance/excuses/")
    assert excuses.status_code == 200, excuses.data
    rows = excuses.data["results"] if isinstance(excuses.data, dict) else excuses.data
    pending = next(e for e in rows if e["status"] == "PENDING")
    r = c.post(f"/api/v1/attendance/excuses/{pending['id']}/review/",
               {"status": "APPROVED", "review_note": "تم"}, format="json")
    assert r.status_code == 200, r.data
    # Fees: charge + payment
    r = c.post("/api/v1/fees/charges/",
               {"title": "نشاط", "amount": "300", "due_date": "2027-02-01",
                "student_id": student_id}, format="json")
    assert r.status_code == 201, r.data
    charges = rows_of(c.get("/api/v1/fees/charges/"))
    charge = next(x for x in charges if x["student_id"] == student_id)
    r = c.post(f"/api/v1/fees/charges/{charge['id']}/payments/",
               {"amount": "300", "method": "CASH"}, format="json")
    assert r.status_code == 201, r.data


def test_teacher_journey(demo):
    c = login("teacher")
    assert c.get("/api/v1/dashboard/teacher/").status_code == 200
    assert c.get("/api/v1/teacher/gradebook/").status_code == 200
    slots = rows_of(c.get("/api/v1/timetable/"))
    assert slots and all(s["teacher_name"] for s in slots)
    # Question: create in own bank, edit, cannot self-approve
    banks = rows_of(c.get("/api/v1/question-banks/"))
    bank_id = next(b["id"] for b in banks if "الرياضيات" in b["name"])
    r = c.post("/api/v1/questions/",
               {"bank": bank_id, "text": "ما ناتج 9 × 9؟", "question_type": "SHORT_ANSWER",
                "difficulty": "EASY", "topic": "الضرب", "points": "2.00",
                "accepted_answers": ["81"]}, format="json")
    assert r.status_code == 201, r.data
    qid = r.data["id"]
    assert c.patch(f"/api/v1/questions/{qid}/", {"topic": "جدول الضرب"},
                   format="json").status_code == 200
    assert c.post(f"/api/v1/questions/{qid}/approve/", {}, format="json").status_code == 403
    # Content create
    courses = c.get("/api/v1/courses/?page_size=100").data
    course_rows = courses["results"] if isinstance(courses, dict) else courses
    math_course = next(x for x in course_rows if "رياضيات" in x["name"]
                       and "الأول الثانوي" in x["name"])
    r = c.post("/api/v1/content/",
               {"title": "تدريبات ضرب", "content_type": "TEXT",
                "text_body": "تدريبات على جدول الضرب.", "course": math_course["id"]},
               format="json")
    assert r.status_code == 201, r.data
    # Assessment builder: draft + approved question + group target.
    # Self-publish is off by tenant policy -> PENDING_REVIEW, owner approves.
    r = c.post("/api/v1/assessments/",
               {"title": "اختبار قصير — الدوال", "assessment_type": "QUIZ",
                "duration_minutes": 15}, format="json")
    assert r.status_code == 201, r.data
    exam_id = r.data["id"]
    approved_q = Question.objects.filter(
        tenant=demo, bank_id=bank_id, review_status="APPROVED"
    ).first()
    r = c.post("/api/v1/assessment-questions/",
               {"assessment": exam_id, "question": str(approved_q.id), "order": 1},
               format="json")
    assert r.status_code == 201, r.data
    groups = rows_of(c.get("/api/v1/groups/?page_size=100"))
    hero_group = next(g for g in groups if g["name"] == "1ث-أ")
    r = c.post("/api/v1/assessment-targets/",
               {"assessment": exam_id, "target_type": "GROUP",
                "group": hero_group["id"]}, format="json")
    assert r.status_code == 201, r.data
    r = c.post(f"/api/v1/assessments/{exam_id}/publish/", {}, format="json")
    assert r.status_code == 200 and r.data["status"] == "PENDING_REVIEW", r.data
    owner = login("owner")
    r = owner.post(f"/api/v1/assessments/{exam_id}/approve/", {}, format="json")
    assert r.status_code == 200 and r.data["status"] == "PUBLISHED", r.data
    # Attendance: today's sessions, mark a student in the open session
    today = c.get("/api/v1/attendance/sessions/today/")
    assert today.status_code == 200, today.data
    sessions = rows_of(c.get("/api/v1/attendance/sessions/?page_size=100"))
    open_session = next(s for s in sessions if s["status"] == "OPEN")
    records = rows_of(c.get(f"/api/v1/attendance/sessions/{open_session['id']}/records/"))
    assert len(records) == 6
    absent = next(x for x in records if x["status"] == "ABSENT")
    r = c.post(f"/api/v1/attendance/sessions/{open_session['id']}/mark-manual/",
               {"student": absent["student"], "status": "LATE"}, format="json")
    assert r.status_code == 200, r.data
    assert r.data["status"] == "LATE"
    # Announcement to own group + reply in parent thread
    threads = rows_of(c.get("/api/v1/messaging/threads/"))
    assert threads
    r = c.post(f"/api/v1/messaging/threads/{threads[0]['id']}/",
               {"body": "شكرًا لتواصلكم، سأتابع معه هذا الأسبوع."}, format="json")
    assert r.status_code == 201, r.data
    # Cannot touch fees / billing / users admin
    assert c.get("/api/v1/fees/summary/").status_code == 403
    assert c.post("/api/v1/users/", {"role": "STUDENT", "first_name": "x"},
                  format="json").status_code == 403


def test_teacher_grades_pending_essay(demo):
    c = login("physics")
    attempt = ExamAttempt.objects.filter(
        tenant=demo, status="SUBMITTED", assessment__title__contains="الفيزياء"
    ).first()
    assert attempt is not None
    r = c.get(f"/api/v1/attempts/{attempt.id}/grading/")
    assert r.status_code == 200, r.data
    essay = attempt.answers.get(question__question_type="ESSAY")
    r = c.post(f"/api/v1/attempts/{attempt.id}/grade_essay/",
               {"question": str(essay.question_id), "awarded_points": "1.50",
                "is_correct": True}, format="json")
    assert r.status_code == 200, r.data
    r = c.post(f"/api/v1/attempts/{attempt.id}/finalize/", {}, format="json")
    assert r.status_code == 200, r.data
    attempt.refresh_from_db()
    assert attempt.status == "GRADED"
    assert attempt.score is not None and attempt.graded_at is not None


def test_student_journey(demo):
    c = login("student")
    assert c.get("/api/v1/dashboard/student/").status_code == 200
    assert len(rows_of(c.get("/api/v1/timetable/"))) == 30  # full Sun-Thu week
    assert c.get("/api/v1/attendance/my/").status_code == 200
    fees = c.get("/api/v1/fees/my/")
    assert fees.status_code == 200 and fees.data
    announcements = rows_of(c.get("/api/v1/messaging/announcements/"))
    assert announcements
    r = c.post(f"/api/v1/messaging/announcements/{announcements[0]['id']}/read/", {},
               format="json")
    assert r.status_code == 200, r.data
    assert c.get("/api/v1/content/").status_code == 200
    assert c.get("/api/v1/dashboard/admin/").status_code == 403

    # A classmate who hasn't started the open physics quiz takes it.
    c2 = login("student2")
    exams = rows_of(c2.get("/api/v1/assessments/"))
    physics = next(e for e in exams if "الفيزياء" in e["title"])
    r = c2.post(f"/api/v1/assessments/{physics['id']}/start/", {}, format="json")
    assert r.status_code == 201, r.data
    attempt_id = r.data["id"]
    for q in r.data["questions"]:
        payload = {"question": q["id"], "chosen_option": None, "text_answer": ""}
        if q.get("options"):
            payload["chosen_option"] = q["options"][0]["id"]
        else:
            payload["text_answer"] = "5"
        rr = c2.post(f"/api/v1/attempts/{attempt_id}/answer/", payload, format="json")
        assert rr.status_code in (200, 201), rr.data
    r = c2.post(f"/api/v1/attempts/{attempt_id}/submit/", {}, format="json")
    assert r.status_code == 200, r.data
    attempt = ExamAttempt.objects.get(pk=attempt_id)
    assert attempt.status in ("SUBMITTED", "GRADED")  # essay -> SUBMITTED
    assert attempt.score is not None


def test_parent_journey(demo):
    c = login("parent")
    children = c.get("/api/v1/parent/children/")
    assert children.status_code == 200, children.data
    rows = children.data["results"] if isinstance(children.data, dict) else children.data
    assert len(rows) == 2
    child_id = rows[0].get("student_id") or rows[0].get("id")
    assert c.get(f"/api/v1/parent/children/{child_id}/").status_code == 200
    assert c.get("/api/v1/parent/weekly-digest/").status_code == 200
    assert c.get("/api/v1/fees/my/").status_code == 200
    assert len(rows_of(c.get("/api/v1/timetable/"))) == 30
    announcements = rows_of(c.get("/api/v1/messaging/announcements/"))
    assert announcements
    assert c.post(f"/api/v1/messaging/announcements/{announcements[0]['id']}/read/", {},
                  format="json").status_code == 200
    threads = rows_of(c.get("/api/v1/messaging/threads/"))
    assert threads
    r = c.post(f"/api/v1/messaging/threads/{threads[0]['id']}/",
               {"body": "شكرًا أستاذنا، بارك الله فيك."}, format="json")
    assert r.status_code == 201, r.data
    # Submit an absence excuse for own child
    from django.utils import timezone

    today = timezone.localdate().isoformat()
    r = c.post("/api/v1/attendance/excuses/",
               {"student_id": child_id, "date_from": today, "date_to": today,
                "reason": "موعد طبي"}, format="json")
    assert r.status_code in (200, 201), r.data
    # Boundaries
    # Roster is role-scoped: a parent only ever sees their own row.
    roster = rows_of(c.get("/api/v1/users/"))
    assert len(roster) == 1 and roster[0]["role"] == "PARENT"
    assert c.post("/api/v1/fees/charges/",
                  {"title": "x", "amount": "1", "due_date": today,
                   "student_id": child_id}, format="json").status_code == 403


def test_cleanup_test_tenants_safety(demo):
    test_tenant = Tenant.objects.create(name="TEST-EXAM-A", slug="test-exam-a", status="ACTIVE")
    User.objects.create_user(email="t@example.test", password=secrets.token_urlsafe(24),
                             tenant=test_tenant, role="OWNER")
    real = Tenant.objects.create(name="مدرسة النور الحقيقية", slug="real-noor", status="ACTIVE")
    sneaky = Tenant.objects.create(name="TEST-OMAR", slug="test-omar", status="ACTIVE")
    User.objects.create_user(email="oa10003000@gmail.com", password=secrets.token_urlsafe(24),
                             tenant=sneaky, role="OWNER")
    DemoRequest.objects.create(school_name="TEST طلب تجريبي", contact_name="x",
                               email="x@example.test", phone="0100")
    # Dry run deletes nothing.
    out = StringIO()
    call_command("cleanup_test_tenants", include_demo_requests=True, stdout=out)
    assert "WOULD DELETE" in out.getvalue()
    assert Tenant.objects.filter(slug="test-exam-a").exists()
    # Confirm: only the TEST tenant + TEST demo request go.
    call_command("cleanup_test_tenants", confirm=True, include_demo_requests=True,
                 stdout=StringIO())
    assert not Tenant.objects.filter(slug="test-exam-a").exists()
    assert Tenant.objects.filter(slug="demo-noor").exists()
    assert Tenant.objects.filter(slug="real-noor").exists()
    assert Tenant.objects.filter(slug="test-omar").exists()  # Omar account protects it
    assert not DemoRequest.objects.filter(school_name__startswith="TEST").exists()


def test_rotate_passwords_repairs_demo_logins(demo):
    """Rotation restores a demo whose logins stopped working.

    Regression: all five hero logins were rejected in production while
    the tenant still existed. Rotating must reactivate demo users,
    clear stale demo 2FA, re-enable the public page, recreate a
    missing hero account, and issue working passwords — without
    rebuilding (deleting) the demo data.
    """
    heroes = {
        "OWNER": "owner@demo-noor.school",
        "ADMIN": "01005550101",
        "TEACHER": "01005550111",
        "STUDENT": "NOOR-1002",
        "PARENT": "01005550201",
    }
    # Break the demo the ways production can: deactivated users, a 2FA
    # enrollment nobody can complete, public page off, one hero deleted.
    User.objects.filter(tenant=demo).update(
        is_active=False,
        two_factor_enabled=True,
        two_factor_secret="stale-secret",
        two_factor_recovery_codes=["stale"],
    )
    settings_data = dict(demo.settings or {})
    public_site = dict(settings_data.get("public_site") or {})
    public_site["enabled"] = False
    settings_data["public_site"] = public_site
    demo.settings = settings_data
    demo.save(update_fields=["settings"])
    # Simulate a missing hero identifier (deleting the student is
    # restricted by exam attempts, exactly as in production).
    User.objects.filter(tenant=demo, student_code="NOOR-1002").update(
        student_code="NOOR-9999"
    )

    passwords = {
        f"SMART_DEMO_SEED_{role}_PASSWORD": f"Demo-{role}-Repair#2026!"
        for role in heroes
    }
    with mock.patch.dict(os.environ, passwords):
        seed(rotate_passwords=True)

    demo.refresh_from_db()
    assert demo.settings["public_site"]["enabled"] is True
    assert User.objects.filter(tenant=demo).count() == 83
    assert not User.objects.filter(tenant=demo, is_active=False).exists()
    assert not User.objects.filter(tenant=demo, two_factor_enabled=True).exists()

    client = APIClient()
    for role, identifier in heroes.items():
        resp = client.post(
            "/api/v1/auth/login/",
            {
                "identifier": identifier,
                "password": passwords[f"SMART_DEMO_SEED_{role}_PASSWORD"],
            },
            format="json",
        )
        assert resp.status_code == 200, (role, resp.data)
        assert not resp.data.get("requires_2fa"), role
    assert client.get("/api/v1/public/school/demo-noor/").status_code == 200
