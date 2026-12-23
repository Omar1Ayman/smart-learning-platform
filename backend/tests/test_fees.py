from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.accounts.models import ParentChild

from .factories import (
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherUserFactory,
    UserFactory,
)
from .test_at_risk import _client

pytestmark = pytest.mark.django_db
C = "/api/v1/fees/charges/"


def _world():
    g = GroupFactory()
    t = g.tenant
    kids = [EnrollmentFactory(group=g).student for _ in range(3)]
    return g, t, kids, UserFactory(tenant=t, role="OWNER")


def test_group_charge_payments_status_summary():
    g, t, kids, owner = _world()
    c = _client(owner)
    past = (timezone.localdate() - timedelta(days=5)).isoformat()
    future = (timezone.localdate() + timedelta(days=30)).isoformat()
    assert c.post(
        C,
        {"title": "رسوم", "amount": "1000.00", "due_date": past, "group_id": str(g.id)},
        format="json",
    ).json() == {"created": 3}
    assert (
        c.post(
            C,
            {"title": "نشاط", "amount": "200", "due_date": future, "student_id": str(kids[0].id)},
            format="json",
        ).status_code
        == 201
    )
    rows = c.get(C).json()
    assert len(rows) == 4 and {r["status"] for r in rows} == {"OVERDUE", "UNPAID"}
    first = next(r for r in rows if r["student_id"] == str(kids[0].id) and r["title"] == "رسوم")
    # partial then full payment
    assert (
        c.post(f"{C}{first['id']}/payments/", {"amount": "400"}, format="json").status_code == 201
    )
    r = c.post(f"{C}{first['id']}/payments/", {"amount": "700"}, format="json")
    assert r.status_code == 400  # overpay (remaining 600)
    assert (
        c.post(
            f"{C}{first['id']}/payments/", {"amount": "600", "method": "BANK"}, format="json"
        ).status_code
        == 201
    )
    assert next(x for x in c.get(C).json() if x["id"] == first["id"])["status"] == "PAID"
    # invalid inputs
    assert c.post(f"{C}{first['id']}/payments/", {"amount": "0"}, format="json").status_code == 400
    assert c.post(f"{C}{first['id']}/payments/", {"amount": "-5"}, format="json").status_code == 400
    s = c.get("/api/v1/fees/summary/").json()
    assert Decimal(s["billed"]) == Decimal("3200") and Decimal(s["collected"]) == Decimal("1000")
    assert (
        s["by_status"]["PAID"] == 1
        and s["by_status"]["OVERDUE"] == 2
        and s["by_status"]["UNPAID"] == 1
    )
    assert s["collection_rate"] == 31.2


def test_partial_is_not_overdue_before_due_and_validation():
    g, t, kids, owner = _world()
    c = _client(owner)
    future = (timezone.localdate() + timedelta(days=3)).isoformat()
    c.post(
        C,
        {"title": "x", "amount": "100", "due_date": future, "student_id": str(kids[0].id)},
        format="json",
    )
    cid = c.get(C).json()[0]["id"]
    c.post(f"{C}{cid}/payments/", {"amount": "10"}, format="json")
    assert c.get(C).json()[0]["status"] == "PARTIAL"
    # both / neither of student+group
    assert (
        c.post(C, {"title": "x", "amount": "1", "due_date": future}, format="json").status_code
        == 400
    )
    assert (
        c.post(
            C,
            {
                "title": "x",
                "amount": "1",
                "due_date": future,
                "student_id": str(kids[0].id),
                "group_id": str(g.id),
            },
            format="json",
        ).status_code
        == 400
    )
    # future-dated payment
    nxt = (timezone.localdate() + timedelta(days=1)).isoformat()
    assert (
        c.post(f"{C}{cid}/payments/", {"amount": "5", "paid_on": nxt}, format="json").status_code
        == 400
    )


def test_roles_parent_scope_and_tenant_isolation():
    g, t, kids, owner = _world()
    c = _client(owner)
    future = (timezone.localdate() + timedelta(days=3)).isoformat()
    c.post(
        C, {"title": "x", "amount": "100", "due_date": future, "group_id": str(g.id)}, format="json"
    )
    parent = UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=parent, student=kids[0])
    mine = _client(parent).get("/api/v1/fees/my/").json()
    assert [r["student_id"] for r in mine] == [str(kids[0].id)]
    for u in (parent, StudentUserFactory(tenant=t), TeacherUserFactory(tenant=t)):
        assert _client(u).get(C).status_code == 403
        assert _client(u).get("/api/v1/fees/summary/").status_code == 403
    cid = c.get(C).json()[0]["id"]
    g2, t2, kids2, owner2 = _world()
    assert (
        _client(owner2).post(f"{C}{cid}/payments/", {"amount": "5"}, format="json").status_code
        == 404
    )
    assert _client(owner2).get(C).json() == []
    # other tenant's student cannot be charged
    assert (
        _client(owner2)
        .post(
            C,
            {"title": "x", "amount": "1", "due_date": future, "student_id": str(kids[0].id)},
            format="json",
        )
        .status_code
        == 400
    )


