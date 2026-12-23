from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("exam_engine", "0002_attemptevent")]
    operations = [
        migrations.AddField(
            model_name="examattempt",
            name="question_snapshot",
            field=models.JSONField(blank=True, default=dict),
        )
    ]
