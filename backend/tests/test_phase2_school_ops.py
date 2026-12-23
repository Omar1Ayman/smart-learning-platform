"""Phase 2: homework, fees invoices/discounts/installments, notification
center, admissions, AI assistant, platform business metrics.

Every feature is checked for: happy path, role logic (parent only own
child, student only own, teacher only assigned groups), and tenant
isolation (cross-tenant ids 404 / empty)."""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import ParentChild, User
from apps.notifications.models import Notification
from apps.people.models import TeacherAssignment
from apps.questions.models import Question

from .factories import (
    CourseFactory,
    EnrollmentFactory,
    GroupFactory,
    QuestionBankFactory,
    TeacherUserFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def _client(u):
    c = APIClient()
    c.force_authenticate(u)
    return c


def _world():
    g = GroupFactory()
    t = g.tenant
    owner = UserFactory(tenant=t, role="OWNER")
    teacher = TeacherUserFactory(tenant=t)
    course = CourseFactory(grade=g.grade, academic_year=g.academic_year)
    ta = TeacherAssignment.objects.create(tenant=t, teacher=teacher, course=course)
    ta.groups.add(g)
    kid1 = EnrollmentFactory(group=g).student
    kid2 = EnrollmentFactory(group=g).student
    parent = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=parent, student=kid1)
    return g, t, owner, teacher, kid1, kid2, parent


def _due(days=2):
    return (timezone.now() + timedelta(days=days)).isoformat()


# ------------------------------------------------------------------ homework
def test_homework_cycle_roles_and_isolation():
    g, t, owner, teacher, kid1, kid2, parent = _world()
    tc = _client(teacher)
    r = tc.post("/api/v1/homework/", {
        "title": "واجب الرياضيات", "description": "حل التمارين",
        "group_id": str(g.id), "due_at": _due(), "max_score": "10",
    }, format="json")
    assert r.status_code == 201, r.data
    hw_id = r.data["id"]
    # students + parent notified
    assert Notification.objects.filter(user=kid1, type="HOMEWORK_NEW").exists()
    assert Notification.objects.filter(user=parent, type="HOMEWORK_NEW").exists()

    # student submits; resubmit updates, no duplicate
    sc = _client(kid1)
    assert sc.post(f"/api/v1/homework/{hw_id}/submit/", {"text": "إجابتي"}, format="json").status_code == 201
    assert sc.post(f"/api/v1/homework/{hw_id}/submit/", {"text": "إجابة معدلة"}, format="json").status_code == 201
    rows = sc.get("/api/v1/homework/").data
    assert len(rows) == 1 and rows[0]["my_submission"]["text"] == "إجابة معدلة"

    # other student sees homework but not kid1's submission
    rows2 = _client(kid2).get("/api/v1/homework/").data
    assert rows2[0]["my_submission"] is None

    # parent sees only own child's submission
    prow = _client(parent).get("/api/v1/homework/").data[0]
    assert [s["student_id"] for s in prow["children_submissions"]] == [str(kid1.id)]
    # parent cannot submit or create
    assert _client(parent).post(f"/api/v1/homework/{hw_id}/submit/", {"text": "x"}, format="json").status_code == 403
    assert _client(parent).post("/api/v1/homework/", {
        "title": "x", "group_id": str(g.id), "due_at": _due()}, format="json").status_code == 403

    # teacher grades; over-max rejected; graded submission locked
    detail = tc.get(f"/api/v1/homework/{hw_id}/").data
    sub = next(s["submission"] for s in detail["students"] if s["submission"])
    assert tc.post(f"/api/v1/homework/{hw_id}/submissions/{sub['id']}/grade/",
                   {"score": "11"}, format="json").status_code == 400
    r = tc.post(f"/api/v1/homework/{hw_id}/submissions/{sub['id']}/grade/",
                {"score": "9", "feedback": "أحسنت"}, format="json")
    assert r.status_code == 200 and r.data["status"] == "GRADED"
    assert sc.post(f"/api/v1/homework/{hw_id}/submit/", {"text": "جديد"}, format="json").status_code == 400
    assert Notification.objects.filter(user=parent, type="HOMEWORK_GRADED").exists()

    # unassigned teacher: cannot create for this group, cannot see homework
    other_teacher = TeacherUserFactory(tenant=t)
    oc = _client(other_teacher)
    assert oc.get("/api/v1/homework/").data == []
    assert oc.post("/api/v1/homework/", {
        "title": "x", "group_id": str(g.id), "due_at": _due()}, format="json").status_code == 403

    # cross-tenant: owner of another school gets 404 / empty
    g2, t2, owner2, *_ = _world()
    assert _client(owner2).get(f"/api/v1/homework/{hw_id}/").status_code == 404
    assert _client(owner2).get("/api/v1/homework/").data == []
    # numeric id 404s at routing
    assert _client(owner).get("/api/v1/homework/1/").status_code == 404


