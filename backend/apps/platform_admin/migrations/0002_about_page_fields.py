import apps.platform_admin.models
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("platform_admin", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="platformbranding",
            name="about_title",
            field=models.CharField(
                default="منصة عربية صُممت للمدارس والمراكز التعليمية", max_length=140
            ),
        ),
        migrations.AddField(
            model_name="platformbranding",
            name="about_intro",
            field=models.TextField(
                blank=True,
                default=(
                    "منصة تعليمية عربية تجمع إدارة المدرسة كلها في مكان واحد: الطلاب والمعلمون "
                    "والجدول والحضور والامتحانات والرسوم والإعلانات — منظمة بوضوح لكل دور، "
                    "من صاحب المدرسة إلى ولي الأمر.\n\n"
                    "صُممت لتكون بسيطة على الجوال أولًا: الطالب يدخل بكود طالب، والمعلم وولي "
                    "الأمر برقم الجوال، فلا يحتاج أحد إلى بريد إلكتروني ليبدأ."
                ),
            ),
        ),
        migrations.AddField(
            model_name="platformbranding",
            name="about_sections",
            field=models.JSONField(
                blank=True, default=apps.platform_admin.models.default_about_sections
            ),
        ),
    ]
