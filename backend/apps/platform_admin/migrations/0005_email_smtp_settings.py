from django.db import migrations, models

def set_contact(apps,schema_editor):
    B=apps.get_model("platform_admin","PlatformBranding")
    B.objects.filter(pk=1,contact_email="").update(contact_email="oa10003000@gmail.com")

class Migration(migrations.Migration):
    dependencies=[("platform_admin","0004_white_label_expansion")]
    operations=[
        migrations.AlterField(model_name="platformbranding",name="contact_email",field=models.EmailField(blank=True,default="oa10003000@gmail.com",max_length=254)),
        migrations.AddField(model_name="platformbranding",name="smtp_enabled",field=models.BooleanField(default=False)),
        migrations.AddField(model_name="platformbranding",name="smtp_host",field=models.CharField(blank=True,default="smtp.gmail.com",max_length=255)),
        migrations.AddField(model_name="platformbranding",name="smtp_port",field=models.PositiveIntegerField(default=587)),
        migrations.AddField(model_name="platformbranding",name="smtp_username",field=models.CharField(blank=True,default="oa10003000@gmail.com",max_length=254)),
        migrations.AddField(model_name="platformbranding",name="smtp_from_email",field=models.EmailField(blank=True,default="oa10003000@gmail.com",max_length=254)),
        migrations.AddField(model_name="platformbranding",name="smtp_use_tls",field=models.BooleanField(default=True)),
        migrations.AddField(model_name="platformbranding",name="smtp_password_encrypted",field=models.TextField(blank=True,default="",editable=False)),
        migrations.RunPython(set_contact,migrations.RunPython.noop),
    ]