def test_homework_late_rules():
    # A published homework cannot be created already past due; the late
    # flow is a deadline that passes after creation.
    from apps.school_ops.models import Homework

    g, t, owner, teacher, kid1, kid2, parent = _world()
    tc = _client(teacher)
    assert tc.post("/api/v1/homework/", {
        "title": "متأخر", "group_id": str(g.id), "due_at": _due(-1),
        "allow_late": False,
    }, format="json").status_code == 400
    r = tc.post("/api/v1/homework/", {
        "title": "متأخر", "group_id": str(g.id), "due_at": _due(1),
        "allow_late": False,
    }, format="json")
    hw_id = r.data["id"]
    Homework.objects.filter(pk=hw_id).update(due_at=timezone.now() - timedelta(days=1))
    assert _client(kid1).post(f"/api/v1/homework/{hw_id}/submit/",
                              {"text": "x"}, format="json").status_code == 400
    r = tc.post("/api/v1/homework/", {
        "title": "متأخر مسموح", "group_id": str(g.id), "due_at": _due(1),
        "allow_late": True,
    }, format="json")
    Homework.objects.filter(pk=r.data["id"]).update(
        due_at=timezone.now() - timedelta(days=1)
    )
    sub = _client(kid1).post(f"/api/v1/homework/{r.data['id']}/submit/",
                             {"text": "x"}, format="json")
    assert sub.status_code == 201 and sub.data["status"] == "LATE"


# ---------------------------------------------------------------------- fees
def test_fees_discount_invoice_installments_receipt():
    g, t, owner, teacher, kid1, kid2, parent = _world()
    oc = _client(owner)
    future = (timezone.localdate() + timedelta(days=30)).isoformat()
    # discount without reason rejected; discount > amount rejected
    assert oc.post("/api/v1/fees/charges/", {
        "title": "رسوم", "amount": "1000", "discount_amount": "100",
        "due_date": future, "student_id": str(kid1.id)}, format="json").status_code == 400
    assert oc.post("/api/v1/fees/charges/", {
        "title": "رسوم", "amount": "1000", "discount_amount": "1500",
        "discount_reason": "منحة", "due_date": future,
        "student_id": str(kid1.id)}, format="json").status_code == 400
    assert oc.post("/api/v1/fees/charges/", {
        "title": "رسوم الفصل", "amount": "1000", "discount_amount": "200",
        "discount_reason": "خصم أخوة", "due_date": future,
        "student_id": str(kid1.id)}, format="json").status_code == 201
    row = oc.get("/api/v1/fees/charges/").data[0]
    assert row["net_amount"] == "800.00" and row["remaining"] == "800.00"
    assert row["invoice_number"].startswith("INV-")
    assert Notification.objects.filter(user=parent, type="FEE_DUE").exists()

    # installments split net exactly
    r = oc.post(f"/api/v1/fees/charges/{row['id']}/installments/", {
        "count": 3, "first_due": future, "interval_days": 30}, format="json")
    assert r.status_code == 201, r.data
    amounts = [Decimal(i["amount"]) for i in r.data["installments"]]
    assert sum(amounts) == Decimal("800.00") and len(amounts) == 3

    # payment returns receipt; overpay vs NET rejected
    assert oc.post(f"/api/v1/fees/charges/{row['id']}/payments/",
                   {"amount": "801"}, format="json").status_code == 400
    pay = oc.post(f"/api/v1/fees/charges/{row['id']}/payments/",
                  {"amount": "266.67"}, format="json")
    assert pay.status_code == 201 and pay.data["receipt_number"].startswith("REC-")
    # schedule locked after payment
    assert oc.post(f"/api/v1/fees/charges/{row['id']}/installments/", {
        "count": 2, "first_due": future}, format="json").status_code == 400

    # invoice: parent of kid1 ok, unrelated student 404 (existence hidden), cross-tenant 404
    inv = _client(parent).get(f"/api/v1/fees/charges/{row['id']}/invoice/")
    assert inv.status_code == 200
    assert inv.data["installments"][0]["status"] == "PAID"
    assert inv.data["payments"][0]["receipt_number"] == pay.data["receipt_number"]
    assert _client(kid2).get(f"/api/v1/fees/charges/{row['id']}/invoice/").status_code == 404
    _, _, owner2, *_ = _world()
    assert _client(owner2).get(f"/api/v1/fees/charges/{row['id']}/invoice/").status_code == 404

    s = oc.get("/api/v1/fees/summary/").data
    assert Decimal(s["gross"]) == 1000 and Decimal(s["discounts"]) == 200
    assert Decimal(s["billed"]) == 800


