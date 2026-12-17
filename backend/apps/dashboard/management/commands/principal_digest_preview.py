"""Print the principal's weekly digest to stdout. Sends nothing."""

from django.core.management.base import BaseCommand, CommandError

from apps.dashboard.health import school_health
from apps.dashboard.risk import at_risk_students
from apps.tenants.models import Tenant


class Command(BaseCommand):
    help = "Preview the principal digest for a school (by tenant slug). Does not send email."

    def add_arguments(self, parser):
        parser.add_argument("--tenant", required=True, help="Tenant slug")
        parser.add_argument("--days", type=int, default=7)

    def handle(self, *args, **opts):
        tenant = Tenant.objects.filter(slug=opts["tenant"]).first()
        if tenant is None:
            raise CommandError("المدرسة غير موجودة.")
        h = school_health(tenant, days=opts["days"])
        r = at_risk_students(tenant, days=opts["days"], limit=10)
        out = self.stdout.write
        out(f"ملخص المدير: {tenant.name} (آخر {h['days']} أيام)")
        out(f"الصحة العامة: {h['score']} ({h['label']})")
        out(f"الحضور: {h['attendance_rate']}% | متوسط الدرجات: {h['exam_avg']}%")
        out(f"طلاب يحتاجون متابعة: {h['students_flagged']} من {h['students_total']}")
        for s in r["students"]:
            out(f"  - {s['name']} ({s['group_name']}): {' | '.join(s['reasons'])}")
        for n in h["notes"]:
            out(f"  ! {n}")
