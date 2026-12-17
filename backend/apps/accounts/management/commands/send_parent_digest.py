"""Email the weekly digest to parents. OFF by default.

Real sending needs BOTH the setting PARENT_DIGEST_EMAILS_ENABLED=true and the
--send flag. Without them it prints who would get an email and sends nothing.
Uses the project's existing EMAIL_* settings.
"""

from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.digest import parent_weekly_digest, render_digest_text
from apps.accounts.models import User


class Command(BaseCommand):
    help = "Email weekly digests to parents (dry-run unless enabled and --send)."

    def add_arguments(self, parser):
        parser.add_argument("--send", action="store_true", help="Actually send")
        parser.add_argument("--email", help="Limit to one parent email")

    def handle(self, *args, **opts):
        enabled = getattr(settings, "PARENT_DIGEST_EMAILS_ENABLED", False)
        if opts["send"] and not enabled:
            raise CommandError("الإرسال معطّل. فعّل PARENT_DIGEST_EMAILS_ENABLED أولًا.")
        live = opts["send"] and enabled
        parents = (
            User.objects.filter(role="PARENT", is_active=True, email__isnull=False)
            .exclude(email="")
        )
        if opts["email"]:
            parents = parents.filter(email__iexact=opts["email"])
        sent = 0
        for parent in parents.select_related("tenant"):
            d = parent_weekly_digest(parent.tenant, parent)
            if not d["children"]:
                continue
            if live:
                send_mail(
                    "ملخص الأسبوع — منصة التعلم الذكية",
                    render_digest_text(d),
                    settings.DEFAULT_FROM_EMAIL,
                    [parent.email],
                )
                sent += 1
            else:
                self.stdout.write(f"[dry-run] would email {parent.email}")
        self.stdout.write(f"sent={sent} live={live}")