# --------------------------------------------------------------- notifications
def test_notification_center_and_preferences():
    g, t, owner, teacher, kid1, kid2, parent = _world()
    pc = _client(parent)
    center = pc.get("/api/v1/notifications/center/")
    assert center.status_code == 200 and center.data["channels_live"] == ["in_app"]
    pref = pc.patch("/api/v1/notifications/preferences/",
                    {"muted_types": ["FEE_DUE", "BOGUS"]}, format="json")
    assert pref.status_code == 200 and pref.data["muted_types"] == ["FEE_DUE"]
    # muted fee notification is not created for this parent
    _client(owner).post("/api/v1/fees/charges/", {
        "title": "رسوم", "amount": "500",
        "due_date": (timezone.localdate() + timedelta(days=10)).isoformat(),
        "student_id": str(kid1.id)}, format="json")
    assert not Notification.objects.filter(user=parent, type="FEE_DUE").exists()
    assert Notification.objects.filter(user=kid1, type="FEE_DUE").exists()


# ----------------------------------------------------------------- admissions
def test_admissions_public_admin_convert_isolation():
    g, t, owner, teacher, kid1, kid2, parent = _world()
    anon = APIClient()
    r = anon.post(f"/api/v1/admissions/apply/{t.slug}/", {
        "student_name": "طالب جديد", "guardian_name": "ولي الأمر",
        "guardian_phone": "01001234567", "desired_group_id": str(g.id),
    }, format="json")
    assert r.status_code == 201, r.data
    code = r.data["tracking_code"]
    assert Notification.objects.filter(user=owner, type="ADMISSION_UPDATE").exists()
    # status needs code + phone
    assert anon.get(f"/api/v1/admissions/status/?code={code}&phone=wrong").status_code == 404
    st = anon.get(f"/api/v1/admissions/status/?code={code}&phone=01001234567")
    assert st.status_code == 200 and st.data["status"] == "NEW"
    # unknown school slug 404; cross-tenant group rejected
    assert anon.post("/api/v1/admissions/apply/no-such-school/", {
        "student_name": "x", "guardian_name": "y", "guardian_phone": "01001234567",
    }, format="json").status_code == 404
    g2, t2, owner2, *_ = _world()
    assert anon.post(f"/api/v1/admissions/apply/{t.slug}/", {
        "student_name": "x", "guardian_name": "y", "guardian_phone": "01001234567",
        "desired_group_id": str(g2.id)}, format="json").status_code == 400

    oc = _client(owner)
    apps = oc.get("/api/v1/admissions/").data
    assert len(apps) == 1
    app_id = apps[0]["id"]
    # teacher/parent cannot manage admissions; other tenant owner sees none
    assert _client(teacher).get("/api/v1/admissions/").status_code == 403
    assert _client(owner2).get("/api/v1/admissions/").data == []
    assert _client(owner2).patch(f"/api/v1/admissions/{app_id}/",
                                 {"status": "ACCEPTED"}, format="json").status_code == 404
    # convert before accept rejected; after accept creates enrolled student
    assert oc.post(f"/api/v1/admissions/{app_id}/convert/", {}, format="json").status_code == 400
    assert oc.patch(f"/api/v1/admissions/{app_id}/",
                    {"status": "ACCEPTED"}, format="json").status_code == 200
    conv = oc.post(f"/api/v1/admissions/{app_id}/convert/", {}, format="json")
    assert conv.status_code == 201, conv.data
    assert conv.data["enrolled"] is True and conv.data["student_code"]
    student = User.objects.get(pk=conv.data["converted_student_id"])
    assert student.role == "STUDENT" and student.tenant_id == t.id
    assert not student.has_usable_password()
    assert oc.post(f"/api/v1/admissions/{app_id}/convert/", {}, format="json").status_code == 400


