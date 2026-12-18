from django.db import models


def default_announcements():
    return [
        {"title": "اجتماع أولياء الأمور", "detail": "الخميس القادم · ٥ مساءً"},
        {"title": "بدء الامتحانات الشهرية", "detail": "الأسبوع المقبل"},
        {"title": "رحلة إلى المتحف", "detail": "الصف الثاني · الأحد"},
        {"title": "يوم الرياضة المدرسي", "detail": "الأربعاء · في الفناء"},
    ]


def default_about_sections():
    """Honest default copy for the public /about page (owner-editable)."""
    return [
        {
            "title": "لمن هذه المنصة؟",
            "body": "للمدارس والمراكز التعليمية التي تريد إدارة يومها الدراسي من مكان واحد بدل الأوراق والملفات المتناثرة: الطلاب والمعلمون والفصول والجدول والحضور والامتحانات والرسوم والإعلانات، بواجهة عربية كاملة تعمل من الجوال والحاسوب.",
        },
        {
            "title": "صاحب المدرسة والإدارة",
            "body": "لوحة واحدة لمتابعة الاشتراك والفصول والمعلمين والطلاب والرسوم والتقارير، مع صلاحيات دقيقة لكل دور. وفي الباقة الاحترافية تستطيع المدرسة استخدام اسمها وشعارها وألوانها الخاصة في لوحتها وصفحتها العامة.",
        },
        {
            "title": "المعلم",
            "body": "يدخل برقم جواله — لا يحتاج بريدًا إلكترونيًا — ويدير فصوله وجدوله والحضور وبنك الأسئلة. ينشئ امتحانات باختيار من متعدد وصح/خطأ وأسئلة قصيرة ومقالية، تُصحح الموضوعية منها تلقائيًا ويصحح هو المقالي.",
        },
        {
            "title": "الطالب",
            "body": "يدخل بكود طالب بسيط وكلمة مرور — بلا بريد إلكتروني — فيرى جدوله وحضوره وامتحاناته ونتائجه وإعلانات مدرسته من جواله، ويمكنه تثبيت المنصة كتطبيق على الشاشة الرئيسية.",
        },
        {
            "title": "ولي الأمر",
            "body": "يدخل برقم جواله ويتابع أبناءه في مكان واحد: الحضور والنتائج والرسوم المستحقة وإعلانات المدرسة، ويقدّم أعذار الغياب دون الحاجة للاتصال بالمدرسة كل مرة.",
        },
        {
            "title": "كيف تبدأ مدرستك؟",
            "body": "١) اطلب عرضًا توضيحيًا من الصفحة الرئيسية واختر الباقة المناسبة.\n٢) يراجع صاحب المنصة طلبك ويتواصل معك، وهو من يعتمد الانضمام.\n٣) يقرر صاحب المنصة: فترة تجريبية بالمدة التي يحددها، أو اشتراك مدفوع مباشرة — لا توجد تجربة تلقائية.\n٤) بعد التفعيل تُجهَّز مدرستك: الفصول والمعلمون والطلاب، وتبدأ العمل اليومي من المنصة.",
        },
        {
            "title": "الاشتراك والأسعار",
            "body": "باقتان مدفوعتان: الأساسية ٤٩٩ جنيهًا شهريًا، والاحترافية ٩٩٩ جنيهًا شهريًا. لا توجد باقة مجانية ولا تسجيل ذاتي؛ الانضمام يبدأ دائمًا بطلب عرض يراجعه صاحب المنصة. الأسعار الحالية وتفاصيل كل باقة معروضة في قسم الأسعار بالصفحة الرئيسية.",
        },
        {
            "title": "الأمان وعزل البيانات",
            "body": "بيانات كل مدرسة معزولة عن غيرها، وكل مستخدم يرى فقط ما تسمح به صلاحيات دوره. روابط تفعيل الحسابات واستعادة كلمة المرور لمرة واحدة وتنتهي صلاحيتها، فلا تبقى روابط مفتوحة يمكن إعادة استخدامها.",
        },
    ]


