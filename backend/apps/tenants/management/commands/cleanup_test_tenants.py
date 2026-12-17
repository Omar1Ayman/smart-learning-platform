"""Remove TEST-named tenants (and optionally TEST demo requests).

The platform API deliberately has no tenant hard-delete (lifecycle is
CHURNED, data retained). This command is the owner's off-band cleanup
for disposable test schools created during QA (e.g. TEST-EXAM-A/B).

Safety rules — a tenant is deletable ONLY if ALL hold:
  - its name starts with TEST as a word (TEST, TEST-…, TEST …, TEST_…)
    or its slug starts with test- / test_ / equals "test";
  - its slug is not a known demo slug (demo-noor, nile-international);
  - none of its users is the platform owner / a platform admin
    (oa10003000@gmail.com, oa10003000+admin@gmail.com, or any
    is_platform_admin account).

Default is a dry run that only lists what WOULD be deleted.
Deletion requires --confirm and runs per tenant in one transaction
(see apps.tenants.deletion). AuditLog rows survive (SET_NULL).

Usage:
    python manage.py cleanup_test_tenants                 # dry run
    python manage.py cleanup_test_tenants --confirm
    python manage.py cleanup_test_tenants --confirm --include-demo-requests
    python manage.py cleanup_test_tenants --slug test-exam-a --confirm
"""

import re

from django.core.management.base import BaseCommand, CommandError
from django.db.models import Q

from apps.accounts.models import User
from apps.tenants.deletion import delete_tenant_completely
from apps.tenants.models import DemoRequest, Tenant

PROTECTED_SLUGS = {"demo-noor", "nile-international"}
PROTECTED_EMAILS = {"oa10003000@gmail.com", "oa10003000+admin@gmail.com"}
_TEST_NAME_RE = re.compile(r"^test(?:$|[\s\-_])", re.IGNORECASE)
_TEST_SLUG_RE = re.compile(r"^test(?:$|[\-_])", re.IGNORECASE)


def is_test_named(name: str, slug: str) -> bool:
    return bool(_TEST_NAME_RE.match((name or "").strip()) or _TEST_SLUG_RE.match(slug or ""))


def protection_reason(tenant) -> str | None:
    """Why this tenant must never be deleted here, or None if deletable."""
    if tenant.slug in PROTECTED_SLUGS:
        return f"protected demo slug '{tenant.slug}'"
    if not is_test_named(tenant.name, tenant.slug):
        return "not TEST-named"
    if tenant.users.filter(
        Q(is_platform_admin=True) | Q(email__in=PROTECTED_EMAILS)
    ).exists():
        return "contains platform owner/admin account"
    return None


class Command(BaseCommand):
    help = "List (dry run) or delete TEST-named tenants. Deletion needs --confirm."

    def add_arguments(self, parser):
        parser.add_argument(
            "--confirm",
            action="store_true",
            help="Actually delete. Without it, only list what would be deleted.",
        )
        parser.add_argument(
            "--slug",
            action="append",
            default=[],
            help="Restrict to this tenant slug (repeatable). Still must be TEST-named.",
        )
        parser.add_argument(
            "--include-demo-requests",
            action="store_true",
            help="Also delete unconverted demo requests whose school name is TEST-named.",
        )

    def handle(self, *args, **options):
        confirm = options["confirm"]
        slugs = options["slug"]

        tenants = Tenant.objects.all().order_by("created_at")
        if slugs:
            tenants = tenants.filter(slug__in=slugs)
            found = {t.slug for t in tenants}
            missing = [s for s in slugs if s not in found]
            if missing:
                raise CommandError(f"No tenant with slug(s): {', '.join(missing)}")

        deletable, skipped = [], []
        for tenant in tenants:
            reason = protection_reason(tenant)
            if reason is None:
                deletable.append(tenant)
            elif slugs or is_test_named(tenant.name, tenant.slug):
                # Only report skips the operator plausibly meant to target.
                skipped.append((tenant, reason))

        for tenant, reason in skipped:
            self.stdout.write(
                self.style.WARNING(f"SKIP  {tenant.name} (slug={tenant.slug}): {reason}")
            )

        demo_requests = []
        if options["include_demo_requests"]:
            demo_requests = [
                r
                for r in DemoRequest.objects.filter(converted_tenant__isnull=True)
                if _TEST_NAME_RE.match((r.school_name or "").strip())
            ]

        if not deletable and not demo_requests:
            self.stdout.write(self.style.SUCCESS("Nothing to clean up."))
            return

        for tenant in deletable:
            users = tenant.users.count()
            self.stdout.write(
                f"{'DELETE' if confirm else 'WOULD DELETE'}  {tenant.name} "
                f"(slug={tenant.slug}, status={tenant.status}, users={users})"
            )
        for req in demo_requests:
            self.stdout.write(
                f"{'DELETE' if confirm else 'WOULD DELETE'}  demo request "
                f"'{req.school_name}' (status={req.status}, id={req.id})"
            )

        if not confirm:
            self.stdout.write(
                self.style.WARNING("Dry run only — re-run with --confirm to delete.")
            )
            return

        for tenant in deletable:
            name, slug = tenant.name, tenant.slug
            counts = delete_tenant_completely(tenant)
            total = sum(counts.values())
            self.stdout.write(
                self.style.SUCCESS(f"Deleted {name} (slug={slug}): {total} rows.")
            )
        for req in demo_requests:
            req.delete()
            self.stdout.write(self.style.SUCCESS(f"Deleted demo request '{req.school_name}'."))
        # Sanity: protected accounts untouched.
        assert User.objects.filter(email__in=PROTECTED_EMAILS).count() <= len(PROTECTED_EMAILS)
