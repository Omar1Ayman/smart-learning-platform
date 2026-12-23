"use client";

import { useMemo, useState } from "react";
import { RotateCcw, Search, Type } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  DEFAULT_COPY_TEXTS,
  type CopyTextKey,
  type CopyTexts,
} from "@/lib/api/platformBranding";

type Field = [CopyTextKey, string];

const CORE_GROUPS: { title: string; description: string; fields: Field[] }[] = [
  {
    title: "التنقل والفوتر",
    description: "روابط الصفحة العامة وعناوين أقسام الفوتر.",
    fields: [
      ["nav_about", "رابط: عن المنصة"], ["nav_tour", "رابط: الجولة"],
      ["nav_features", "رابط: المزايا"], ["nav_how", "رابط: كيف تبدأ"],
      ["nav_pricing", "رابط: الباقات والأسعار"], ["nav_faq", "رابط: الأسئلة الشائعة"],
      ["nav_login", "زر تسجيل الدخول"], ["nav_demo", "زر طلب العرض"],
      ["footer_platform_heading", "عنوان عمود المنصة في الفوتر"],
      ["footer_legal_heading", "عنوان عمود الدعم والوثائق"],
      ["footer_privacy", "رابط سياسة الخصوصية"], ["footer_terms", "رابط شروط الاستخدام"],
      ["footer_contact", "رابط التواصل"], ["footer_reset", "رابط استعادة كلمة المرور"],
    ],
  },
  {
    title: "عناوين الصفحة الرئيسية",
    description: "عناوين الأقسام وأوصافها، دون تغيير ترتيب الصفحة أو منطقها.",
    fields: [
      ["hero_note", "ملحوظة ما بعد طلب العرض"],
      ["hero_point_student", "نقطة دخول الطالب"], ["hero_point_staff", "نقطة دخول المعلم وولي الأمر"],
      ["hero_point_language", "نقطة اللغة والاتجاه"],
      ["dashboard_preview_eyebrow", "عنوان صغير فوق معاينة اللوحة"],
      ["dashboard_preview_title", "عنوان معاينة اللوحة"],
      ["dashboard_preview_subtitle", "وصف معاينة اللوحة"],
      ["roles_eyebrow", "عنوان صغير: الأدوار"], ["roles_title", "عنوان قسم الأدوار"],
      ["roles_subtitle", "وصف قسم الأدوار"],
      ["tour_eyebrow", "عنوان صغير: الجولة"], ["tour_title", "عنوان قسم الجولة"],
      ["tour_subtitle", "وصف قسم الجولة"],
      ["features_eyebrow", "عنوان صغير: الوحدات"], ["features_title", "عنوان قسم الوحدات"],
      ["features_subtitle", "وصف قسم الوحدات"],
      ["how_eyebrow", "عنوان صغير: كيف تبدأ"], ["how_title", "عنوان خطوات البدء"],
      ["how_subtitle", "وصف خطوات البدء"],
      ["faq_eyebrow", "عنوان صغير: الأسئلة"], ["faq_title", "عنوان الأسئلة الشائعة"],
      ["faq_subtitle", "وصف الأسئلة الشائعة"],
      ["pricing_eyebrow", "عنوان صغير فوق الأسعار"], ["pricing_button", "زر اختيار الباقة"],
    ],
  },
  {
    title: "صفحة «عن المنصة»",
    description: "العناوين المحيطة بمحتوى الصفحة؛ أقسامها التفصيلية تُحرر في قسمها أعلاه.",
    fields: [
      ["about_pricing_button", "زر عرض الباقات والأسعار"],
      ["about_roles_title", "عنوان قسم الأدوار"], ["about_roles_subtitle", "وصف قسم الأدوار"],
      ["about_details_title", "عنوان قسم التفاصيل"],
    ],
  },
  {
    title: "تسجيل الدخول والحساب",
    description: "عناوين وأزرار صفحات الدخول والاستعادة والتحقق. تعليمات الأمان ورسائل الخطأ ثابتة.",
    fields: [
      ["auth_login_panel_title", "عنوان لوحة الدخول الجانبية"],
      ["auth_login_panel_subtitle", "وصف لوحة الدخول الجانبية"],
      ["auth_login_title", "عنوان نموذج الدخول"], ["auth_login_subtitle", "وصف نموذج الدخول"],
      ["auth_login_button", "زر تسجيل الدخول"], ["auth_no_account", "نص عدم وجود مؤسسة مسجلة"],
      ["auth_forgot_panel_title", "عنوان لوحة الاستعادة الجانبية"],
      ["auth_forgot_panel_subtitle", "وصف لوحة الاستعادة الجانبية"],
      ["auth_forgot_title", "عنوان استعادة كلمة المرور"], ["auth_forgot_button", "زر إرسال رابط الاستعادة"],
      ["auth_reset_panel_title", "عنوان لوحة كلمة المرور الجانبية"],
      ["auth_reset_panel_subtitle", "وصف لوحة كلمة المرور الجانبية"],
      ["auth_reset_title", "عنوان كلمة المرور الجديدة"], ["auth_reset_button", "زر تحديث كلمة المرور"],
      ["auth_activate_title", "عنوان تفعيل الحساب"], ["auth_activate_button", "زر تفعيل الحساب"],
      ["auth_twofa_title", "عنوان التحقق بخطوتين"], ["auth_twofa_subtitle", "وصف التحقق بخطوتين"],
      ["auth_twofa_button", "زر التحقق والمتابعة"],
    ],
  },
  {
    title: "طلب العرض والالتحاق والصفحة العامة للمؤسسة",
    description: "عناوين النماذج وأزرارها ورسائل الاستلام، مع بقاء وجهة كل نموذج كما هي.",
    fields: [
      ["demo_panel_title", "عنوان لوحة طلب العرض"], ["demo_panel_subtitle", "وصف لوحة طلب العرض"],
      ["demo_title", "عنوان نموذج طلب العرض"], ["demo_subtitle", "وصف نموذج طلب العرض"],
      ["demo_button", "زر إرسال طلب العرض"], ["demo_success_title", "عنوان استلام طلب العرض"],
      ["demo_success_text", "نص ما بعد استلام طلب العرض"],
      ["apply_title", "عنوان طلب الالتحاق"], ["apply_subtitle", "وصف طلب الالتحاق"],
      ["apply_button", "زر إرسال طلب الالتحاق"], ["apply_success_title", "عنوان استلام طلب الالتحاق"],
      ["public_school_apply_button", "زر الالتحاق في صفحة المؤسسة"],
      ["public_school_login_button", "زر الدخول في صفحة المؤسسة"],
      ["public_school_intro", "نص إرشادي في صفحة المؤسسة"],
    ],
  },
  {
    title: "لوحات التحكم",
    description: "التحية والوصف وعناوين أقسام لوحات الأدوار ولوحة صاحب المنصة. رسائل الأمان والحالات ثابتة.",
    fields: [
      ["dashboard_greeting", "تحية اللوحة"],
      ["dashboard_teacher_subtitle", "وصف لوحة المعلم"],
      ["dashboard_student_subtitle", "وصف لوحة الطالب"],
      ["dashboard_parent_subtitle", "وصف لوحة ولي الأمر"],
      ["dashboard_loading_subtitle", "نص تجهيز اللوحة"],
      ["dashboard_admin_attention_title", "مؤشرات تحتاج متابعة"],
      ["dashboard_admin_recent_exams_title", "أحدث الامتحانات"],
      ["dashboard_admin_recent_students_title", "أحدث التسجيلات"],
      ["dashboard_teacher_pending_title", "محاولات بانتظار التصحيح"],
      ["dashboard_teacher_open_sessions_title", "حصص مفتوحة الآن"],
      ["dashboard_teacher_absences_title", "غيابات اليوم المسجلة"],
      ["dashboard_teacher_followup_title", "طلاب يحتاجون متابعة"],
      ["dashboard_teacher_recent_exams_title", "امتحاناتي الأخيرة"],
      ["dashboard_student_attendance_title", "سجل حضوري"],
      ["dashboard_student_followup_title", "اقتراحات تساعدك على التقدم"],
      ["dashboard_student_upcoming_title", "الامتحانات القادمة الأخرى"],
      ["dashboard_student_results_title", "أحدث نتائجي"],
      ["dashboard_parent_notifications_title", "أحدث الإشعارات"],
      ["dashboard_parent_empty_title", "لم يتم ربط أي طالب بحسابك بعد"],
      ["dashboard_parent_empty_text", "تواصل مع إدارة المؤسسة لربط حسابك بأبنائك."],
      ["dashboard_onboarding_title", "من أين تبدأ؟"],
      ["dashboard_onboarding_text", "ثلاث خطوات تختصر عليك أول يوم. علّم على ما أنجزته، ويمكنك إخفاء الدليل في أي وقت."],
      ["platform_dashboard_title", "لوحة إدارة المنصة"],
      ["platform_dashboard_subtitle", "متابعة المؤسسات وطلبات العرض ونشاط الامتحانات ومؤشرات الأعمال."],
      ["platform_demo_inbox_title", "طلبات عرض جديدة بانتظار مراجعتك"],
      ["platform_exam_activity_title", "نشاط الامتحانات"],
      ["platform_tenants_title", "المؤسسات"],
      ["platform_business_title", "مؤشرات الأعمال"],
      ["platform_top_tenants_title", "أكثر المؤسسات نشاطًا في الامتحانات"],
      ["platform_recent_tenants_title", "أحدث المؤسسات"],
    ],
  },
  {
    title: "الرسوم وطلبات الالتحاق",
    description: "عناوين وأوصاف وإرشادات صفحتي الرسوم والقبول وصفحة التقديم العامة. الحالات ورسائل التحقق والأمان ثابتة.",
    fields: [
      ["fees_title", "عنوان صفحة الرسوم"],
      ["fees_admin_subtitle", "وصف الرسوم للإدارة"],
      ["fees_parent_subtitle", "وصف الرسوم لولي الأمر"],
      ["fees_student_title", "عنوان رسوم الطالب"],
      ["fees_student_subtitle", "وصف رسوم الطالب"],
      ["fees_create_hint", "إرشاد وجهة نموذج إنشاء مطالبة"],
      ["fees_payment_hint", "إرشاد سداد الفاتورة لولي الأمر والطالب"],
      ["admissions_title", "عنوان طلبات الالتحاق"],
      ["admissions_subtitle", "وصف طلبات الالتحاق"],
      ["admissions_empty_title", "عنوان عدم وجود طلبات"],
      ["admissions_empty_text", "نص عدم وجود طلبات"],
      ["apply_benefit_1_title", "ميزة التقديم 1: العنوان"],
      ["apply_benefit_1_text", "ميزة التقديم 1: الوصف"],
      ["apply_benefit_2_title", "ميزة التقديم 2: العنوان"],
      ["apply_benefit_2_text", "ميزة التقديم 2: الوصف"],
      ["apply_benefit_3_title", "ميزة التقديم 3: العنوان"],
      ["apply_benefit_3_text", "ميزة التقديم 3: الوصف"],
      ["exams_title", "عنوان الامتحانات"], ["exams_staff_subtitle", "وصف الامتحانات للإدارة والمعلم"],
      ["exams_student_subtitle", "وصف الامتحانات للطالب"], ["exams_start_hint", "إرشاد بدء الامتحان"],
      ["homework_title", "عنوان الواجبات"], ["homework_staff_subtitle", "وصف الواجبات للإدارة والمعلم"],
      ["homework_student_subtitle", "وصف الواجبات للطالب"], ["homework_parent_subtitle", "وصف الواجبات لولي الأمر"],
      ["homework_create_hint", "إرشاد إنشاء الواجب"], ["questions_title", "عنوان بنك الأسئلة"],
      ["questions_subtitle", "وصف بنك الأسئلة"],
    ],
  },
  {
    title: "الحضور والجدول والمكتبة والرسائل والإشعارات",
    description: "عناوين وأوصاف وإرشادات هذه الصفحات. الحالات ورسائل الأمان والتحقق ثابتة.",
    fields: [
      ["attendance_title", "عنوان الحضور"],
      ["attendance_subtitle", "وصف الحضور"],
      ["timetable_title", "عنوان جدول الحصص"],
      ["timetable_subtitle", "وصف جدول الحصص"],
      ["timetable_create_hint", "إرشاد إضافة حصة"],
      ["content_title", "عنوان المكتبة التعليمية"],
      ["content_staff_subtitle", "وصف المكتبة للإدارة والمعلم"],
      ["content_reader_subtitle", "وصف المكتبة للطالب وولي الأمر"],
      ["messages_title", "عنوان الرسائل والإعلانات"],
      ["messages_student_subtitle", "وصف الرسائل للطالب"],
      ["messages_staff_subtitle", "وصف الرسائل للإدارة والمعلم وولي الأمر"],
      ["messages_announcement_hint", "إرشاد إرسال إعلان"],
      ["notifications_title", "عنوان الإشعارات"],
      ["notifications_subtitle", "وصف الإشعارات"],
    ],
  },
  {
    title: "المستخدمون والهيكل والإعدادات وإدارة المنصة",
    description: "عناوين وأوصاف صفحات العمل الداخلية. أسماء الحالات ورسائل الأمان والتحقق ثابتة.",
    fields: [["users_team_title", "فريق العمل"], ["users_team_subtitle", "المسؤولون والمعلمون وصلاحياتهم وحالة حساباتهم."], ["users_students_title", "الطلاب"], ["users_students_subtitle", "سجلات الطلاب وأكواد الدخول والمجموعات وبيانات أولياء الأمور."], ["structure_stages_title", "المراحل الدراسية"], ["structure_stages_subtitle", "تنظيم الصفوف داخل مراحل واضحة."], ["structure_grades_title", "الصفوف الدراسية"], ["structure_grades_subtitle", "الصفوف التابعة لكل مرحلة وترتيبها."], ["structure_groups_title", "المجموعات"], ["structure_groups_subtitle", "مجموعات الطلاب وسعتها والمعلمون المسندون إليها."], ["structure_subjects_title", "المواد الأساسية"], ["structure_subjects_subtitle", "المواد التي تُبنى عليها المقررات وبنوك الأسئلة."], ["structure_courses_title", "المقررات الدراسية"], ["structure_courses_subtitle", "المقررات بحسب الصف والمادة والسنة الدراسية."], ["structure_years_title", "السنوات الدراسية"], ["structure_years_subtitle", "دورة حياة السنة الدراسية من الإعداد إلى الإغلاق والأرشفة."], ["structure_terms_title", "الفصول الدراسية"], ["structure_terms_subtitle", "تقسيم السنة الدراسية إلى فصول بتواريخ واضحة."], ["settings_title", "إعدادات المؤسسة"], ["settings_subtitle", "الهوية والسياسات والصلاحيات والعملة وإعدادات التشغيل."], ["settings_data_title", "إدارة البيانات"], ["settings_data_subtitle", "تصدير بيانات المؤسسة واستيراد الطلاب بمعاينة قبل التنفيذ."], ["platform_tenants_page_title", "المؤسسات المشتركة"], ["platform_tenants_page_subtitle", "حالة كل مؤسسة ومالكها واشتراكها وبياناتها الداخلية."], ["platform_users_title", "مستخدمو المنصة"], ["platform_users_subtitle", "دليل حسابات المؤسسات مع إيقاف أو تفعيل الحسابات غير المالكة."], ["platform_billing_title", "الباقات والاشتراكات"], ["platform_billing_subtitle", "الباقات والأسعار والعملات والفترة التجريبية واشتراك كل مؤسسة."], ["platform_audit_title", "سجل تدقيق المنصة"], ["platform_audit_subtitle", "عمليات صاحب المنصة الحساسة ومن نفذها ومتى."], ["platform_demo_title", "طلبات العرض التوضيحي"], ["platform_demo_subtitle", "مراجعة الطلبات والتواصل مع أصحابها وتحويل المقبول إلى مؤسسة."], ["platform_settings_title", "هوية المنصة وإعداداتها"], ["platform_settings_subtitle", "الاسم والألوان والنصوص والبريد وسياسات البيع والتجربة."]],
  },
];

