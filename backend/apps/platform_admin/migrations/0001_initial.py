import apps.platform_admin.models
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = []
    operations = [
        migrations.CreateModel(
            name="PlatformBranding",
            fields=[
                ("id", models.PositiveSmallIntegerField(default=1, editable=False, primary_key=True, serialize=False)),
                ("platform_name", models.CharField(default="منصة التعلم الذكية", max_length=80)),
                ("logo_url", models.URLField(blank=True, default="")),
                ("primary_color", models.CharField(default="#0E7C86", max_length=7)),
                ("accent_color", models.CharField(default="#F59E0B", max_length=7)),
                ("hero_eyebrow", models.CharField(default="منصة عربية للمدارس والمراكز التعليمية", max_length=80)),
                ("hero_title", models.CharField(default="كل مدرستك في مكان واحد", max_length=140)),
                ("hero_subtitle", models.CharField(default="الطلاب والمعلمون والامتحانات والحضور والرسوم والإعلانات — منظمة بوضوح لكل دور، من الإدارة إلى ولي الأمر.", max_length=320)),
                ("contact_email", models.EmailField(blank=True, default="oa10003000@gmail.com", max_length=254)),
                ("contact_phone", models.CharField(blank=True, default="", max_length=30)),
                ("announcements", models.JSONField(blank=True, default=apps.platform_admin.models.default_announcements)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={"db_table": "platform_branding"},
        ),
    ]
