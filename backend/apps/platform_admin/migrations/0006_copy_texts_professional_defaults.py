from django.db import migrations, models


# Exact former defaults -> professional defaults. Only rows still carrying
# the former default verbatim are updated; owner customisations are kept.
FIELD_REPLACEMENTS = {
    "dashboard_subtitle": (
        "إدارة مدرستك أصبحت أسهل وأذكى — كل ما تحتاجه في مكان واحد.",
        "متابعة مؤسستك اليومية من لوحة واحدة واضحة.",
    ),
    "institution_title": (
        "مناسبة لجميع أنواع المؤسسات التعليمية",
        "للمدارس والمراكز والمؤسسات التعليمية",
    ),
    "institution_subtitle": (
        "نفس النظام المنظم، بهوية وصلاحيات تناسب حجمك وطريقة عملك.",
        "نظام واحد منظم، بهوية وصلاحيات تناسب حجم مؤسستك وطريقة عملها.",
    ),
    "final_cta_title": (
        "جاهز ترى مدرستك منظمة؟",
        "هل تريد رؤية المنصة على بيانات مؤسستك؟",
    ),
    "final_cta_subtitle": (
        "اطلب عرضًا توضيحيًا وسنراجع احتياج مؤسستك والباقة المناسبة معك.",
        "اطلب عرضًا توضيحيًا، وسيراجع صاحب المنصة احتياج مؤسستك والباقة المناسبة قبل أي التزام.",
    ),
    "pricing_title": ("أسعار واضحة، بدون مفاجآت", "باقات وأسعار واضحة"),
}

CARD_REPLACEMENTS = {
    ("المدارس", "إدارة متكاملة لمدرستك"): ("المدارس", "إدارة الطلاب والمعلمين والجدول والحضور والرسوم"),
    ("المراكز التعليمية", "متابعة دقيقة لمركزك"): ("المراكز التعليمية", "فصول ومجموعات وحضور وامتحانات ورسوم"),
    ("معاهد التدريب", "جداول وحضور ونتائج"): ("معاهد التدريب", "جداول وحضور ونتائج منظمة لكل مجموعة"),
    ("الأكاديميات", "تجربة طالب وولي أمر واضحة"): ("الأكاديميات", "تجربة واضحة للطالب وولي الأمر"),
    ("أداء سريع", "واجهة خفيفة على الجوال"): ("يعمل على الجوال والحاسوب", "واجهة عربية متجاوبة ويمكن تثبيتها كتطبيق ويب"),
    ("من أي جهاز", "متصفح أو تطبيق مثبت"): ("دخول دون بريد إجباري", "كود للطالب ورقم جوال للمعلم وولي الأمر"),
    ("أمان وصلاحيات", "عزل كل مدرسة عن غيرها"): ("عزل البيانات والصلاحيات", "بيانات كل مؤسسة معزولة والوصول بحسب الدور"),
    ("بدء منظم", "مراجعة وتفعيل بمتابعة"): ("بدء بمراجعة واعتماد", "طلب عرض ومراجعة قبل تفعيل المؤسسة"),
}

OLD_PRICING_BODY = (
    "باقتان مدفوعتان: الأساسية ٤٩٩ جنيهًا شهريًا، والاحترافية ٩٩٩ جنيهًا شهريًا. "
    "لا توجد باقة مجانية ولا تسجيل ذاتي؛ الانضمام يبدأ دائمًا بطلب عرض يراجعه صاحب المنصة. "
    "الأسعار الحالية وتفاصيل كل باقة معروضة في قسم الأسعار بالصفحة الرئيسية."
)
NEW_PRICING_BODY = (
    "الباقات مدفوعة، ولا توجد باقة مجانية ولا تسجيل ذاتي؛ يبدأ الانضمام دائمًا بطلب عرض "
    "يراجعه صاحب المنصة. الأسعار الحالية وحدود كل باقة ومزاياها معروضة في قسم الباقات "
    "والأسعار بالصفحة الرئيسية، لأن صاحب المنصة يستطيع تحديثها من لوحته."
)


