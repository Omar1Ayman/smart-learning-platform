from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("platform_admin", "0006_copy_texts_professional_defaults")]
    operations = [
        migrations.AddField(
            model_name="platformbranding",
            name="dashboard_image_url",
            field=models.URLField(blank=True, default=""),
        )
    ]
