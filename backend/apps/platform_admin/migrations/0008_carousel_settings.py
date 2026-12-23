from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("platform_admin", "0007_dashboard_image_url")]
    operations = [
        migrations.AddField(model_name="platformbranding", name="carousel_slides", field=models.JSONField(blank=True, default=list)),
        migrations.AddField(model_name="platformbranding", name="carousel_autoplay", field=models.BooleanField(default=True)),
        migrations.AddField(model_name="platformbranding", name="carousel_interval_seconds", field=models.PositiveSmallIntegerField(default=5)),
        migrations.AddField(model_name="platformbranding", name="carousel_transition_ms", field=models.PositiveSmallIntegerField(default=700)),
    ]
