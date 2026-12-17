from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("tenants", "0004_demorequest_desired_plan")]
    operations = [
        migrations.AddField(
            model_name="tenant",
            name="accent_color",
            field=models.CharField(default="#F59E0B", max_length=7),
        ),
    ]