const ROLE_LABELS: Record<string, string> = {
  owner: "مالك المؤسسة", staff: "الإدارة والمعلم", student: "الطالب", parent: "ولي الأمر",
};
const MODULE_LABELS: Record<string, string> = {
  exams: "الامتحانات وبنك الأسئلة", attendance: "الحضور والجدول", fees: "الرسوم",
  messages: "الإعلانات والرسائل", reports: "التقارير والدرجات", security: "عزل البيانات والصلاحيات",
};

function homepageGroups(): typeof CORE_GROUPS {
  const roleFields: Field[] = Object.entries(ROLE_LABELS).flatMap(([role, label]) => [
    [`role_${role}_title` as CopyTextKey, `${label}: العنوان`],
    [`role_${role}_text` as CopyTextKey, `${label}: الوصف`],
    [`role_${role}_points` as CopyTextKey, `${label}: النقاط (افصل بينها بعلامة |)`],
  ]);
  const moduleFields: Field[] = Object.entries(MODULE_LABELS).flatMap(([key, label]) => [
    [`module_${key}_title` as CopyTextKey, `${label}: العنوان`],
    [`module_${key}_text` as CopyTextKey, `${label}: الوصف`],
  ]);
  const journeyFields: Field[] = [1, 2, 3, 4].flatMap((n) => [
    [`journey_${n}_time` as CopyTextKey, `اليوم الدراسي ${n}: الوقت`],
    [`journey_${n}_title` as CopyTextKey, `اليوم الدراسي ${n}: العنوان`],
    [`journey_${n}_text` as CopyTextKey, `اليوم الدراسي ${n}: الوصف`],
  ]);
  const stepFields: Field[] = [1, 2, 3, 4].flatMap((n) => [
    [`step_${n}_title` as CopyTextKey, `خطوة البدء ${n}: العنوان`],
    [`step_${n}_text` as CopyTextKey, `خطوة البدء ${n}: الوصف`],
  ]);
  const faqFields: Field[] = [1, 2, 3, 4, 5].flatMap((n) => [
    [`faq_${n}_q` as CopyTextKey, `السؤال الشائع ${n}`],
    [`faq_${n}_a` as CopyTextKey, `إجابة السؤال الشائع ${n}`],
  ]);
  return [
    { title: "بطاقات الأدوار في الرئيسية", description: "عنوان ووصف ونقاط كل دور.", fields: roleFields },
    { title: "وحدات المنصة في الرئيسية", description: "عنوان ووصف كل وحدة معروضة للزوار.", fields: moduleFields },
    { title: "يوم دراسي في الرئيسية", description: "مراحل اليوم الدراسي الأربع.", fields: journeyFields },
    { title: "خطوات البدء في الرئيسية", description: "خطوات الانضمام الأربع.", fields: stepFields },
    { title: "الأسئلة الشائعة في الرئيسية", description: "الأسئلة وإجاباتها كما تظهر للزوار.", fields: faqFields },
  ];
}

