"""Owner-editable interface copy for the public site, auth pages and dashboards.

Only the keys listed here may be stored in ``PlatformBranding.copy_texts``.
Values are plain text (never HTML), length-limited per key, and an empty
value means "use the professional default below". Legal wording, security
instructions and validation/error messages intentionally stay in code so an
edit cannot silently change their meaning.
"""

DEFAULT_COPY_TEXTS = {
    # Public navigation and footer
    "nav_about": "عن المنصة",
    "nav_tour": "جولة داخل المنصة",
    "nav_features": "المزايا",
    "nav_how": "كيف تبدأ",
    "nav_pricing": "الباقات والأسعار",
    "nav_faq": "الأسئلة الشائعة",
    "nav_login": "تسجيل الدخول",
    "nav_demo": "اطلب عرضًا توضيحيًا",
    "footer_platform_heading": "المنصة",
    "footer_legal_heading": "الدعم والوثائق القانونية",
    "footer_privacy": "سياسة الخصوصية",
    "footer_terms": "شروط الاستخدام",
    "footer_contact": "تواصل معنا",
    "footer_reset": "استعادة كلمة المرور",
    # Homepage hero and section headings
    "hero_note": "بعد إرسال طلب العرض، نراجع بيانات مؤسستك ونتواصل معك بشأن التفعيل. لا يُنشأ حساب تلقائيًا.",
    "hero_point_student": "دخول الطالب بكود خاص",
    "hero_point_staff": "دخول المعلم وولي الأمر برقم الجوال",
    "hero_point_language": "واجهة عربية من اليمين إلى اليسار",
    "dashboard_preview_eyebrow": "لوحة التحكم",
    "dashboard_preview_title": "لوحة مدرستك في نظرة واحدة",
    "dashboard_preview_subtitle": "تابع الحضور والامتحانات والرسوم والإعلانات من لوحة واحدة واضحة.",
    "roles_eyebrow": "تجربة لكل دور",
    "roles_title": "لكل دور ما يحتاجه فقط",
    "roles_subtitle": "صلاحيات وواجهات منفصلة لمالك المؤسسة والإدارة والمعلم والطالب وولي الأمر، دون بيانات لا تخص صاحب الحساب.",
    "tour_eyebrow": "جولة داخل المنصة",
    "tour_title": "ماذا يرى كل دور؟",
    "tour_subtitle": "اختر الدور لترى أهم ما يظهر له في لوحته، وحدود ما يمكنه الوصول إليه.",
    "features_eyebrow": "وحدات المنصة",
    "features_title": "من الجدول إلى النتيجة",
    "features_subtitle": "وحدات مترابطة للعمل اليومي: ينعكس تسجيل الحضور والامتحان والرسوم في لوحات الإدارة والمعلم والطالب وولي الأمر بحسب الصلاحيات.",
    "how_eyebrow": "كيف تبدأ",
    "how_title": "أربع خطوات واضحة",
    "how_subtitle": "لا توجد باقة مجانية ولا تسجيل ذاتي؛ يبدأ الانضمام بطلب عرض يراجعه صاحب المنصة قبل تفعيل المؤسسة.",
    "faq_eyebrow": "الأسئلة الشائعة",
    "faq_title": "قبل طلب العرض",
    "faq_subtitle": "إجابات واضحة عن الاشتراك وطرق تسجيل الدخول والهوية البصرية واستخدام الجوال.",
    "pricing_eyebrow": "الباقات والأسعار",
    "pricing_button": "اطلب عرضًا بهذه الباقة",
    # Homepage role cards (points are separated with |)
    "role_owner_title": "مالك المؤسسة",
    "role_owner_text": "متابعة الاشتراك والهوية البصرية والصلاحيات والتقارير من لوحة واحدة.",
    "role_owner_points": "هوية بصرية خاصة في الباقة الاحترافية|صلاحيات محددة لكل دور|متابعة الرسوم والتقارير",
    "role_staff_title": "الإدارة والمعلم",
    "role_staff_text": "إدارة الفصول والجدول والحضور وبنك الأسئلة والتصحيح من مكان واحد.",
    "role_staff_points": "تسجيل الحضور يدويًا أو برمز QR|امتحانات بمؤقّت وتسليم تلقائي|تصحيح تلقائي للأسئلة الموضوعية ومراجعة للمقالية",
    "role_student_title": "الطالب",
    "role_student_text": "يسجّل الدخول بكود الطالب وكلمة المرور، دون الحاجة إلى بريد إلكتروني، ويرى جدوله وواجباته ونتائجه المنشورة.",
    "role_student_points": "دخول بكود الطالب|الجدول والحضور والواجبات|النتائج بعد التصحيح والنشر",
    "role_parent_title": "ولي الأمر",
    "role_parent_text": "يسجّل الدخول برقم الجوال ويتابع أبناءه المرتبطين بحسابه: الحضور والنتائج المنشورة والرسوم والإعلانات وأعذار الغياب.",
    "role_parent_points": "دخول برقم الجوال|إعلانات موجهة لأولياء الأمور|تقديم أعذار الغياب ومتابعتها",
    # Homepage modules
    "module_exams_title": "الامتحانات وبنك الأسئلة",
    "module_exams_text": "أسئلة اختيار من متعدد وصح/خطأ وإجابة قصيرة ومقالية، مع مؤقّت وتسليم تلقائي ومراجعة قبل النشر.",
    "module_attendance_title": "الحضور والجدول",
    "module_attendance_text": "جلسات حضور وتسجيل برمز QR وجدول أسبوعي لكل فصل ومعلم وطالب.",
    "module_fees_title": "الرسوم",
    "module_fees_text": "مطالبات وفواتير ودفعات جزئية ومتأخرات، مع عرض واضح للمستحق على ولي الأمر.",
    "module_messages_title": "الإعلانات والرسائل",
    "module_messages_text": "إعلانات موجهة للمدرسة أو فصل أو أولياء الأمور، مع إشعارات داخل المنصة وحالة قراءة.",
    "module_reports_title": "التقارير والدرجات",
    "module_reports_text": "دفتر درجات ونسب حضور ومتوسطات تساعد الإدارة على متابعة الأداء واتخاذ القرار.",
    "module_security_title": "عزل البيانات والصلاحيات",
    "module_security_text": "بيانات كل مؤسسة معزولة عن غيرها، والوصول محكوم بصلاحيات الدور، وروابط التفعيل والاستعادة لمرة واحدة.",
    # Homepage day journey
    "journey_1_time": "بداية اليوم",
    "journey_1_title": "الإدارة تراجع اليوم",
    "journey_1_text": "الحضور والغياب والجدول وتنبيهات اليوم من لوحة واحدة.",
    "journey_2_time": "أثناء الحصة",
    "journey_2_title": "المعلم يسجّل ويتابع",
    "journey_2_text": "يسجّل الحضور وينشر الواجب ليظهر للطلاب في حساباتهم.",
    "journey_3_time": "وقت الامتحان",
    "journey_3_title": "الطالب يؤدي الامتحان",
    "journey_3_text": "يدخل بكوده، ويعمل المؤقّت على التسليم التلقائي عند انتهاء الوقت، وتُصحح الأسئلة الموضوعية تلقائيًا.",
    "journey_4_time": "نهاية اليوم",
    "journey_4_title": "ولي الأمر يتابع",
    "journey_4_text": "يرى حضور ابنه ونتيجته المنشورة والمبلغ المستحق من حسابه.",
    # Homepage onboarding steps
    "step_1_title": "اطلب عرضًا توضيحيًا",
    "step_1_text": "اختر الباقة المناسبة وأرسل بيانات مؤسستك.",
    "step_2_title": "المراجعة والاعتماد",
    "step_2_text": "يراجع صاحب المنصة الطلب ويعتمد الاشتراك أو الفترة التجريبية التي يقررها.",
    "step_3_title": "إعداد المؤسسة",
    "step_3_text": "تُجهَّز الفصول والمعلمون والطلاب، مع كود لكل طالب ودخول برقم الجوال للمعلم وولي الأمر.",
    "step_4_title": "بدء العمل اليومي",
    "step_4_text": "إدارة الجدول والحضور والامتحانات والرسوم والإعلانات من مكان واحد.",
    # Homepage FAQ
    "faq_1_q": "هل توجد باقة مجانية أو تسجيل ذاتي؟",
    "faq_1_a": "لا. الباقات مدفوعة، ويبدأ الانضمام بطلب عرض توضيحي يراجعه صاحب المنصة، وهو من يقرر منح أي فترة تجريبية ومدتها.",
    "faq_2_q": "هل يحتاج الطالب إلى بريد إلكتروني؟",
    "faq_2_a": "لا. يدخل الطالب بكود الطالب وكلمة المرور، ويدخل المعلم وولي الأمر برقم الجوال وكلمة المرور، مع إمكانية استخدام البريد الإلكتروني إن كان مسجلًا في الحساب.",
    "faq_3_q": "هل تستطيع المؤسسة استخدام اسمها وشعارها وألوانها؟",
    "faq_3_a": "نعم، تتوفر الهوية البصرية المخصصة في الباقة الاحترافية، وتشمل الاسم والشعار والألوان في اللوحة والصفحة العامة للمؤسسة.",
    "faq_4_q": "هل تعمل المنصة على الجوال؟",
    "faq_4_a": "نعم. الواجهة عربية ومتجاوبة مع الجوال، ويمكن تثبيتها على الشاشة الرئيسية كتطبيق ويب عندما يدعم المتصفح ذلك.",
    "faq_5_q": "كيف تُصحح الامتحانات؟",
    "faq_5_a": "تُصحح الأسئلة الموضوعية تلقائيًا، ويراجع المعلم الأسئلة المقالية. تظهر النتيجة للطالب وولي الأمر بعد اكتمال التصحيح والنشر وفق إعدادات الامتحان.",
    # About page (main sections themselves stay in about_sections)
    "about_pricing_button": "عرض الباقات والأسعار",
    "about_roles_title": "تجربة مصممة لكل دور",
    "about_roles_subtitle": "يدخل كل مستخدم بالوسيلة المناسبة لدوره ويرى ما يحتاجه فقط، دون بريد إلكتروني إجباري ودون بيانات لا تخصه.",
    "about_details_title": "تفاصيل المنصة",
    # Auth pages
    "auth_login_panel_title": "مرحبًا بعودتك",
    "auth_login_panel_subtitle": "الجدول والحضور والامتحانات والرسوم والإعلانات، في لوحة مخصصة لدورك.",
    "auth_login_title": "تسجيل الدخول",
    "auth_login_subtitle": "أدخل بيانات حسابك للوصول إلى لوحتك: البريد الإلكتروني أو رقم الجوال، وللطلاب كود الطالب الذي استلموه من المؤسسة.",
    "auth_login_button": "تسجيل الدخول",
    "auth_no_account": "ليست لديك مؤسسة مسجلة؟",
    "auth_forgot_panel_title": "استعادة الوصول إلى حسابك",
    "auth_forgot_panel_subtitle": "رابط الاستعادة لمرة واحدة وصالح لمدة ساعة. إن لم يكن لحسابك بريد إلكتروني مسجل، اطلب الرابط من إدارة مؤسستك.",
    "auth_forgot_title": "نسيت كلمة المرور؟",
    "auth_forgot_button": "إرسال رابط الاستعادة",
    "auth_reset_panel_title": "تعيين كلمة مرور جديدة",
    "auth_reset_panel_subtitle": "اختر كلمة مرور قوية وفريدة لا تستخدمها في حساب آخر.",
    "auth_reset_title": "كلمة مرور جديدة",
    "auth_reset_button": "تحديث كلمة المرور",
    "auth_activate_title": "تفعيل حسابك",
    "auth_activate_button": "تفعيل الحساب",
    "auth_twofa_title": "التحقق بخطوتين",
    "auth_twofa_subtitle": "أدخل رمز تطبيق المصادقة أو أحد رموز الاسترداد التي حفظتها عند الإعداد.",
    "auth_twofa_button": "تحقق ومتابعة",
    # Demo request
    "demo_panel_title": "عرض توضيحي لمؤسستك",
    "demo_panel_subtitle": "أرسل بيانات مؤسستك، وسيراجع صاحب المنصة الطلب ثم يتواصل معك بشأن العرض والباقة المناسبة.",
    "demo_title": "طلب عرض توضيحي",
    "demo_subtitle": "املأ البيانات التالية لمراجعة طلبك. لا يُنشأ حساب ولا يبدأ اشتراك تلقائيًا عند إرسال النموذج.",
    "demo_button": "إرسال طلب العرض",
    "demo_success_title": "تم استلام طلبك",
    "demo_success_text": "وصل طلبك إلى صاحب المنصة لمراجعته. سيتواصل معك بعد المراجعة بشأن العرض التوضيحي والخطوات التالية. لم يُنشأ حساب لمؤسستك بعد.",
    # School admissions and public school page
    "apply_title": "طلب التحاق",
    "apply_subtitle": "املأ بيانات الطالب وولي الأمر والصف المطلوب، وستتواصل معك إدارة المؤسسة بعد مراجعة الطلب.",
    "apply_button": "إرسال طلب الالتحاق",
    "apply_success_title": "تم استلام طلب الالتحاق",
    "public_school_apply_button": "قدّم طلب التحاق",
    "public_school_login_button": "تسجيل دخول الطلاب والمعلمين وأولياء الأمور",
    "public_school_intro": "إن كنت جديدًا على المؤسسة، ابدأ بطلب الالتحاق واحتفظ برقم المتابعة لمعرفة حالة الطلب.",
    # Dashboards
    "dashboard_greeting": "مرحبًا",
    "dashboard_teacher_subtitle": "حصصك وفصولك والتصحيح المطلوب منك",
    "dashboard_student_subtitle": "جدولك وواجباتك وامتحاناتك القادمة ونتائجك المنشورة",
    "dashboard_parent_subtitle": "متابعة أبنائك المرتبطين بحسابك",
    "dashboard_loading_subtitle": "جارٍ تجهيز لوحتك…",
}


def copy_text_max_length(key: str) -> int:
    if key.endswith(("_button", "_label")) or key.startswith("nav_"):
        return 60
    if key.endswith(("_title", "_q", "_eyebrow", "_heading", "_time", "_greeting")):
        return 140
    if key.endswith("_points"):
        return 320
    return 500

# Deployment trigger: run pending migration once.
