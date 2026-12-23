"use client";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "./client";

export type CopyTextKey =
  | "nav_about"
  | "nav_tour"
  | "nav_features"
  | "nav_how"
  | "nav_pricing"
  | "nav_faq"
  | "nav_login"
  | "nav_demo"
  | "footer_platform_heading"
  | "footer_legal_heading"
  | "footer_privacy"
  | "footer_terms"
  | "footer_contact"
  | "footer_reset"
  | "hero_note"
  | "hero_point_student"
  | "hero_point_staff"
  | "hero_point_language"
  | "dashboard_preview_eyebrow"
  | "dashboard_preview_title"
  | "dashboard_preview_subtitle"
  | "roles_eyebrow"
  | "roles_title"
  | "roles_subtitle"
  | "tour_eyebrow"
  | "tour_title"
  | "tour_subtitle"
  | "features_eyebrow"
  | "features_title"
  | "features_subtitle"
  | "how_eyebrow"
  | "how_title"
  | "how_subtitle"
  | "faq_eyebrow"
  | "faq_title"
  | "faq_subtitle"
  | "pricing_eyebrow"
  | "pricing_button"
  | "role_owner_title"
  | "role_owner_text"
  | "role_owner_points"
  | "role_staff_title"
  | "role_staff_text"
  | "role_staff_points"
  | "role_student_title"
  | "role_student_text"
  | "role_student_points"
  | "role_parent_title"
  | "role_parent_text"
  | "role_parent_points"
  | "module_exams_title"
  | "module_exams_text"
  | "module_attendance_title"
  | "module_attendance_text"
  | "module_fees_title"
  | "module_fees_text"
  | "module_messages_title"
  | "module_messages_text"
  | "module_reports_title"
  | "module_reports_text"
  | "module_security_title"
  | "module_security_text"
  | "journey_1_time"
  | "journey_1_title"
  | "journey_1_text"
  | "journey_2_time"
  | "journey_2_title"
  | "journey_2_text"
  | "journey_3_time"
  | "journey_3_title"
  | "journey_3_text"
  | "journey_4_time"
  | "journey_4_title"
  | "journey_4_text"
  | "step_1_title"
  | "step_1_text"
  | "step_2_title"
  | "step_2_text"
  | "step_3_title"
  | "step_3_text"
  | "step_4_title"
  | "step_4_text"
  | "faq_1_q"
  | "faq_1_a"
  | "faq_2_q"
  | "faq_2_a"
  | "faq_3_q"
  | "faq_3_a"
  | "faq_4_q"
  | "faq_4_a"
  | "faq_5_q"
  | "faq_5_a"
  | "about_pricing_button"
  | "about_roles_title"
  | "about_roles_subtitle"
  | "about_details_title"
  | "auth_login_panel_title"
  | "auth_login_panel_subtitle"
  | "auth_login_title"
  | "auth_login_subtitle"
  | "auth_login_button"
  | "auth_no_account"
  | "auth_forgot_panel_title"
  | "auth_forgot_panel_subtitle"
  | "auth_forgot_title"
  | "auth_forgot_button"
  | "auth_reset_panel_title"
  | "auth_reset_panel_subtitle"
  | "auth_reset_title"
  | "auth_reset_button"
  | "auth_activate_title"
  | "auth_activate_button"
  | "auth_twofa_title"
  | "auth_twofa_subtitle"
  | "auth_twofa_button"
  | "demo_panel_title"
  | "demo_panel_subtitle"
  | "demo_title"
  | "demo_subtitle"
  | "demo_button"
  | "demo_success_title"
  | "demo_success_text"
  | "apply_title"
  | "apply_subtitle"
  | "apply_button"
  | "apply_success_title"
  | "public_school_apply_button"
  | "public_school_login_button"
  | "public_school_intro"
  | "dashboard_greeting"
  | "dashboard_teacher_subtitle"
  | "dashboard_student_subtitle"
  | "dashboard_parent_subtitle"
  | "dashboard_loading_subtitle"
  | "dashboard_admin_attention_title"
  | "dashboard_admin_recent_exams_title"
  | "dashboard_admin_recent_students_title"
  | "dashboard_teacher_pending_title"
  | "dashboard_teacher_open_sessions_title"
  | "dashboard_teacher_absences_title"
  | "dashboard_teacher_followup_title"
  | "dashboard_teacher_recent_exams_title"
  | "dashboard_student_attendance_title"
  | "dashboard_student_followup_title"
  | "dashboard_student_upcoming_title"
  | "dashboard_student_results_title"
  | "dashboard_parent_notifications_title"
  | "dashboard_parent_empty_title"
  | "dashboard_parent_empty_text"
  | "dashboard_onboarding_title"
  | "dashboard_onboarding_text"
  | "platform_dashboard_title"
  | "platform_dashboard_subtitle"
  | "platform_demo_inbox_title"
  | "platform_exam_activity_title"
  | "platform_tenants_title"
  | "platform_business_title"
  | "platform_top_tenants_title"
  | "platform_recent_tenants_title"
  | "exams_title"
  | "exams_staff_subtitle"
  | "exams_student_subtitle"
  | "exams_start_hint"
  | "homework_title"
  | "homework_staff_subtitle"
  | "homework_student_subtitle"
  | "homework_parent_subtitle"
  | "homework_create_hint"
  | "questions_title"
  | "questions_subtitle"
  | "fees_title"
  | "fees_admin_subtitle"
  | "fees_parent_subtitle"
  | "fees_student_title"
  | "fees_student_subtitle"
  | "fees_create_hint"
  | "fees_payment_hint"
  | "admissions_title"
  | "admissions_subtitle"
  | "admissions_empty_title"
  | "admissions_empty_text"
  | "apply_benefit_1_title"
  | "apply_benefit_1_text"
  | "apply_benefit_2_title"
  | "apply_benefit_2_text"
  | "apply_benefit_3_title"
  | "apply_benefit_3_text"
  | "attendance_title"
  | "attendance_subtitle"
  | "timetable_title"
  | "timetable_subtitle"
  | "timetable_create_hint"
  | "content_title"
  | "content_staff_subtitle"
  | "content_reader_subtitle"
  | "messages_title"
  | "messages_student_subtitle"
  | "messages_staff_subtitle"
  | "messages_announcement_hint"
  | "notifications_title"
  | "notifications_subtitle"
  | "users_team_title"
  | "users_team_subtitle"
  | "users_students_title"
  | "users_students_subtitle"
  | "structure_stages_title"
  | "structure_stages_subtitle"
  | "structure_grades_title"
  | "structure_grades_subtitle"
  | "structure_groups_title"
  | "structure_groups_subtitle"
  | "structure_subjects_title"
  | "structure_subjects_subtitle"
  | "structure_courses_title"
  | "structure_courses_subtitle"
  | "structure_years_title"
  | "structure_years_subtitle"
  | "structure_terms_title"
  | "structure_terms_subtitle"
  | "settings_title"
  | "settings_subtitle"
  | "settings_data_title"
  | "settings_data_subtitle"
  | "platform_tenants_page_title"
  | "platform_tenants_page_subtitle"
  | "platform_users_title"
  | "platform_users_subtitle"
  | "platform_billing_title"
  | "platform_billing_subtitle"
  | "platform_audit_title"
  | "platform_audit_subtitle"
  | "platform_demo_title"
  | "platform_demo_subtitle"
  | "platform_settings_title"
  | "platform_settings_subtitle";
