from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("assessments", "0002_assessment_entry_cutoff_minutes_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="assessment",
            name="review_note",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AlterField(
            model_name="assessment",
            name="status",
            field=models.CharField(
                choices=[
                    ("DRAFT", "Draft"),
                    ("PENDING_REVIEW", "Pending review"),
                    ("PUBLISHED", "Published"),
                    ("CLOSED", "Closed"),
                    ("ARCHIVED", "Archived"),
                ],
                db_index=True,
                default="DRAFT",
                max_length=20,
            ),
        ),
    ]
