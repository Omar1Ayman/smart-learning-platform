from django.db import migrations, models

def recolor(apps, schema_editor):
    B = apps.get_model("platform_admin", "PlatformBranding")
    B.objects.filter(primary_color__iexact="#0E7C86").update(primary_color="#2563EB")
    B.objects.filter(accent_color__iexact="#F59E0B").update(accent_color="#7C3AED")

class Migration(migrations.Migration):
    dependencies = [("platform_admin", "0003_alter_platformbranding_contact_email")]
    operations = [
        migrations.AlterField(model_name="platformbranding", name="primary_color", field=models.CharField(default="#2563EB", max_length=7)),
        migrations.AlterField(model_name="platformbranding", name="accent_color", field=models.CharField(default="#7C3AED", max_length=7)),
        migrations.AddField(model_name="platformbranding", name="secondary_color", field=models.CharField(default="#06B6D4", max_length=7)),
        migrations.AddField(model_name="platformbranding", name="hero_image_url", field=models.URLField(blank=True, default="")),
        migrations.AddField(model_name="platformbranding", name="hero_cta_label", field=models.CharField(default="اطلب عرضًا توضيحيًا", max_length=60)),
        migrations.AddField(model_name="platformbranding", name="hero_secondary_label", field=models.CharField(default="جولة داخل المنصة", max_length=60)),
        migrations.AddField(model_name="platformbranding", name="dashboard_welcome", field=models.CharField(default="مرحبًا بك في لوحة التحكم", max_length=120)),
        migrations.AddField(model_name="platformbranding", name="dashboard_subtitle", field=models.CharField(default="إدارة مدرستك أصبحت أسهل وأذكى — كل ما تحتاجه في مكان واحد.", max_length=240)),
        migrations.AddField(model_name="platformbranding", name="institution_title", field=models.CharField(default="مناسبة لجميع أنواع المؤسسات التعليمية", max_length=140)),
        migrations.AddField(model_name="platformbranding", name="institution_subtitle", field=models.CharField(blank=True, default="نفس النظام المنظم، بهوية وصلاحيات تناسب حجمك وطريقة عملك.", max_length=320)),
        migrations.AddField(model_name="platformbranding", name="institution_cards", field=models.JSONField(blank=True, default=list)),
        migrations.AddField(model_name="platformbranding", name="benefits", field=models.JSONField(blank=True, default=list)),
        migrations.AddField(model_name="platformbranding", name="final_cta_title", field=models.CharField(default="جاهز ترى مدرستك منظمة؟", max_length=140)),
        migrations.AddField(model_name="platformbranding", name="final_cta_subtitle", field=models.CharField(blank=True, default="اطلب عرضًا توضيحيًا وسنراجع احتياج مؤسستك والباقة المناسبة معك.", max_length=320)),
        migrations.AddField(model_name="platformbranding", name="final_cta_label", field=models.CharField(default="اطلب عرضًا توضيحيًا", max_length=60)),
        migrations.AddField(model_name="platformbranding", name="footer_text", field=models.CharField(blank=True, default="منصة عربية لإدارة المدارس والمراكز التعليمية — منظمة لكل دور، من صاحب المدرسة إلى ولي الأمر.", max_length=320)),
        migrations.AddField(model_name="platformbranding", name="social_links", field=models.JSONField(blank=True, default=list)),
        migrations.AddField(model_name="platformbranding", name="pricing_title", field=models.CharField(default="أسعار واضحة، بدون مفاجآت", max_length=140)),
        migrations.AddField(model_name="platformbranding", name="pricing_subtitle", field=models.CharField(blank=True, default="باقات مدفوعة للمؤسسات التعليمية — لا توجد باقة مجانية أو تسجيل ذاتي. اختر الباقة واطلب عرضًا توضيحيًا.", max_length=400)),
        migrations.AddField(model_name="platformbranding", name="pricing_note", field=models.CharField(blank=True, default="", max_length=240)),
        migrations.RunPython(recolor, migrations.RunPython.noop),
    ]