class PlatformBranding(models.Model):
    """Singleton white-label settings controlled only by platform owner."""

    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    platform_name = models.CharField(max_length=80, default="منصة التعلم الذكية")
    logo_url = models.URLField(blank=True, default="")
    primary_color = models.CharField(max_length=7, default="#2563EB")
    accent_color = models.CharField(max_length=7, default="#7C3AED")
    secondary_color = models.CharField(max_length=7, default="#06B6D4")
    hero_image_url = models.URLField(blank=True, default="")
    hero_cta_label = models.CharField(max_length=60, default="اطلب عرضًا توضيحيًا")
    hero_secondary_label = models.CharField(max_length=60, default="جولة داخل المنصة")
    dashboard_welcome = models.CharField(max_length=120, default="مرحبًا بك في لوحة التحكم")
    dashboard_subtitle = models.CharField(max_length=240, default="إدارة مدرستك أصبحت أسهل وأذكى — كل ما تحتاجه في مكان واحد.")
    institution_title = models.CharField(max_length=140, default="مناسبة لجميع أنواع المؤسسات التعليمية")
    institution_subtitle = models.CharField(max_length=320, blank=True, default="نفس النظام المنظم، بهوية وصلاحيات تناسب حجمك وطريقة عملك.")
    institution_cards = models.JSONField(default=list, blank=True)
    benefits = models.JSONField(default=list, blank=True)
    final_cta_title = models.CharField(max_length=140, default="جاهز ترى مدرستك منظمة؟")
    final_cta_subtitle = models.CharField(max_length=320, blank=True, default="اطلب عرضًا توضيحيًا وسنراجع احتياج مؤسستك والباقة المناسبة معك.")
    final_cta_label = models.CharField(max_length=60, default="اطلب عرضًا توضيحيًا")
    footer_text = models.CharField(max_length=320, blank=True, default="منصة عربية لإدارة المدارس والمراكز التعليمية — منظمة لكل دور، من صاحب المدرسة إلى ولي الأمر.")
    social_links = models.JSONField(default=list, blank=True)
    pricing_title = models.CharField(max_length=140, default="أسعار واضحة، بدون مفاجآت")
    pricing_subtitle = models.CharField(max_length=400, blank=True, default="باقات مدفوعة للمؤسسات التعليمية — لا توجد باقة مجانية أو تسجيل ذاتي. اختر الباقة واطلب عرضًا توضيحيًا.")
    pricing_note = models.CharField(max_length=240, blank=True, default="")
    hero_eyebrow = models.CharField(max_length=80, default="منصة عربية للمدارس والمراكز التعليمية")
    hero_title = models.CharField(max_length=140, default="كل مدرستك في مكان واحد")
    hero_subtitle = models.CharField(
        max_length=320,
        default="الطلاب والمعلمون والامتحانات والحضور والرسوم والإعلانات — منظمة بوضوح لكل دور، من الإدارة إلى ولي الأمر.",
    )
    contact_email = models.EmailField(blank=True, default="oa10003000@gmail.com")
    smtp_enabled = models.BooleanField(default=False)
    smtp_host = models.CharField(max_length=255, blank=True, default="smtp.gmail.com")
    smtp_port = models.PositiveIntegerField(default=587)
    smtp_username = models.CharField(max_length=254, blank=True, default="oa10003000@gmail.com")
    smtp_from_email = models.EmailField(blank=True, default="oa10003000@gmail.com")
    smtp_use_tls = models.BooleanField(default=True)
    smtp_password_encrypted = models.TextField(blank=True, default="", editable=False)
    contact_phone = models.CharField(max_length=30, blank=True, default="")
    announcements = models.JSONField(default=default_announcements, blank=True)
    # Public /about page copy (white-label editable by platform owner).
    about_title = models.CharField(
        max_length=140, default="منصة عربية صُممت للمدارس والمراكز التعليمية"
    )
    about_intro = models.TextField(
        blank=True,
        default=(
            "منصة تعليمية عربية تجمع إدارة المدرسة كلها في مكان واحد: الطلاب والمعلمون "
            "والجدول والحضور والامتحانات والرسوم والإعلانات — منظمة بوضوح لكل دور، "
            "من صاحب المدرسة إلى ولي الأمر.\n\n"
            "صُممت لتكون بسيطة على الجوال أولًا: الطالب يدخل بكود طالب، والمعلم وولي "
            "الأمر برقم الجوال، فلا يحتاج أحد إلى بريد إلكتروني ليبدأ."
        ),
    )
    about_sections = models.JSONField(default=default_about_sections, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "platform_branding"

    def __str__(self):
        return self.platform_name

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj
