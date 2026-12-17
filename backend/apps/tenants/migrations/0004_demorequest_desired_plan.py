import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("billing", "0002_sync_indexes_and_help_text"),
        ("tenants", "0003_tenant_settings_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="demorequest",
            name="billing_cycle",
            field=models.CharField(
                choices=[("MONTHLY", "Monthly"), ("YEARLY", "Yearly")],
                default="MONTHLY",
                max_length=10,
            ),
        ),
        migrations.AddField(
            model_name="demorequest",
            name="decline_reason",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="demorequest",
            name="desired_currency",
            field=models.CharField(blank=True, default="", max_length=3),
        ),
        migrations.AddField(
            model_name="demorequest",
            name="desired_plan",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="demo_requests",
                to="billing.plan",
            ),
        ),
        migrations.AddField(
            model_name="demorequest",
            name="desired_plan_key",
            field=models.CharField(blank=True, default="", max_length=50),
        ),
        migrations.AddField(
            model_name="demorequest",
            name="desired_plan_name",
            field=models.CharField(blank=True, default="", max_length=100),
        ),
        migrations.AddField(
            model_name="demorequest",
            name="desired_price_monthly",
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=10, null=True
            ),
        ),
        migrations.AddField(
            model_name="demorequest",
            name="desired_price_yearly",
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=10, null=True
            ),
        ),
    ]
