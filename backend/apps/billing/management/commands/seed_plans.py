"""Idempotent seed command for the canonical paid plans (no free plan).

Usage:
    python manage.py seed_plans            # create missing plans only
    python manage.py seed_plans --reset    # overwrite plans with defaults

Plan definitions live in ONE place: apps.billing.default_plans.DEFAULT_PLANS
(the same catalog the public plans endpoint ensures on serverless deploys).
This command previously carried its own divergent copy (different prices,
limits and a hidden enterprise plan), so a fresh Docker/Procfile deploy
seeded different pricing than a fresh Vercel deploy. Do not reintroduce a
second definition here.

Safe to run multiple times: without --reset existing plans (including
prices edited by the platform owner) are never overwritten.
"""

from django.core.management.base import BaseCommand

from apps.billing.default_plans import DEFAULT_PLANS
from apps.billing.models import Plan


class Command(BaseCommand):
    help = "Seed the canonical paid plans (starter, pro). No free plan."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Also reset existing plans to the default definitions.",
        )

    def handle(self, *args, **options):
        reset = options["reset"]
        created = 0
        updated = 0

        # Retire any legacy free plan: deactivated + hidden, never reseeded.
        Plan.objects.filter(key="free").update(is_active=False, is_public=False)

        for definition in DEFAULT_PLANS:
            key = definition["key"]
            defaults = {k: v for k, v in definition.items() if k != "key"}

            if reset:
                obj, was_created = Plan.objects.update_or_create(key=key, defaults=defaults)
            else:
                obj, was_created = Plan.objects.get_or_create(key=key, defaults=defaults)

            if was_created:
                created += 1
                self.stdout.write(self.style.SUCCESS(f"  ✓ Created plan: {key} ({obj.name})"))
            elif reset:
                updated += 1
                self.stdout.write(self.style.WARNING(f"  ↻ Reset plan: {key} ({obj.name})"))
            else:
                self.stdout.write(f"  · Skipped existing: {key}")

        self.stdout.write("")
        self.stdout.write(
            self.style.SUCCESS(
                f"Done. Created: {created}, Updated: {updated}, Total plans: {Plan.objects.count()}"
            )
        )