@pytest.mark.django_db(transaction=True)
def test_concurrent_payments_cannot_overpay():
    from concurrent.futures import ThreadPoolExecutor

    from django.db import connection

    from apps.fees.models import FeeCharge

    g, t, kids, owner = _world()
    future = (timezone.localdate() + timedelta(days=3)).isoformat()
    _client(owner).post(
        C,
        {"title": "x", "amount": "1000", "due_date": future, "student_id": str(kids[0].id)},
        format="json",
    )
    charge = FeeCharge.objects.get(tenant=t)

    def pay(_):
        try:
            return (
                _client(owner)
                .post(f"{C}{charge.id}/payments/", {"amount": "400"}, format="json")
                .status_code
            )
        finally:
            connection.close()

    with ThreadPoolExecutor(6) as ex:
        codes = list(ex.map(pay, range(6)))
    assert codes.count(201) == 2, codes  # 400 + 400 fits, a third would exceed 1000
    assert charge.paid_total() == Decimal("800")


def test_reminder_drafts_only_overdue_sorted_and_nothing_sent(mailoutbox):
    g, t, kids, owner = _world()
    c = _client(owner)
    past = (timezone.localdate() - timedelta(days=9)).isoformat()
    future = (timezone.localdate() + timedelta(days=9)).isoformat()
    c.post(
        C,
        {"title": "رسوم", "amount": "1000", "due_date": past, "student_id": str(kids[0].id)},
        format="json",
    )
    c.post(
        C,
        {"title": "رسوم", "amount": "300", "due_date": past, "student_id": str(kids[1].id)},
        format="json",
    )
    c.post(
        C,
        {"title": "لاحقًا", "amount": "500", "due_date": future, "student_id": str(kids[2].id)},
        format="json",
    )
    c.post(
        C,
        {"title": "بلا ولي", "amount": "50", "due_date": past, "student_id": str(kids[2].id)},
        format="json",
    )
    p1, p2 = UserFactory(tenant=t, role="PARENT"), UserFactory(tenant=t, role="PARENT")
    ParentChild.objects.create(tenant=t, parent=p1, student=kids[1])
    ParentChild.objects.create(tenant=t, parent=p2, student=kids[0])
    # partial payment reduces the quoted balance
    cid = next(x["id"] for x in c.get(C).json() if x["student_id"] == str(kids[0].id))
    c.post(f"{C}{cid}/payments/", {"amount": "400"}, format="json")
    r = c.get("/api/v1/fees/reminders/").json()
    assert [d["total"] for d in r["drafts"]] == ["600.00", "300.00"]  # sorted by balance
    assert "٦٠٠ ج.م." in r["drafts"][0]["message"] and all(d["sent"] is False for d in r["drafts"])
    assert r["students_without_parent"] == 1  # kids[2]'s overdue item has no linked parent
    assert mailoutbox == []
    assert _client(p1).get("/api/v1/fees/reminders/").status_code == 403


def test_status_filter_is_applied_before_the_row_cap():
    from apps.fees.models import FeeCharge

    g, t, kids, owner = _world()
    past = timezone.localdate() - timedelta(days=3)
    # 505 overdue rows with early due dates, then one PAID row due later: a post-slice filter would miss it
    FeeCharge.objects.bulk_create(
        [
            FeeCharge(
                tenant=t, student=kids[0], title="o", amount=10, due_date=past - timedelta(days=1)
            )
            for _ in range(505)
        ]
    )
    paid = FeeCharge.objects.create(tenant=t, student=kids[1], title="p", amount=10, due_date=past)
    c = _client(owner)
    cid = str(paid.id)
    assert c.post(f"{C}{cid}/payments/", {"amount": "10"}, format="json").status_code == 201
    rows = c.get(C + "?status=PAID").json()
    assert [r["id"] for r in rows] == [cid]
    assert len(c.get(C + "?status=OVERDUE").json()) == 500
    assert c.get(C + "?status=PARTIAL").json() == [] and c.get(C + "?status=UNPAID").json() == []


def test_abuse_amounts_rejected():
    g, t, kids, owner = _world()
    c = _client(owner)
    future = (timezone.localdate() + timedelta(days=3)).isoformat()
    for amt in ("-5", "0", "abc", "1e400", "99999999999999999999"):
        r = c.post(
            C,
            {"title": "x", "amount": amt, "due_date": future, "group_id": str(g.id)},
            format="json",
        )
        assert r.status_code == 400, (amt, r.status_code)


def test_duplicate_charge_is_not_billed_twice():
    from rest_framework.test import APIClient

    from .factories import EnrollmentFactory, UserFactory

    e = EnrollmentFactory()
    admin = UserFactory(tenant=e.tenant, role="ADMIN")
    c = APIClient()
    c.force_authenticate(admin)
    body = {
        "title": "رسوم",
        "amount": "100.00",
        "due_date": "2030-01-01",
        "group_id": str(e.group_id),
    }
    first = c.post("/api/v1/fees/charges/", body, format="json")
    again = c.post("/api/v1/fees/charges/", body, format="json")
    assert first.status_code == 201 and first.data["created"] == 1
    assert again.status_code == 400
