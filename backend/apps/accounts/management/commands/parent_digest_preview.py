"""Print the weekly parent digest to stdout. Sends nothing."""

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.digest import parent_weekly_digest, render_digest_text
from apps.accounts.models import User


class Command(BaseCommand):
    help = "Preview a parent's weekly digest as text. Does not send email."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True, help="Parent user email")

    def handle(self, *args, **opts):
        parent = User.objects.filter(email__iexact=opts["email"], role="PARENT").first()
        if parent is None:
            raise CommandError("لا يوجد ولي أمر بهذا البريد.")
        d = parent_weekly_digest(parent.tenant, parent)
        self.stdout.write(render_digest_text(d))
