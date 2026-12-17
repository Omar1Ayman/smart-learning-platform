import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import ParentChild

from .factories import QuestionBankFactory, StudentUserFactory, TenantFactory, UserFactory
from .test_weak_areas import _attempt

pytestmark = pytest.mark.django_db
URL = "/api/v1/parent/weekly-digest/"


def _client(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


def _setup():
    tenant = TenantFactory()
    parent = UserFactory(tenant=tenant, role="PARENT")
    mine = StudentUserFactory(tenant=tenant)
    other = StudentUserFactory(tenant=tenant)
    ParentChild.objects.create(tenant=tenant, parent=parent, student=mine, relationship="MOTHER")
    return tenant, parent, mine, other


def test_digest_only_linked_children_with_attention_notes():
    tenant, parent, mine, other = _setup()
    bank = QuestionBankFactory(tenant=tenant, name="Algebra")
    _attempt(tenant, mine, [1, 0, 0, 0], bank)
    _attempt(tenant, other, [0, 0, 0, 0], bank)
    data = _client(parent).get(URL).data
    assert len(data["children"]) == 1
    child = data["children"][0]
    assert child["student_id"] == str(mine.id)
    assert len(child["exams"]) == 1
    assert child["weak_areas"][0]["bank_name"] == "Algebra"
    assert any("Algebra" in n for n in child["attention"])


def test_digest_rejects_non_parents():
    tenant, parent, mine, other = _setup()
    assert _client(mine).get(URL).status_code == 403
    assert APIClient().get(URL).status_code in (401, 403)


def test_preview_command_prints_and_sends_nothing(capsys, mailoutbox):
    tenant, parent, mine, other = _setup()
    call_command("parent_digest_preview", email=parent.email)
    assert "ملخص أسبوعي" in capsys.readouterr().out
    assert mailoutbox == []


def test_send_command_is_off_by_default(settings, mailoutbox):
    from django.core.management.base import CommandError

    tenant, parent, mine, other = _setup()
    call_command("send_parent_digest")  # dry-run
    assert mailoutbox == []
    with pytest.raises(CommandError):
        call_command("send_parent_digest", send=True)
    assert mailoutbox == []


def test_send_command_sends_only_when_enabled_and_flagged(settings, mailoutbox):
    settings.PARENT_DIGEST_EMAILS_ENABLED = True
    tenant, parent, mine, other = _setup()
    call_command("send_parent_digest", email=parent.email)  # no --send: dry-run
    assert mailoutbox == []
    call_command("send_parent_digest", send=True, email=parent.email)
    assert len(mailoutbox) == 1 and mailoutbox[0].to == [parent.email]
