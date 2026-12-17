from io import BytesIO

import pytest
from openpyxl import load_workbook
from rest_framework.test import APIClient

from .factories import (
    EnrollmentFactory,
    GroupFactory,
    StudentUserFactory,
    TeacherUserFactory,
    UserFactory,
)
from .test_at_risk import _client, _exam

pytestmark = pytest.mark.django_db
URL = "/api/v1/dashboard/reports/export/"


def test_owner_gets_workbook_with_sheets_and_safe_cells():
    group = GroupFactory()
    t = group.tenant
    s = EnrollmentFactory(group=group).student
    s.first_name = '=HYPERLINK("http://x")'
    s.save()
    _exam(t, s, 1)
    owner = UserFactory(tenant=t, role="OWNER")
    r = _client(owner).get(URL + "?days=30")
    assert r.status_code == 200
    assert r["Content-Type"].startswith("application/vnd.openxmlformats")
    wb = load_workbook(BytesIO(r.content))
    assert len(wb.sheetnames) == 4
    ws = wb["طلاب يحتاجون متابعة"]
    assert ws.max_row >= 2
    assert str(ws["A2"].value).startswith("'=")


def test_other_roles_denied():
    t = GroupFactory().tenant
    assert _client(TeacherUserFactory(tenant=t)).get(URL).status_code == 403
    assert _client(StudentUserFactory(tenant=t)).get(URL).status_code == 403
    assert APIClient().get(URL).status_code in (401, 403)


def test_pdf_export_is_a_valid_pdf_and_roles_enforced():
    group = GroupFactory()
    t = group.tenant
    s = EnrollmentFactory(group=group).student
    _exam(t, s, 1)
    owner = UserFactory(tenant=t, role="OWNER")
    r = _client(owner).get("/api/v1/dashboard/reports/export-pdf/?days=30")
    assert r.status_code == 200
    assert r["Content-Type"] == "application/pdf"
    assert r.content.startswith(b"%PDF") and len(r.content) > 2000
    assert (
        _client(TeacherUserFactory(tenant=t))
        .get("/api/v1/dashboard/reports/export-pdf/")
        .status_code
        == 403
    )
    assert APIClient().get("/api/v1/dashboard/reports/export-pdf/").status_code in (401, 403)