# ------------------------------------------------------------------------- AI
LESSON_TEXT = (
    "عملية البناء الضوئي هي العملية التي تصنع بها النباتات غذاءها باستخدام ضوء الشمس. "
    "تحتاج النباتات إلى الماء وثاني أكسيد الكربون لإنتاج الجلوكوز والأكسجين. "
    "تحدث عملية البناء الضوئي داخل البلاستيدات الخضراء الموجودة في أوراق النبات. "
    "الكلوروفيل هو الصبغة الخضراء التي تمتص ضوء الشمس اللازم لبدء العملية. "
    "بدون البناء الضوئي لن تستطيع معظم الكائنات الحية الحصول على الغذاء والأكسجين."
)


def test_ai_assistant_review_queue_and_limit():
    g, t, owner, teacher, kid1, kid2, parent = _world()
    tc = _client(teacher)
    home = tc.get("/api/v1/ai-assistant/")
    assert home.data["mode"] == "LOCAL_TRIAL" and home.data["monthly_limit"] >= 1
    r = tc.post("/api/v1/ai-assistant/", {
        "source_title": "البناء الضوئي", "source_text": LESSON_TEXT, "count": 3,
    }, format="json")
    assert r.status_code == 201, r.data
    job_id = r.data["id"]
    assert r.data["status"] == "PENDING_REVIEW" and len(r.data["draft_questions"]) >= 2
    # nothing reached the question bank / students yet
    assert Question.objects.filter(tenant=t).count() == 0
    assert _client(kid1).get("/api/v1/ai-assistant/").status_code == 403
    assert _client(parent).post("/api/v1/ai-assistant/", {
        "source_text": LESSON_TEXT}, format="json").status_code == 403

    # another teacher cannot review my job; cross-tenant bank rejected
    other = TeacherUserFactory(tenant=t)
    bank = QuestionBankFactory(tenant=t)
    assert _client(other).post(f"/api/v1/ai-assistant/{job_id}/review/",
                               {"action": "approve", "bank_id": str(bank.id)},
                               format="json").status_code == 404
    bank2 = QuestionBankFactory()  # other tenant
    assert tc.post(f"/api/v1/ai-assistant/{job_id}/review/",
                   {"action": "approve", "bank_id": str(bank2.id)},
                   format="json").status_code == 404

    # edit drafts, then approve -> bank questions are PENDING, not published
    drafts = r.data["draft_questions"]
    drafts[0]["text"] = "سؤال معدّل من المعلم؟"
    assert tc.patch(f"/api/v1/ai-assistant/{job_id}/review/",
                    {"draft_questions": drafts}, format="json").status_code == 200
    ok = tc.post(f"/api/v1/ai-assistant/{job_id}/review/",
                 {"action": "approve", "bank_id": str(bank.id)}, format="json")
    assert ok.status_code == 200 and ok.data["status"] == "APPROVED"
    qs = Question.objects.filter(tenant=t, bank=bank)
    assert qs.count() == len(drafts)
    assert set(qs.values_list("review_status", flat=True)) == {"PENDING"}
    # double review rejected
    assert tc.post(f"/api/v1/ai-assistant/{job_id}/review/",
                   {"action": "reject"}, format="json").status_code == 400


def test_ai_monthly_limit_enforced():
    g, t, owner, teacher, kid1, kid2, parent = _world()
    t.settings = {**(t.settings or {}), "ai_policy": {"monthly_limit": 1}}
    t.save(update_fields=["settings"])
    tc = _client(teacher)
    body = {"source_text": LESSON_TEXT, "count": 2}
    assert tc.post("/api/v1/ai-assistant/", body, format="json").status_code == 201
    assert tc.post("/api/v1/ai-assistant/", body, format="json").status_code == 429


# ------------------------------------------------------------- platform metrics
def test_platform_business_metrics():
    g, t, owner, teacher, kid1, kid2, parent = _world()
    admin = UserFactory(tenant=None, role=None, is_platform_admin=True)
    r = _client(admin).get("/api/v1/platform/metrics/")
    assert r.status_code == 200, r.data
    biz = r.data["business"]
    assert biz["active_subscriptions"] >= 1
    assert biz["mrr_by_currency"]  # starter plan price counted
    assert "trial_conversion_rate" in biz and "churn_rate" in biz
    # school owner cannot see platform metrics
    assert _client(owner).get("/api/v1/platform/metrics/").status_code == 403
