"""Retired command.

It used to create free-plan subscriptions for existing tenants. There
is no free plan anymore; legacy tenants are reconciled by
apps.billing.default_plans.ensure_default_plans, and every other
tenant's access is set explicitly by the platform owner.
"""

from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Retired: no free plan. See ensure_default_plans reconciliation."

    def handle(self, *args, **options):
        self.stdout.write(
            self.style.WARNING(
                "grandfather_tenants is retired — there is no free plan. "
                "Legacy tenants are reconciled automatically; manage "
                "access from platform billing."
            )
        )
