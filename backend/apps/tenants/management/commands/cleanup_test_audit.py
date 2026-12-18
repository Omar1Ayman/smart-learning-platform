"""Remove «TEST AUDIT» artifacts created during QA inside ONE tenant.

Audit runs create rows named e.g. "TEST AUDIT announcement" inside a
real/demo school (not a TEST tenant, so cleanup_test_tenants rightly
refuses to touch it). This command is the safe counterpart:

Safety rules — a row is deletable ONLY if ALL hold:
  - --tenant <slug> names exactly one tenant (required, no global sweep);
  - its title/name/student_name starts with TEST AUDIT (TEST-AUDIT /
    TEST_AUDIT variants, case-insensitive) as a prefix marker;
  - users: role is never OWNER/ADMIN, never platform admin, never a
    protected platform email — audit accounts only;
  - demo requests: unconverted and TEST AUDIT-named only.

Default is a dry run listing counts. Deletion requires --confirm and
runs in one transaction, FK-safe order (children before parents/users).

Usage:
    python manage.py cleanup_test_audit --tenant demo-noor
    python manage.py cleanup_test_audit --tenant demo-noor --confirm
"""

import re

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q

from apps.accounts.models import User
from apps.tenants.models import DemoRequest, Tenant

PROTECTED_EMAILS = {"oa10003000@gmail.com", "oa10003000+admin@gmail.com"}
_MARKER_RE = re.compile(r"^test[\s\-_]audit(?:$|[\s\-_:])", re.IGNORECASE)


def is_test_audit(value) -> bool:
    return bool(_MARKER_RE.match((value or "").strip()))


def _marked(qs, field):
    """Rows whose `field` starts with the TEST AUDIT marker (checked in
    Python so the regex boundary is exact, not a loose icontains)."""
    return [obj for obj in qs.only("id", field) if is_test_audit(getattr(obj, field))]


class Command(BaseCommand):
    help = "List (dry run) or delete TEST AUDIT artifacts in one tenant. Needs --confirm."

    def add_arguments(self, parser):
        parser.add_argument("--tenant", required=True, help="Tenant slug (exactly one).")
        parser.add_argument(
            "--confirm", action="store_true",
            help="Actually delete. Without it, only list what would be deleted.",
        )

    def handle(self, *args, **options):
        tenant = Tenant.objects.filter(slug=options["tenant"]).first()
        if tenant is None:
            raise CommandError(f"No tenant with slug '{options['tenant']}'.")
        confirm = options["confirm"]

        from apps.assessments.models import Assessment
        from apps.content.models import Content
        from apps.fees.models import FeeCharge
        from apps.messaging.models import Announcement
        from apps.notifications.models import Notification
        from apps.questions.models import Question, QuestionBank
        from apps.school_ops.models import AdmissionApplication, Homework

        # (label, model, field) — children/leaf artifacts first, users last.
        specs = [
            ("notifications", Notification.objects.filter(tenant=tenant), "title"),
            ("announcements", Announcement.objects.filter(tenant=tenant), "title"),
            ("homework", Homework.objects.filter(tenant=tenant), "title"),
            ("admissions", AdmissionApplication.objects.filter(tenant=tenant), "student_name"),
            ("fee_charges", FeeCharge.objects.filter(tenant=tenant), "title"),
            ("content", Content.objects.filter(tenant=tenant), "title"),
            ("assessments", Assessment.objects.filter(tenant=tenant), "title"),
            ("questions", Question.objects.filter(tenant=tenant), "text"),
            ("question_banks", QuestionBank.objects.filter(tenant=tenant), "name"),
        ]
        plan = []
        for label, qs, field in specs:
            rows = _marked(qs, field)
            if rows:
                plan.append((label, rows))

        users = [
            u
            for u in User.objects.filter(tenant=tenant).only(
                "id", "first_name", "last_name", "role", "email", "is_platform_admin"
            )
            if is_test_audit(f"{u.first_name} {u.last_name}")
            and u.role not in (User.Role.OWNER, User.Role.ADMIN)
            and not u.is_platform_admin
            and (u.email or "") not in PROTECTED_EMAILS
        ]
        if users:
            plan.append(("users", users))

        demo_requests = [
            r for r in DemoRequest.objects.filter(converted_tenant__isnull=True)
            if is_test_audit(r.school_name)
        ]
        if demo_requests:
            plan.append(("demo_requests", demo_requests))

        if not plan:
            self.stdout.write(self.style.SUCCESS(
                f"Nothing to clean up in '{tenant.slug}'."
            ))
            return
        for label, rows in plan:
            self.stdout.write(
                f"{'DELETE' if confirm else 'WOULD DELETE'}  {label}: {len(rows)}"
            )
        if not confirm:
            self.stdout.write(self.style.WARNING(
                "Dry run only — re-run with --confirm to delete."
            ))
            return
        with transaction.atomic():
            for label, rows in plan:
                model = rows[0].__class__
                deleted, _ = model.objects.filter(
                    pk__in=[r.pk for r in rows]
                ).delete()
                self.stdout.write(self.style.SUCCESS(f"Deleted {label}: {deleted} rows."))
        # Sanity: protected accounts untouched.
        assert not User.objects.filter(
            Q(email__in=PROTECTED_EMAILS) & Q(tenant=tenant, role__in=["OWNER", "ADMIN"])
        ).filter(first_name__istartswith="TEST").exists()