def professionalise_defaults(apps, schema_editor):
    Branding = apps.get_model("platform_admin", "PlatformBranding")
    for row in Branding.objects.all():
        changed = []
        for field, (old, new) in FIELD_REPLACEMENTS.items():
            if getattr(row, field) == old:
                setattr(row, field, new)
                changed.append(field)
        for field in ("institution_cards", "benefits"):
            cards = getattr(row, field) or []
            updated = []
            for card in cards:
                if isinstance(card, dict):
                    pair = (card.get("title", ""), card.get("detail", ""))
                    if pair in CARD_REPLACEMENTS:
                        title, detail = CARD_REPLACEMENTS[pair]
                        card = {**card, "title": title, "detail": detail}
                updated.append(card)
            if updated != cards:
                setattr(row, field, updated)
                changed.append(field)
        sections = row.about_sections or []
        updated_sections = [
            {**section, "body": NEW_PRICING_BODY}
            if isinstance(section, dict) and section.get("body") == OLD_PRICING_BODY
            else section
            for section in sections
        ]
        if updated_sections != sections:
            row.about_sections = updated_sections
            changed.append("about_sections")
        if "فلا يحتاج أحد إلى بريد إلكتروني ليبدأ" in (row.about_intro or ""):
            row.about_intro = row.about_intro.replace(
                "فلا يحتاج أحد إلى بريد إلكتروني ليبدأ",
                "فلا يحتاج الطالب أو المعلم أو ولي الأمر إلى بريد إلكتروني لتسجيل الدخول",
            )
            changed.append("about_intro")
        if changed:
            row.save(update_fields=changed)


class Migration(migrations.Migration):
    dependencies = [("platform_admin", "0005_email_smtp_settings")]

    operations = [
        migrations.AddField(
            model_name="platformbranding",
            name="copy_texts",
            field=models.JSONField(blank=True, default=dict),
        ),
        migrations.AddField(
            model_name="platformbranding",
            name="default_currency",
            field=models.CharField(default="EGP", max_length=3),
        ),
        migrations.AddField(
            model_name="platformbranding",
            name="trial_enabled",
            field=models.BooleanField(default=True),
        ),
        migrations.AddField(
            model_name="platformbranding",
            name="trial_default_days",
            field=models.PositiveSmallIntegerField(default=15),
        ),
        migrations.AddField(
            model_name="platformbranding",
            name="trial_max_days",
            field=models.PositiveSmallIntegerField(default=365),
        ),
        migrations.AlterField(
            model_name="platformbranding",
            name="dashboard_subtitle",
            field=models.CharField(
                default="متابعة مؤسستك اليومية من لوحة واحدة واضحة.",
                max_length=240,
            ),
        ),
        migrations.AlterField(
            model_name="platformbranding",
            name="institution_title",
            field=models.CharField(
                default="للمدارس والمراكز والمؤسسات التعليمية", max_length=140
            ),
        ),
        migrations.AlterField(
            model_name="platformbranding",
            name="institution_subtitle",
            field=models.CharField(
                blank=True,
                default="نظام واحد منظم، بهوية وصلاحيات تناسب حجم مؤسستك وطريقة عملها.",
                max_length=320,
            ),
        ),
        migrations.AlterField(
            model_name="platformbranding",
            name="final_cta_title",
            field=models.CharField(
                default="هل تريد رؤية المنصة على بيانات مؤسستك؟", max_length=140
            ),
        ),
        migrations.AlterField(
            model_name="platformbranding",
            name="final_cta_subtitle",
            field=models.CharField(
                blank=True,
                default="اطلب عرضًا توضيحيًا، وسيراجع صاحب المنصة احتياج مؤسستك والباقة المناسبة قبل أي التزام.",
                max_length=320,
            ),
        ),
        migrations.AlterField(
            model_name="platformbranding",
            name="pricing_title",
            field=models.CharField(default="باقات وأسعار واضحة", max_length=140),
        ),
        migrations.AlterField(
            model_name="platformbranding",
            name="about_intro",
            field=models.TextField(
                blank=True,
                default=(
                    "منصة تعليمية عربية تجمع إدارة المدرسة كلها في مكان واحد: الطلاب والمعلمون "
                    "والجدول والحضور والامتحانات والرسوم والإعلانات — منظمة بوضوح لكل دور، "
                    "من صاحب المدرسة إلى ولي الأمر.\n\n"
                    "صُممت لتكون بسيطة على الجوال أولًا: الطالب يدخل بكود طالب، والمعلم وولي "
                    "الأمر برقم الجوال، فلا يحتاج الطالب أو المعلم أو ولي الأمر إلى بريد إلكتروني لتسجيل الدخول."
                ),
            ),
        ),
        migrations.RunPython(professionalise_defaults, migrations.RunPython.noop),
    ]