const GROUPS = [...CORE_GROUPS, ...homepageGroups()];

function maxLength(key: CopyTextKey) {
  if (key.endsWith("_button") || key.startsWith("nav_")) return 60;
  if (key.endsWith("_title") || key.endsWith("_q") || key.endsWith("_eyebrow") || key.endsWith("_heading") || key.endsWith("_time") || key.endsWith("_greeting")) return 140;
  if (key.endsWith("_points")) return 320;
  return 500;
}

export function CopyTextsEditor({
  value,
  onChange,
}: {
  value: CopyTexts;
  onChange: (next: CopyTexts) => void;
}) {
  const [query, setQuery] = useState("");
  const normalized = query.trim();
  const groups = useMemo(
    () =>
      GROUPS.map((group) => ({
        ...group,
        fields: normalized
          ? group.fields.filter(([key, label]) => label.includes(normalized) || value[key].includes(normalized))
          : group.fields,
      })).filter((group) => group.fields.length > 0),
    [normalized, value],
  );

  return (
    <div className="border-t border-line p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-ink"><Type size={17} /> نصوص الواجهة</h3>
          <p className="mt-1 max-w-3xl text-xs leading-6 text-ink-500">
            عدّل نصوص الصفحة العامة وصفحات الدخول وطلب العرض والالتحاق ولوحات التحكم من هنا، ثم اضغط «حفظ وتطبيق».
            النصوص عادية فقط دون HTML، ولكل حقل حد أقصى. النصوص القانونية وتعليمات الأمان ورسائل التحقق والخطأ ثابتة
            حتى لا تتغير دلالتها أو منطق المنصة بالخطأ.
          </p>
        </div>
        <Button variant="ghost" onClick={() => onChange({ ...DEFAULT_COPY_TEXTS })}>
          <RotateCcw size={16} /> استعادة النصوص الافتراضية
        </Button>
      </div>

      <label className="relative mt-4 block max-w-xl">
        <span className="sr-only">بحث في نصوص الواجهة</span>
        <Search size={17} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث عن نص أو موضعه…"
          className="min-h-11 w-full rounded-lg border border-line bg-paper-elevated ps-10 pe-3"
        />
      </label>

      <div className="mt-4 space-y-3">
        {groups.map((group, index) => (
          <details key={group.title} open={Boolean(normalized) || index === 0} className="rounded-2xl border border-line bg-paper-muted/40">
            <summary className="min-h-12 cursor-pointer px-4 py-3 font-bold text-ink">
              {group.title}
              <span className="mt-0.5 block text-xs font-medium leading-5 text-ink-500">{group.description}</span>
            </summary>
            <div className="grid min-w-0 grid-cols-1 gap-4 border-t border-line p-4 lg:grid-cols-2">
              {group.fields.map(([key, label]) => {
                const long = DEFAULT_COPY_TEXTS[key].length > 70 || key.endsWith("_subtitle") || key.endsWith("_text") || key.endsWith("_a") || key.endsWith("_points");
                return (
                  <label key={key} className={`flex min-w-0 flex-col gap-1.5 text-sm font-medium text-ink-700 ${long ? "lg:col-span-2" : ""}`}>
                    {label}
                    {long ? (
                      <textarea
                        value={value[key]}
                        maxLength={maxLength(key)}
                        rows={3}
                        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
                        className="w-full min-w-0 rounded-lg border border-line bg-paper-elevated px-3 py-2 leading-7"
                      />
                    ) : (
                      <input
                        value={value[key]}
                        maxLength={maxLength(key)}
                        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
                        className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-paper-elevated px-3"
                      />
                    )}
                    <span className="text-[11px] font-normal text-ink-400">{value[key].length}/{maxLength(key)}</span>
                  </label>
                );
              })}
            </div>
          </details>
        ))}
        {groups.length === 0 && <p className="text-sm text-ink-500">لا توجد نصوص مطابقة لبحثك.</p>}
      </div>
    </div>
  );
}
