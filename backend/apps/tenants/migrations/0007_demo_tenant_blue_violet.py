from django.db import migrations

def forwards(apps, schema_editor):
    Tenant = apps.get_model("tenants", "Tenant")
    Tenant.objects.filter(slug="demo-noor", primary_color__iexact="#0F766E").update(primary_color="#2563EB")
    Tenant.objects.filter(slug="demo-noor", accent_color__iexact="#F59E0B").update(accent_color="#7C3AED")

class Migration(migrations.Migration):
    dependencies = [("tenants", "0006_alter_tenant_status")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