export type CopyTexts = Record<CopyTextKey, string>;

export interface PlatformBranding {
  platform_name: string; logo_url: string; primary_color: string; accent_color: string; secondary_color: string;
  hero_image_url: string; dashboard_image_url: string; carousel_slides: { image_url: string; title: string; subtitle: string }[]; carousel_autoplay: boolean; carousel_interval_seconds: number; carousel_transition_ms: number; hero_cta_label: string; hero_secondary_label: string;
  dashboard_welcome: string; dashboard_subtitle: string;
  institution_title: string; institution_subtitle: string;
  institution_cards: { title: string; detail: string }[]; benefits: { title: string; detail: string }[];
  final_cta_title: string; final_cta_subtitle: string; final_cta_label: string;
  footer_text: string; social_links: { title: string; detail: string }[];
  pricing_title: string; pricing_subtitle: string; pricing_note: string;
  hero_eyebrow: string; hero_title: string; hero_subtitle: string;
  contact_email: string; contact_phone: string;
  announcements: { title: string; detail: string }[];
  about_title: string; about_intro: string;
  about_sections: { title: string; body: string }[];
  copy_texts: CopyTexts;
  default_currency: string;
  trial_enabled: boolean;
  trial_default_days: number;
  trial_max_days: number;
}
/** Professional defaults; owner edits in copy_texts override these. */
export const DEFAULT_COPY_TEXTS: CopyTexts = {
  nav_about: "عن المنصة",
  nav_tour: "جولة داخل المنصة",
  nav_features: "المزايا",
  nav_how: "كيف تبدأ",
  nav_pricing: "الباقات والأسعار",
  nav_faq: "الأسئلة الشائعة",
  nav_login: "تسجيل الدخول",
  nav_demo: "اطلب عرضًا توضيحيًا",
  footer_platform_heading: "المنصة",
  footer_legal_heading: "الدعم والوثائق القانونية",
  footer_privacy: "سياسة الخصوصية",
  footer_terms: "شروط الاستخدام",
  footer_contact: "تواصل معنا",
  footer_reset: "استعادة كلمة المرور",
  hero_note: "بعد إرسال طلب العرض، نراجع بيانات مؤسستك ونتواصل معك بشأن التفعيل. لا يُنشأ حساب تلقائيًا.",
  hero_point_student: "دخول الطالب بكود خاص",
  hero_point_staff: "دخول المعلم وولي الأمر برقم الجوال",
  hero_point_language: "واجهة عربية من اليمين إلى اليسار",
  dashboard_preview_eyebrow: "لوحة التحكم",
  dashboard_preview_title: "لوحة مدرستك في نظرة واحدة",
  dashboard_preview_subtitle: "تابع الحضور والامتحانات والرسوم والإعلانات من لوحة واحدة واضحة.",
  roles_eyebrow: "تجربة لكل دور",
  roles_title: "لكل دور ما يحتاجه فقط",
  roles_subtitle: "صلاحيات وواجهات منفصلة لمالك المؤسسة والإدارة والمعلم والطالب وولي الأمر، دون بيانات لا تخص صاحب الحساب.",
  tour_eyebrow: "جولة داخل المنصة",
  tour_title: "ماذا يرى كل دور؟",
  tour_subtitle: "اختر الدور لترى أهم ما يظهر له في لوحته، وحدود ما يمكنه الوصول إليه.",
  features_eyebrow: "وحدات المنصة",
  features_title: "من الجدول إلى النتيجة",
  features_subtitle: "وحدات مترابطة للعمل اليومي: ينعكس تسجيل الحضور والامتحان والرسوم في لوحات الإدارة والمعلم والطالب وولي الأمر بحسب الصلاحيات.",
  how_eyebrow: "كيف تبدأ",
  how_title: "أربع خطوات واضحة",
  how_subtitle: "لا توجد باقة مجانية ولا تسجيل ذاتي؛ يبدأ الانضمام بطلب عرض يراجعه صاحب المنصة قبل تفعيل المؤسسة.",
  faq_eyebrow: "الأسئلة الشائعة",
  faq_title: "قبل طلب العرض",
  faq_subtitle: "إجابات واضحة عن الاشتراك وطرق تسجيل الدخول والهوية البصرية واستخدام الجوال.",
  pricing_eyebrow: "الباقات والأسعار",
  pricing_button: "اطلب عرضًا بهذه الباقة",
  role_owner_title: "مالك المؤسسة",
  role_owner_text: "متابعة الاشتراك والهوية البصرية والصلاحيات والتقارير من لوحة واحدة.",
  role_owner_points: "هوية بصرية خاصة في الباقة الاحترافية|صلاحيات محددة لكل دور|متابعة الرسوم والتقارير",
  role_staff_title: "الإدارة والمعلم",
  role_staff_text: "إدارة الفصول والجدول والحضور وبنك الأسئلة والتصحيح من مكان واحد.",
  role_staff_points: "تسجيل الحضور يدويًا أو برمز QR|امتحانات بمؤقّت وتسليم تلقائي|تصحيح تلقائي للأسئلة الموضوعية ومراجعة للمقالية",
  role_student_title: "الطالب",
  role_student_text: "يسجّل الدخول بكود الطالب وكلمة المرور، دون الحاجة إلى بريد إلكتروني، ويرى جدوله وواجباته ونتائجه المنشورة.",
  role_student_points: "دخول بكود الطالب|الجدول والحضور والواجبات|النتائج بعد التصحيح والنشر",
  role_parent_title: "ولي الأمر",
  role_parent_text: "يسجّل الدخول برقم الجوال ويتابع أبناءه المرتبطين بحسابه: الحضور والنتائج المنشورة والرسوم والإعلانات وأعذار الغياب.",
  role_parent_points: "دخول برقم الجوال|إعلانات موجهة لأولياء الأمور|تقديم أعذار الغياب ومتابعتها",
  module_exams_title: "الامتحانات وبنك الأسئلة",
  module_exams_text: "أسئلة اختيار من متعدد وصح/خطأ وإجابة قصيرة ومقالية، مع مؤقّت وتسليم تلقائي ومراجعة قبل النشر.",
  module_attendance_title: "الحضور والجدول",
  module_attendance_text: "جلسات حضور وتسجيل برمز QR وجدول أسبوعي لكل فصل ومعلم وطالب.",
  module_fees_title: "الرسوم",
  module_fees_text: "مطالبات وفواتير ودفعات جزئية ومتأخرات، مع عرض واضح للمستحق على ولي الأمر.",
  module_messages_title: "الإعلانات والرسائل",
  module_messages_text: "إعلانات موجهة للمدرسة أو فصل أو أولياء الأمور، مع إشعارات داخل المنصة وحالة قراءة.",
  module_reports_title: "التقارير والدرجات",
  module_reports_text: "دفتر درجات ونسب حضور ومتوسطات تساعد الإدارة على متابعة الأداء واتخاذ القرار.",
  module_security_title: "عزل البيانات والصلاحيات",
  module_security_text: "بيانات كل مؤسسة معزولة عن غيرها، والوصول محكوم بصلاحيات الدور، وروابط التفعيل والاستعادة لمرة واحدة.",
  journey_1_time: "بداية اليوم",
  journey_1_title: "الإدارة تراجع اليوم",
  journey_1_text: "الحضور والغياب والجدول وتنبيهات اليوم من لوحة واحدة.",
  journey_2_time: "أثناء الحصة",
  journey_2_title: "المعلم يسجّل ويتابع",
  journey_2_text: "يسجّل الحضور وينشر الواجب ليظهر للطلاب في حساباتهم.",
  journey_3_time: "وقت الامتحان",
  journey_3_title: "الطالب يؤدي الامتحان",
  journey_3_text: "يدخل بكوده، ويعمل المؤقّت على التسليم التلقائي عند انتهاء الوقت، وتُصحح الأسئلة الموضوعية تلقائيًا.",
  journey_4_time: "نهاية اليوم",
  journey_4_title: "ولي الأمر يتابع",
  journey_4_text: "يرى حضور ابنه ونتيجته المنشورة والمبلغ المستحق من حسابه.",
  step_1_title: "اطلب عرضًا توضيحيًا",
  step_1_text: "اختر الباقة المناسبة وأرسل بيانات مؤسستك.",
  step_2_title: "المراجعة والاعتماد",
  step_2_text: "يراجع صاحب المنصة الطلب ويعتمد الاشتراك أو الفترة التجريبية التي يقررها.",
  step_3_title: "إعداد المؤسسة",
  step_3_text: "تُجهَّز الفصول والمعلمون والطلاب، مع كود لكل طالب ودخول برقم الجوال للمعلم وولي الأمر.",
  step_4_title: "بدء العمل اليومي",
  step_4_text: "إدارة الجدول والحضور والامتحانات والرسوم والإعلانات من مكان واحد.",
  faq_1_q: "هل توجد باقة مجانية أو تسجيل ذاتي؟",
  faq_1_a: "لا. الباقات مدفوعة، ويبدأ الانضمام بطلب عرض توضيحي يراجعه صاحب المنصة، وهو من يقرر منح أي فترة تجريبية ومدتها.",
  faq_2_q: "هل يحتاج الطالب إلى بريد إلكتروني؟",
  faq_2_a: "لا. يدخل الطالب بكود الطالب وكلمة المرور، ويدخل المعلم وولي الأمر برقم الجوال وكلمة المرور، مع إمكانية استخدام البريد الإلكتروني إن كان مسجلًا في الحساب.",
  faq_3_q: "هل تستطيع المؤسسة استخدام اسمها وشعارها وألوانها؟",
  faq_3_a: "نعم، تتوفر الهوية البصرية المخصصة في الباقة الاحترافية، وتشمل الاسم والشعار والألوان في اللوحة والصفحة العامة للمؤسسة.",
  faq_4_q: "هل تعمل المنصة على الجوال؟",
  faq_4_a: "نعم. الواجهة عربية ومتجاوبة مع الجوال، ويمكن تثبيتها على الشاشة الرئيسية كتطبيق ويب عندما يدعم المتصفح ذلك.",
  faq_5_q: "كيف تُصحح الامتحانات؟",
  faq_5_a: "تُصحح الأسئلة الموضوعية تلقائيًا، ويراجع المعلم الأسئلة المقالية. تظهر النتيجة للطالب وولي الأمر بعد اكتمال التصحيح والنشر وفق إعدادات الامتحان.",
  about_pricing_button: "عرض الباقات والأسعار",
  about_roles_title: "تجربة مصممة لكل دور",
  about_roles_subtitle: "يدخل كل مستخدم بالوسيلة المناسبة لدوره ويرى ما يحتاجه فقط، دون بريد إلكتروني إجباري ودون بيانات لا تخصه.",
  about_details_title: "تفاصيل المنصة",
  auth_login_panel_title: "مرحبًا بعودتك",
  auth_login_panel_subtitle: "الجدول والحضور والامتحانات والرسوم والإعلانات، في لوحة مخصصة لدورك.",
  auth_login_title: "تسجيل الدخول",
  auth_login_subtitle: "أدخل بيانات حسابك للوصول إلى لوحتك: البريد الإلكتروني أو رقم الجوال، وللطلاب كود الطالب الذي استلموه من المؤسسة.",
  auth_login_button: "تسجيل الدخول",
  auth_no_account: "ليست لديك مؤسسة مسجلة؟",
  auth_forgot_panel_title: "استعادة الوصول إلى حسابك",
  auth_forgot_panel_subtitle: "رابط الاستعادة لمرة واحدة وصالح لمدة ساعة. إن لم يكن لحسابك بريد إلكتروني مسجل، اطلب الرابط من إدارة مؤسستك.",
  auth_forgot_title: "نسيت كلمة المرور؟",
  auth_forgot_button: "إرسال رابط الاستعادة",
  auth_reset_panel_title: "تعيين كلمة مرور جديدة",
  auth_reset_panel_subtitle: "اختر كلمة مرور قوية وفريدة لا تستخدمها في حساب آخر.",
  auth_reset_title: "كلمة مرور جديدة",
  auth_reset_button: "تحديث كلمة المرور",
  auth_activate_title: "تفعيل حسابك",
  auth_activate_button: "تفعيل الحساب",
  auth_twofa_title: "التحقق بخطوتين",
  auth_twofa_subtitle: "أدخل رمز تطبيق المصادقة أو أحد رموز الاسترداد التي حفظتها عند الإعداد.",
  auth_twofa_button: "تحقق ومتابعة",
  demo_panel_title: "عرض توضيحي لمؤسستك",
  demo_panel_subtitle: "أرسل بيانات مؤسستك، وسيراجع صاحب المنصة الطلب ثم يتواصل معك بشأن العرض والباقة المناسبة.",
  demo_title: "طلب عرض توضيحي",
  demo_subtitle: "املأ البيانات التالية لمراجعة طلبك. لا يُنشأ حساب ولا يبدأ اشتراك تلقائيًا عند إرسال النموذج.",
  demo_button: "إرسال طلب العرض",
  demo_success_title: "تم استلام طلبك",
  demo_success_text: "وصل طلبك إلى صاحب المنصة لمراجعته. سيتواصل معك بعد المراجعة بشأن العرض التوضيحي والخطوات التالية. لم يُنشأ حساب لمؤسستك بعد.",
  apply_title: "طلب التحاق",
  apply_subtitle: "املأ بيانات الطالب وولي الأمر والصف المطلوب، وستتواصل معك إدارة المؤسسة بعد مراجعة الطلب.",
  apply_button: "إرسال طلب الالتحاق",
  apply_success_title: "تم استلام طلب الالتحاق",
  public_school_apply_button: "قدّم طلب التحاق",
  public_school_login_button: "تسجيل دخول الطلاب والمعلمين وأولياء الأمور",
  public_school_intro: "إن كنت جديدًا على المؤسسة، ابدأ بطلب الالتحاق واحتفظ برقم المتابعة لمعرفة حالة الطلب.",
  dashboard_greeting: "مرحبًا",
  dashboard_teacher_subtitle: "حصصك وفصولك والتصحيح المطلوب منك",
  dashboard_student_subtitle: "جدولك وواجباتك وامتحاناتك القادمة ونتائجك المنشورة",
  dashboard_parent_subtitle: "متابعة أبنائك المرتبطين بحسابك",
  dashboard_loading_subtitle: "جارٍ تجهيز لوحتك…",
  dashboard_admin_attention_title: "مؤشرات تحتاج متابعة",
  dashboard_admin_recent_exams_title: "أحدث الامتحانات",
  dashboard_admin_recent_students_title: "أحدث التسجيلات",
  dashboard_teacher_pending_title: "محاولات بانتظار التصحيح",
  dashboard_teacher_open_sessions_title: "حصص مفتوحة الآن",
  dashboard_teacher_absences_title: "غيابات اليوم المسجلة",
  dashboard_teacher_followup_title: "طلاب يحتاجون متابعة",
  dashboard_teacher_recent_exams_title: "امتحاناتي الأخيرة",
  dashboard_student_attendance_title: "سجل حضوري",
  dashboard_student_followup_title: "اقتراحات تساعدك على التقدم",
  dashboard_student_upcoming_title: "الامتحانات القادمة الأخرى",
  dashboard_student_results_title: "أحدث نتائجي",
  dashboard_parent_notifications_title: "أحدث الإشعارات",
  dashboard_parent_empty_title: "لم يتم ربط أي طالب بحسابك بعد",
  dashboard_parent_empty_text: "تواصل مع إدارة المؤسسة لربط حسابك بأبنائك.",
  dashboard_onboarding_title: "من أين تبدأ؟",
  dashboard_onboarding_text: "ثلاث خطوات تختصر عليك أول يوم. علّم على ما أنجزته، ويمكنك إخفاء الدليل في أي وقت.",
  platform_dashboard_title: "لوحة إدارة المنصة",
  platform_dashboard_subtitle: "متابعة المؤسسات وطلبات العرض ونشاط الامتحانات ومؤشرات الأعمال.",
  platform_demo_inbox_title: "طلبات عرض جديدة بانتظار مراجعتك",
  platform_exam_activity_title: "نشاط الامتحانات",
  platform_tenants_title: "المؤسسات",
  platform_business_title: "مؤشرات الأعمال",
  platform_top_tenants_title: "أكثر المؤسسات نشاطًا في الامتحانات",
  platform_recent_tenants_title: "أحدث المؤسسات",
  exams_title: "الامتحانات",
  exams_staff_subtitle: "إنشاء الامتحانات ومتابعة النتائج والتصحيح بحسب صلاحياتك.",
  exams_student_subtitle: "امتحاناتك المتاحة ومواعيدها وعدد محاولاتك.",
  exams_start_hint: "راجع المدة وعدد المحاولات قبل البدء؛ يبدأ المؤقّت عند تأكيد البدء.",
  homework_title: "الواجبات المنزلية",
  homework_staff_subtitle: "أنشئ واجبًا لمجموعاتك، وتابع التسليم، وصحّح مع تعليق واضح.",
  homework_student_subtitle: "واجباتك ومواعيدها وحالة تسليمك ودرجاتك.",
  homework_parent_subtitle: "واجبات أبنائك المرتبطين بحسابك وحالة تسليمهم ودرجاتهم.",
  homework_create_hint: "بعد نشر الواجب يظهر لطلاب المجموعة المختارة وأولياء أمورهم، ويصلهم إشعار داخل المنصة، ثم تتابع التسليم والتصحيح من هذه الصفحة.",
  questions_title: "بنك الأسئلة",
  questions_subtitle: "أسئلة معتمدة جاهزة للاستخدام في الامتحانات، وأسئلة بانتظار المراجعة قبل اعتمادها.",
  fees_title: "الرسوم الدراسية",
  fees_admin_subtitle: "تسجيل المطالبات والمدفوعات ومتابعة الأرصدة المتأخرة. تُسجَّل المدفوعات هنا بعد سدادها لدى المؤسسة؛ لا يتم خصم مبلغ إلكترونيًا من هذه الصفحة.",
  fees_parent_subtitle: "رسوم الأبناء المرتبطين بحسابك، مع فاتورة كل مطالبة وطريقة سدادها لدى إدارة المؤسسة.",
  fees_student_title: "رسومي الدراسية",
  fees_student_subtitle: "المطالبات المسجلة عليك وحالتها وفواتيرها.",
  fees_create_hint: "بعد تسجيل المطالبة ستظهر في قائمة الرسوم وفي حساب الطالب وولي أمره مع فاتورتها، لمتابعة السداد لدى إدارة المؤسسة. لا يتم خصم أي مبلغ إلكترونيًا من هنا.",
  fees_payment_hint: "لا يوجد دفع إلكتروني داخل المنصة حاليًا. سدّد المبلغ المتبقي لدى إدارة المؤسسة نقدًا أو بتحويل بنكي، واذكر رقم الفاتورة واسم الطالب؛ وسيظهر إيصال الدفع هنا بعد تسجيله.",
  admissions_title: "طلبات الالتحاق",
  admissions_subtitle: "طلبات الالتحاق الواردة من صفحة المؤسسة العامة. راجع الطلب وحدّد حالته، ثم حوّل المقبول إلى سجل طالب وولي أمر مرتبط دون إعادة إدخال البيانات.",
  admissions_empty_title: "لا توجد طلبات التحاق بعد",
  admissions_empty_text: "شارك رابط التقديم العام لمؤسستك، وستظهر الطلبات الجديدة هنا لمراجعتها.",
  apply_benefit_1_title: "طلب واحد واضح",
  apply_benefit_1_text: "بيانات الطالب وولي الأمر والصف المطلوب في نموذج واحد تراجعه إدارة المؤسسة.",
  apply_benefit_2_title: "رقم متابعة",
  apply_benefit_2_text: "يظهر رقم المتابعة بعد إرسال الطلب، وتستخدمه مع رقم هاتف ولي الأمر لمعرفة الحالة.",
  apply_benefit_3_title: "تواصل من الإدارة",
  apply_benefit_3_text: "تراجع إدارة المؤسسة الطلب وتتواصل معك بشأن الخطوات التالية أو أي بيانات مطلوبة.",
  attendance_title: "الحضور والغياب",
  attendance_subtitle: "جلسات الحضور لمجموعاتك: ابدأ حصة، وسجّل الحضور برمز QR أو يدويًا، ثم أغلق الجلسة لتصل تنبيهات الغياب إلى أولياء الأمور.",
  timetable_title: "جدول الحصص",
  timetable_subtitle: "الجدول الأسبوعي للمجموعات والمعلمين. يمنع النظام تعارض المعلم أو المجموعة أو القاعة في الوقت نفسه.",
  timetable_create_hint: "بعد إضافة الحصة ستظهر في الجدول الأسبوعي للمجموعة والمعلم والطلاب وأولياء الأمور، وسيمنع النظام أي تعارض في الوقت أو القاعة.",
  content_title: "المكتبة التعليمية",
  content_staff_subtitle: "ابحث عن الملفات والنصوص والروابط، وأضف مادة عامة أو اربطها بصف أو مقرر أو درس.",
  content_reader_subtitle: "المواد التعليمية المنشورة المتاحة لك بحسب صفك ومجموعتك.",
  messages_title: "الرسائل والإعلانات",
  messages_student_subtitle: "الإعلانات الموجهة إليك من إدارة المؤسسة ومعلميك.",
  messages_staff_subtitle: "إعلانات موجهة بحسب الجمهور، ومحادثات بين المعلم وولي الأمر بخصوص طالب محدد.",
  messages_announcement_hint: "بعد إرسال الإعلان سيصل إلى الجمهور المختار فقط داخل صفحة الرسائل والإعلانات مع إشعار داخل المنصة، ولن يراه أي دور آخر.",
  notifications_title: "الإشعارات",
  notifications_subtitle: "تنبيهات حسابك داخل المنصة، مرتبة من الأحدث، مع رابط مباشر إلى الصفحة المعنية.",
  users_team_title: "فريق العمل",
  users_team_subtitle: "المسؤولون والمعلمون وصلاحياتهم وحالة حساباتهم.",
  users_students_title: "الطلاب",
  users_students_subtitle: "سجلات الطلاب وأكواد الدخول والمجموعات وبيانات أولياء الأمور.",
  structure_stages_title: "المراحل الدراسية",
  structure_stages_subtitle: "تنظيم الصفوف داخل مراحل واضحة.",
  structure_grades_title: "الصفوف الدراسية",
  structure_grades_subtitle: "الصفوف التابعة لكل مرحلة وترتيبها.",
  structure_groups_title: "المجموعات",
  structure_groups_subtitle: "مجموعات الطلاب وسعتها والمعلمون المسندون إليها.",
  structure_subjects_title: "المواد الأساسية",
  structure_subjects_subtitle: "المواد التي تُبنى عليها المقررات وبنوك الأسئلة.",
  structure_courses_title: "المقررات الدراسية",
  structure_courses_subtitle: "المقررات بحسب الصف والمادة والسنة الدراسية.",
  structure_years_title: "السنوات الدراسية",
  structure_years_subtitle: "دورة حياة السنة الدراسية من الإعداد إلى الإغلاق والأرشفة.",
  structure_terms_title: "الفصول الدراسية",
  structure_terms_subtitle: "تقسيم السنة الدراسية إلى فصول بتواريخ واضحة.",
  settings_title: "إعدادات المؤسسة",
  settings_subtitle: "الهوية والسياسات والصلاحيات والعملة وإعدادات التشغيل.",
  settings_data_title: "إدارة البيانات",
  settings_data_subtitle: "تصدير بيانات المؤسسة واستيراد الطلاب بمعاينة قبل التنفيذ.",
  platform_tenants_page_title: "المؤسسات المشتركة",
  platform_tenants_page_subtitle: "حالة كل مؤسسة ومالكها واشتراكها وبياناتها الداخلية.",
  platform_users_title: "مستخدمو المنصة",
  platform_users_subtitle: "دليل حسابات المؤسسات مع إيقاف أو تفعيل الحسابات غير المالكة.",
  platform_billing_title: "الباقات والاشتراكات",
  platform_billing_subtitle: "الباقات والأسعار والعملات والفترة التجريبية واشتراك كل مؤسسة.",
  platform_audit_title: "سجل تدقيق المنصة",
  platform_audit_subtitle: "عمليات صاحب المنصة الحساسة ومن نفذها ومتى.",
  platform_demo_title: "طلبات العرض التوضيحي",
  platform_demo_subtitle: "مراجعة الطلبات والتواصل مع أصحابها وتحويل المقبول إلى مؤسسة.",
  platform_settings_title: "هوية المنصة وإعداداتها",
  platform_settings_subtitle: "الاسم والألوان والنصوص والبريد وسياسات البيع والتجربة.",
};
export const DEFAULT_BRANDING: PlatformBranding = {
  platform_name: "منصة التعلم الذكية", logo_url: "", primary_color: "#2563EB", accent_color: "#7C3AED", secondary_color: "#06B6D4",
  hero_image_url: "", dashboard_image_url: "", carousel_slides: [], carousel_autoplay: true, carousel_interval_seconds: 5, carousel_transition_ms: 700, hero_cta_label: "اطلب عرضًا توضيحيًا", hero_secondary_label: "جولة داخل المنصة",
  dashboard_welcome: "مرحبًا بك في لوحة التحكم", dashboard_subtitle: "متابعة مؤسستك اليومية من لوحة واحدة واضحة.",
  institution_title: "للمدارس والمراكز والمؤسسات التعليمية", institution_subtitle: "نظام واحد منظم، بهوية وصلاحيات تناسب حجم مؤسستك وطريقة عملها.",
  institution_cards: [{title:"المدارس",detail:"إدارة الطلاب والمعلمين والجدول والحضور والرسوم"},{title:"المراكز التعليمية",detail:"فصول ومجموعات وحضور وامتحانات ورسوم"},{title:"معاهد التدريب",detail:"جداول وحضور ونتائج منظمة لكل مجموعة"},{title:"الأكاديميات",detail:"تجربة واضحة للطالب وولي الأمر"}],
  benefits: [{title:"يعمل على الجوال والحاسوب",detail:"واجهة عربية متجاوبة ويمكن تثبيتها كتطبيق ويب"},{title:"دخول دون بريد إجباري",detail:"كود للطالب ورقم جوال للمعلم وولي الأمر"},{title:"عزل البيانات والصلاحيات",detail:"بيانات كل مؤسسة معزولة والوصول بحسب الدور"},{title:"بدء بمراجعة واعتماد",detail:"طلب عرض ومراجعة قبل تفعيل المؤسسة"}],
  final_cta_title: "هل تريد رؤية المنصة على بيانات مؤسستك؟", final_cta_subtitle: "اطلب عرضًا توضيحيًا، وسيراجع صاحب المنصة احتياج مؤسستك والباقة المناسبة قبل أي التزام.", final_cta_label: "اطلب عرضًا توضيحيًا",
  footer_text: "منصة عربية لإدارة المدارس والمراكز التعليمية — منظمة لكل دور، من صاحب المدرسة إلى ولي الأمر.", social_links: [],
  pricing_title: "باقات وأسعار واضحة", pricing_subtitle: "باقات مدفوعة للمؤسسات التعليمية — لا توجد باقة مجانية أو تسجيل ذاتي. اختر الباقة واطلب عرضًا توضيحيًا.", pricing_note: "",
  hero_eyebrow: "منصة عربية للمدارس والمراكز التعليمية", hero_title: "كل مدرستك في مكان واحد",
  hero_subtitle: "الطلاب والمعلمون والامتحانات والحضور والرسوم والإعلانات — منظمة بوضوح لكل دور، من الإدارة إلى ولي الأمر.",
  contact_email: "oa10003000@gmail.com", contact_phone: "",
  announcements: [
    { title: "اجتماع أولياء الأمور", detail: "الخميس القادم · ٥ مساءً" },
    { title: "بدء الامتحانات الشهرية", detail: "الأسبوع المقبل" },
    { title: "رحلة إلى المتحف", detail: "الصف الثاني · الأحد" },
    { title: "يوم الرياضة المدرسي", detail: "الأربعاء · في الفناء" },
  ],
  // Mirror of backend defaults; used until the API responds / if it predates them.
  about_title: "منصة عربية صُممت للمدارس والمراكز التعليمية",
  about_intro:
    "منصة تعليمية عربية تجمع إدارة المدرسة كلها في مكان واحد: الطلاب والمعلمون والجدول والحضور والامتحانات والرسوم والإعلانات — منظمة بوضوح لكل دور، من صاحب المدرسة إلى ولي الأمر.\n\nصُممت لتكون بسيطة على الجوال أولًا: الطالب يدخل بكود طالب، والمعلم وولي الأمر برقم الجوال، فلا يحتاج الطالب أو المعلم أو ولي الأمر إلى بريد إلكتروني لتسجيل الدخول.",
  about_sections: [
    { title: "لمن هذه المنصة؟", body: "للمدارس والمراكز التعليمية التي تريد إدارة يومها الدراسي من مكان واحد بدل الأوراق والملفات المتناثرة: الطلاب والمعلمون والفصول والجدول والحضور والامتحانات والرسوم والإعلانات، بواجهة عربية كاملة تعمل من الجوال والحاسوب." },
    { title: "صاحب المدرسة والإدارة", body: "لوحة واحدة لمتابعة الاشتراك والفصول والمعلمين والطلاب والرسوم والتقارير، مع صلاحيات دقيقة لكل دور. وفي الباقة الاحترافية تستطيع المدرسة استخدام اسمها وشعارها وألوانها الخاصة في لوحتها وصفحتها العامة." },
    { title: "المعلم", body: "يدخل برقم جواله — لا يحتاج بريدًا إلكترونيًا — ويدير فصوله وجدوله والحضور وبنك الأسئلة. ينشئ امتحانات باختيار من متعدد وصح/خطأ وأسئلة قصيرة ومقالية، تُصحح الموضوعية منها تلقائيًا ويصحح هو المقالي." },
    { title: "الطالب", body: "يدخل بكود طالب بسيط وكلمة مرور — بلا بريد إلكتروني — فيرى جدوله وحضوره وامتحاناته ونتائجه وإعلانات مدرسته من جواله، ويمكنه تثبيت المنصة كتطبيق على الشاشة الرئيسية." },
    { title: "ولي الأمر", body: "يدخل برقم جواله ويتابع أبناءه في مكان واحد: الحضور والنتائج والرسوم المستحقة وإعلانات المدرسة، ويقدّم أعذار الغياب دون الحاجة للاتصال بالمدرسة كل مرة." },
    { title: "كيف تبدأ مدرستك؟", body: "١) اطلب عرضًا توضيحيًا من الصفحة الرئيسية واختر الباقة المناسبة.\n٢) يراجع صاحب المنصة طلبك ويتواصل معك، وهو من يعتمد الانضمام.\n٣) يقرر صاحب المنصة: فترة تجريبية بالمدة التي يحددها، أو اشتراك مدفوع مباشرة — لا توجد تجربة تلقائية.\n٤) بعد التفعيل تُجهَّز مدرستك: الفصول والمعلمون والطلاب، وتبدأ العمل اليومي من المنصة." },
    { title: "الاشتراك والأسعار", body: "الباقات مدفوعة، ولا توجد باقة مجانية ولا تسجيل ذاتي؛ يبدأ الانضمام دائمًا بطلب عرض يراجعه صاحب المنصة. الأسعار الحالية وحدود كل باقة ومزاياها معروضة في قسم الباقات والأسعار بالصفحة الرئيسية، لأن صاحب المنصة يستطيع تحديثها من لوحته." },
    { title: "الأمان وعزل البيانات", body: "بيانات كل مدرسة معزولة عن غيرها، وكل مستخدم يرى فقط ما تسمح به صلاحيات دوره. روابط تفعيل الحسابات واستعادة كلمة المرور لمرة واحدة وتنتهي صلاحيتها، فلا تبقى روابط مفتوحة يمكن إعادة استخدامها." },
  ],
  copy_texts: DEFAULT_COPY_TEXTS,
  default_currency: "EGP", trial_enabled: true, trial_default_days: 15, trial_max_days: 365,
};
const HEX = /^#[0-9a-fA-F]{6}$/;
export function safeBranding(b?: Partial<PlatformBranding> | null): PlatformBranding {
  const d = { ...DEFAULT_BRANDING, ...(b ?? {}) };
  if (!HEX.test(d.primary_color)) d.primary_color = DEFAULT_BRANDING.primary_color;
  if (!HEX.test(d.accent_color)) d.accent_color = DEFAULT_BRANDING.accent_color;
  if (!HEX.test(d.secondary_color)) d.secondary_color = DEFAULT_BRANDING.secondary_color;
  if (d.hero_image_url && !d.hero_image_url.startsWith("https://")) d.hero_image_url = "";
  if (d.dashboard_image_url && !d.dashboard_image_url.startsWith("https://")) d.dashboard_image_url = "";
  d.carousel_slides = Array.isArray(d.carousel_slides) ? d.carousel_slides.filter((s) => s && typeof s.image_url === "string" && s.image_url.startsWith("https://")).slice(0, 8).map((s) => ({ image_url: s.image_url, title: String(s.title ?? ""), subtitle: String(s.subtitle ?? "") })) : [];
  d.carousel_autoplay = d.carousel_autoplay !== false;
  d.carousel_interval_seconds = Math.min(15, Math.max(3, Number(d.carousel_interval_seconds) || 5));
  d.carousel_transition_ms = Math.min(2000, Math.max(200, Number(d.carousel_transition_ms) || 700));
  type Card = { title: string; detail: string };
  const isCard = (x: unknown): x is Card =>
    Boolean(x) && typeof (x as Card).title === "string" && Boolean((x as Card).title.trim());
  const cards = (v: unknown, fallback: Card[]): Card[] =>
    Array.isArray(v) && v.length
      ? v.filter(isCard).map((x) => ({ title: x.title, detail: typeof x.detail === "string" ? x.detail : "" }))
      : fallback;
  d.institution_cards = cards(d.institution_cards, DEFAULT_BRANDING.institution_cards);
  d.benefits = cards(d.benefits, DEFAULT_BRANDING.benefits);
  d.social_links = Array.isArray(d.social_links)
    ? d.social_links.filter(
        (x): x is Card => isCard(x) && typeof x.detail === "string" && x.detail.startsWith("https://"),
      )
    : [];
  if (d.logo_url && !d.logo_url.startsWith("https://")) d.logo_url = "";
  d.contact_email =
    typeof d.contact_email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.contact_email.trim())
      ? d.contact_email.trim()
      : "";
  d.contact_phone = typeof d.contact_phone === "string" ? d.contact_phone.trim() : "";
  if (typeof d.about_title !== "string") d.about_title = DEFAULT_BRANDING.about_title;
  if (typeof d.about_intro !== "string") d.about_intro = DEFAULT_BRANDING.about_intro;
  d.about_sections = Array.isArray(d.about_sections)
    ? d.about_sections
        .filter((s) => s && typeof s.title === "string" && s.title.trim())
        .map((s) => ({ title: s.title, body: typeof s.body === "string" ? s.body : "" }))
    : DEFAULT_BRANDING.about_sections;
  d.default_currency = /^[A-Z]{3}$/.test((d.default_currency || "").toUpperCase())
    ? d.default_currency.toUpperCase() : DEFAULT_BRANDING.default_currency;
  d.trial_enabled = typeof d.trial_enabled === "boolean" ? d.trial_enabled : true;
  d.trial_default_days = Number.isInteger(d.trial_default_days) && d.trial_default_days >= 1 && d.trial_default_days <= 365
    ? d.trial_default_days : DEFAULT_BRANDING.trial_default_days;
  d.trial_max_days = Number.isInteger(d.trial_max_days) && d.trial_max_days >= d.trial_default_days && d.trial_max_days <= 365
    ? d.trial_max_days : Math.max(DEFAULT_BRANDING.trial_max_days, d.trial_default_days);
  const rawCopy = (b?.copy_texts && typeof b.copy_texts === "object") ? b.copy_texts as Partial<Record<string, unknown>> : {};
  d.copy_texts = { ...DEFAULT_COPY_TEXTS };
  (Object.keys(DEFAULT_COPY_TEXTS) as CopyTextKey[]).forEach((key) => {
    const value = rawCopy[key];
    if (typeof value === "string" && value.trim() && !/[<>]/.test(value)) {
      d.copy_texts[key] = value.trim().slice(0, 500);
    }
  });
  return d;
}
export async function getPlatformBranding() {
  const { data } = await apiClient.get<PlatformBranding>("/platform/branding/");
  return safeBranding(data);
}
export async function updatePlatformBranding(partial: Partial<PlatformBranding>) {
  const { data } = await apiClient.patch<PlatformBranding>("/platform/branding/", partial);
  return safeBranding(data);
}
export function usePlatformBranding() {
  // White-label texts must reflect on the public homepage immediately
  // after the owner saves: never serve a minute-old cached copy.
  const q = useQuery({
    queryKey: ["platform-branding"],
    queryFn: getPlatformBranding,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  return { ...q, branding: q.data ?? DEFAULT_BRANDING };
}

export interface PlatformEmailSettings { contact_email:string; smtp_enabled:boolean; smtp_host:string; smtp_port:number; smtp_username:string; smtp_from_email:string; smtp_use_tls:boolean; smtp_password_set:boolean; }
export async function getPlatformEmailSettings(){const{data}=await apiClient.get<PlatformEmailSettings>("/platform/email-settings/");return data;}
export async function updatePlatformEmailSettings(p:Partial<PlatformEmailSettings>&{smtp_password?:string;clear_smtp_password?:boolean}){const{data}=await apiClient.patch<PlatformEmailSettings>("/platform/email-settings/",p);return data;}
export async function sendPlatformTestEmail(to:string){const{data}=await apiClient.post<{detail:string}>("/platform/email-settings/",{to});return data;}
