"use client";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "./client";

export interface PlatformBranding {
  platform_name: string; logo_url: string; primary_color: string; accent_color: string;
  hero_eyebrow: string; hero_title: string; hero_subtitle: string;
  contact_email: string; contact_phone: string;
  announcements: { title: string; detail: string }[];
  about_title: string; about_intro: string;
  about_sections: { title: string; body: string }[];
}
export const DEFAULT_BRANDING: PlatformBranding = {
  platform_name: "منصة التعلم الذكية", logo_url: "", primary_color: "#0E7C86", accent_color: "#F59E0B",
  hero_eyebrow: "منصة عربية للمدارس والمراكز التعليمية", hero_title: "كل مدرستك في مكان واحد",
  hero_subtitle: "الطلاب والمعلمون والامتحانات والحضور والرسوم والإعلانات — منظمة بوضوح لكل دور، من الإدارة إلى ولي الأمر.",
  contact_email: "", contact_phone: "",
  announcements: [
    { title: "اجتماع أولياء الأمور", detail: "الخميس القادم · ٥ مساءً" },
    { title: "بدء الامتحانات الشهرية", detail: "الأسبوع المقبل" },
    { title: "رحلة إلى المتحف", detail: "الصف الثاني · الأحد" },
    { title: "يوم الرياضة المدرسي", detail: "الأربعاء · في الفناء" },
  ],
  // Mirror of backend defaults; used until the API responds / if it predates them.
  about_title: "منصة عربية صُممت للمدارس والمراكز التعليمية",
  about_intro:
    "منصة تعليمية عربية تجمع إدارة المدرسة كلها في مكان واحد: الطلاب والمعلمون والجدول والحضور والامتحانات والرسوم والإعلانات — منظمة بوضوح لكل دور، من صاحب المدرسة إلى ولي الأمر.\n\nصُممت لتكون بسيطة على الجوال أولًا: الطالب يدخل بكود طالب، والمعلم وولي الأمر برقم الجوال، فلا يحتاج أحد إلى بريد إلكتروني ليبدأ.",
  about_sections: [
    { title: "لمن هذه المنصة؟", body: "للمدارس والمراكز التعليمية التي تريد إدارة يومها الدراسي من مكان واحد بدل الأوراق والملفات المتناثرة: الطلاب والمعلمون والفصول والجدول والحضور والامتحانات والرسوم والإعلانات، بواجهة عربية كاملة تعمل من الجوال والحاسوب." },
    { title: "صاحب المدرسة والإدارة", body: "لوحة واحدة لمتابعة الاشتراك والفصول والمعلمين والطلاب والرسوم والتقارير، مع صلاحيات دقيقة لكل دور. وفي الباقة الاحترافية تستطيع المدرسة استخدام اسمها وشعارها وألوانها الخاصة في لوحتها وصفحتها العامة." },
    { title: "المعلم", body: "يدخل برقم جواله — لا يحتاج بريدًا إلكترونيًا — ويدير فصوله وجدوله والحضور وبنك الأسئلة. ينشئ امتحانات باختيار من متعدد وصح/خطأ وأسئلة قصيرة ومقالية، تُصحح الموضوعية منها تلقائيًا ويصحح هو المقالي." },
    { title: "الطالب", body: "يدخل بكود طالب بسيط وكلمة مرور — بلا بريد إلكتروني — فيرى جدوله وحضوره وامتحاناته ونتائجه وإعلانات مدرسته من جواله، ويمكنه تثبيت المنصة كتطبيق على الشاشة الرئيسية." },
    { title: "ولي الأمر", body: "يدخل برقم جواله ويتابع أبناءه في مكان واحد: الحضور والنتائج والرسوم المستحقة وإعلانات المدرسة، ويقدّم أعذار الغياب دون الحاجة للاتصال بالمدرسة كل مرة." },
    { title: "كيف تبدأ مدرستك؟", body: "١) اطلب عرضًا توضيحيًا من الصفحة الرئيسية واختر الباقة المناسبة.\n٢) يراجع صاحب المنصة طلبك ويتواصل معك، وهو من يعتمد الانضمام.\n٣) يقرر صاحب المنصة: فترة تجريبية بالمدة التي يحددها، أو اشتراك مدفوع مباشرة — لا توجد تجربة تلقائية.\n٤) بعد التفعيل تُجهَّز مدرستك: الفصول والمعلمون والطلاب، وتبدأ العمل اليومي من المنصة." },
    { title: "الاشتراك والأسعار", body: "باقتان مدفوعتان: الأساسية ٤٩٩ جنيهًا شهريًا، والاحترافية ٩٩٩ جنيهًا شهريًا. لا توجد باقة مجانية ولا تسجيل ذاتي؛ الانضمام يبدأ دائمًا بطلب عرض يراجعه صاحب المنصة. الأسعار الحالية وتفاصيل كل باقة معروضة في قسم الأسعار بالصفحة الرئيسية." },
    { title: "الأمان وعزل البيانات", body: "بيانات كل مدرسة معزولة عن غيرها، وكل مستخدم يرى فقط ما تسمح به صلاحيات دوره. روابط تفعيل الحسابات واستعادة كلمة المرور لمرة واحدة وتنتهي صلاحيتها، فلا تبقى روابط مفتوحة يمكن إعادة استخدامها." },
  ],
};
const HEX = /^#[0-9a-fA-F]{6}$/;
export function safeBranding(b?: Partial<PlatformBranding> | null): PlatformBranding {
  const d = { ...DEFAULT_BRANDING, ...(b ?? {}) };
  if (!HEX.test(d.primary_color)) d.primary_color = DEFAULT_BRANDING.primary_color;
  if (!HEX.test(d.accent_color)) d.accent_color = DEFAULT_BRANDING.accent_color;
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
  const q = useQuery({ queryKey: ["platform-branding"], queryFn: getPlatformBranding, staleTime: 60_000 });
  return { ...q, branding: q.data ?? DEFAULT_BRANDING };
}
