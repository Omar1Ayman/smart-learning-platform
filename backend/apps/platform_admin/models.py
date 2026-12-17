from django.db import models


def default_announcements():
    return [
        {"title": "اجتماع أولياء الأمور", "detail": "الخميس القادم · ٥ مساءً"},
        {"title": "بدء الامتحانات الشهرية", "detail": "الأسبوع المقبل"},
        {"title": "رحلة إلى المتحف", "detail": "الصف الثاني · الأحد"},
        {"title": "يوم الرياضة المدرسي", "detail": "الأربعاء · في الفناء"},
    ]


class PlatformBranding(models.Model):
    """Singleton white-label settings controlled only by platform owner."""

    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    platform_name = models.CharField(max_length=80, default="منصة التعلم الذكية")
    logo_url = models.URLField(blank=True, default="")
    primary_color = models.CharField(max_length=7, default="#0E7C86")
    accent_color = models.CharField(max_length=7, default="#F59E0B")
    hero_eyebrow = models.CharField(max_length=80, default="منصة عربية للمدارس والمراكز التعليمية")
    hero_title = models.CharField(max_length=140, default="كل مدرستك في مكان واحد")
    hero_subtitle = models.CharField(
        max_length=320,
        default="الطلاب والمعلمون والامتحانات والحضور والرسوم والإعلانات — منظمة بوضوح لكل دور، من الإدارة إلى ولي الأمر.",
    )
    contact_email = models.EmailField(blank=True, default="oa10003000@gmail.com")
    contact_phone = models.CharField(max_length=30, blank=True, default="")
    announcements = models.JSONField(default=default_announcements, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "platform_branding"

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj
