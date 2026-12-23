from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("school_ops", "0001_initial"),
    ]

    operations = [
        migrations.AlterModelOptions(
            name="homework",
            options={"ordering": ["-created_at"]},
        ),
        migrations.AlterField(
            model_name="homework",
            name="status",
            field=models.CharField(
                choices=[
                    ("DRAFT", "مسودة"),
                    ("PUBLISHED", "منشور"),
                    ("CLOSED", "مغلق"),
                    ("ARCHIVED", "محذوف (مؤرشف)"),
                ],
                default="PUBLISHED",
                max_length=12,
            ),
        ),
    ]
