"""Create in-app notifications about high-risk students (no email, no parent messages).

Owners/admins get a school-wide count; each teacher gets the count in their own scope.
Skips a user who already got the same alert in the last 7 days.
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User
from apps.dashboard.risk import at_risk_students, teacher_student_ids
from apps.notifications.models import Notification
from apps.notifications.services import notify
from apps.tenants.models import Tenant

TITLE = "طلاب يحتاجون متابعة عاجلة"


class Command(BaseCommand):
    help = "In-app early-warning notifications (idempotent per week)."

    def add_arguments(self, parser):
        parser.add_argument("--tenant", help="Tenant slug (default: all)")
        parser.add_argument("--days", type=int, default=30)

    def handle(self, *args, **opts):
        tenants = Tenant.objects.all()
        if opts["tenant"]:
            tenants = tenants.filter(slug=opts["tenant"])
        week_ago = timezone.now() - timedelta(days=7)
        created = 0
        for tenant in tenants:
            users = User.objects.filter(
                tenant=tenant,
                is_active=True,
                role__in=[User.Role.OWNER, User.Role.ADMIN, User.Role.TEACHER],
            )
            recent = set(
                Notification.objects.filter(
                    tenant=tenant, title=TITLE, created_at__gte=week_ago
                ).values_list("user_id", flat=True)
            )
            school = None
            for u in users:
                if u.id in recent:
                    continue
                if u.role == User.Role.TEACHER:
                    rep = at_risk_students(
                        tenant, days=opts["days"], student_ids=teacher_student_ids(tenant, u)
                    )
                else:
                    school = school or at_risk_students(tenant, days=opts["days"])
                    rep = school
                n = rep["high_count"]
                if n:
                    notify(
                        u,
                        Notification.Type.SYSTEM,
                        TITLE,
                        f"{n} طالب بخطر مرتفع في آخر {opts['days']} يومًا.",
                        "/dashboard",
                    )
                    created += 1
        self.stdout.write(f"تم إنشاء {created} إشعار.")
