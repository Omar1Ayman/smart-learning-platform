import Link from "next/link";
import { 
  ShieldCheck, ArrowRight, Lock, Database, Share2, 
  UserCheck, Cookie, CheckCircle2 // <-- ADDED CheckCircle2 HERE
} from "lucide-react";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { ContactEmailLink } from "@/components/landing/ContactEmailLink";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "سياسة الخصوصية",
  description: "كيف تجمع المنصة البيانات وتستخدمها وتحميها.",
};

const SECTIONS = [
  { id: "who-we-are", title: "1. من نحن" },
  { id: "data-collect", title: "2. البيانات التي نجمعها" },
  { id: "data-use", title: "3. كيف نستخدم البيانات" },
  { id: "data-isolation", title: "4. عزل البيانات" },
  { id: "third-party", title: "5. مشاركة البيانات" },
  { id: "security", title: "6. الأمان" },
  { id: "rights", title: "7. حقوقك" },
  { id: "cookies", title: "8. الكوكيز" },
  { id: "changes", title: "9. التغييرات" },
  { id: "contact", title: "10. التواصل" },
];

export default function PrivacyPage() {
  const lastUpdated = "١٨ ديسمبر ٢٠٢٦";

  return (
    <div className="min-h-screen bg-paper">
      <LandingNavbar />
      
      <main className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
        
        {/* Header */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-success/10 text-success text-xs font-bold mb-4">
            <ShieldCheck size={14} />
            الخصوصية والأمان
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-ink mb-4">
            سياسة الخصوصية
          </h1>
          <p className="text-ink-500 flex items-center gap-2">
            آخر تحديث: <span className="font-bold text-ink">{lastUpdated}</span>
          </p>
        </div>

        {/* TL;DR Summary Box */}
        <div className="mb-16 p-6 md:p-8 rounded-2xl bg-success/5 border border-success/20">
          <h3 className="flex items-center gap-2 text-lg font-bold text-success mb-3">
            <ShieldCheck size={20} />
            باختصار (الملخص)
          </h3>
          <p className="text-ink-700 leading-relaxed">
            لا نبيع البيانات الشخصية. بيانات كل مؤسسة منفصلة عن بيانات المؤسسات الأخرى، ويقتصر وصول كل مستخدم على ما يسمح به دوره داخل مؤسسته.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-12">
          
          {/* Sticky Table of Contents (Desktop) */}
          <aside className="hidden lg:block lg:col-span-1">
            <div className="sticky top-28 space-y-2">
              <p className="text-sm font-bold text-ink mb-4">محتويات الصفحة</p>
              {SECTIONS.map((s) => (
                <a 
                  key={s.id} 
                  href={`#${s.id}`}
                  className="block text-sm text-ink-500 hover:text-brand-violet dark:hover:text-cyan-300 transition-colors py-1"
                >
                  {s.title}
                </a>
              ))}
            </div>
          </aside>

          {/* Main Content */}
          <div className="lg:col-span-3 space-y-12">
            
            <section id="who-we-are" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">1. من نحن</h2>
              <p className="leading-relaxed text-ink-600">
                هذه منصة عربية لإدارة المؤسسات التعليمية، مثل المدارس والمراكز التعليمية، وتخدم مالك المؤسسة ومسؤوليها ومعلميها وطلابها وأولياء أمور طلابها.
              </p>
            </section>

            <section id="data-collect" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">2. البيانات التي نجمعها</h2>
              <ul className="space-y-4">
                {[
                  { title: "بيانات الحساب", desc: "الاسم، الدور، رقم الهاتف أو البريد الإلكتروني عند تقديمه، وكود الطالب للطلاب." },
                  { title: "بيانات المؤسسة", desc: "اسم المؤسسة وبيانات التواصل والهوية البصرية والإعدادات." },
                  { title: "بيانات تعليمية وتشغيلية", desc: "الصفوف والمجموعات والحضور والواجبات والامتحانات والإجابات والنتائج والمحتوى والرسائل والإعلانات." },
                  { title: "بيانات مالية وتقنية", desc: "الرسوم والفواتير والمدفوعات والأقساط، وبيانات الجلسات والأجهزة وسجلات التدقيق والأخطاء اللازمة لتشغيل الخدمة وحمايتها." }
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <Database size={18} className="text-brand-violet dark:text-cyan-300 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-ink">{item.title}: </span>
                      <span className="text-ink-600">{item.desc}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section id="data-use" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">3. كيف نستخدم البيانات</h2>
              <ul className="space-y-3">
                {[
                  "تقديم الخدمة وتحسينها",
                  "التواصل معك بشأن حسابك",
                  "تقديم الدعم الفني",
                  "الالتزام بالمتطلبات القانونية",
                  "إجراءات أمنية ومنع الاحتيال"
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <CheckCircle2 size={18} className="text-success shrink-0 mt-0.5" />
                    <span className="text-ink-600">{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section id="data-isolation" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">4. عزل البيانات بين المؤسسات</h2>
              <div className="p-5 rounded-xl bg-paper-muted border border-line">
                <p className="flex items-start gap-3 text-ink-700 leading-relaxed">
                  <Lock size={20} className="text-ink-500 shrink-0 mt-0.5" />
                  بيانات كل مؤسسة منفصلة عن بيانات المؤسسات الأخرى. تتحقق المنصة من هوية المستخدم ودوره وانتمائه إلى المؤسسة قبل السماح بالوصول إلى بياناتها.
                </p>
              </div>
            </section>

            <section id="third-party" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">5. مشاركة البيانات مع أطراف ثالثة</h2>
              <p className="mb-4 leading-relaxed text-ink-600">
                لا نبيع البيانات الشخصية. قد تُعالج البيانات بواسطة مزودين تقنيين لازمين لتشغيل الخدمة، أو تُفصح عند وجود التزام قانوني أو موافقة مناسبة.
              </p>
              <ul className="space-y-3">
                {[
                  "مزودي الاستضافة وقواعد البيانات والبريد الإلكتروني عند تفعيله",
                  "الجهات المختصة عند وجود طلب أو التزام قانوني",
                  "أطراف أخرى بموافقة صاحب البيانات أو المؤسسة بحسب الحال"
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <Share2 size={18} className="text-ink-400 shrink-0 mt-0.5" />
                    <span className="text-ink-600">{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section id="security" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">6. الأمان</h2>
              <p className="leading-relaxed text-ink-600">
                تُحمى الاتصالات عبر HTTPS، وتُحفظ كلمات المرور بصورة مجزأة لا تتيح قراءتها مباشرة، وتُستخدم رموز وصول قصيرة العمر وملفات تعريف ارتباط httpOnly وصلاحيات بحسب الدور وسجلات تدقيق للإجراءات الحساسة. لا يعني ذلك إمكانية ضمان الحماية المطلقة من كل مخاطر الإنترنت.
              </p>
            </section>

            <section id="rights" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">7. حقوقك</h2>
              <ul className="space-y-3">
                {[
                  "طلب الاطلاع على بياناتك الشخصية وتصحيحها",
                  "تصحيح أي بيانات خاطئة",
                  "طلب حذف البيانات متى لم يوجد سبب قانوني أو تعاقدي للاحتفاظ بها",
                  "الاعتراض على استخدام بياناتك لأغراض تسويقية"
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <UserCheck size={18} className="text-brand-violet dark:text-cyan-300 shrink-0 mt-0.5" />
                    <span className="text-ink-600">{item}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-ink-600">لممارسة هذه الحقوق، تواصل أولًا مع إدارة مؤسستك بشأن البيانات التي تديرها، أو مع إدارة المنصة عبر بريد التواصل. قد يلزم التحقق من الهوية قبل تنفيذ الطلب.</p>
            </section>

            <section id="cookies" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">8. الكوكيز</h2>
              <div className="flex items-start gap-3 p-5 rounded-xl border border-line">
                <Cookie size={20} className="text-ink-500 shrink-0 mt-0.5" />
                <p className="leading-relaxed text-ink-600">
                  نستخدم ملفات تعريف ارتباط أساسية لجلسة تسجيل الدخول والأمان. لا نستخدمها للإعلانات.
                </p>
              </div>
            </section>

            <section id="changes" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">9. التغييرات على هذه السياسة</h2>
              <p className="leading-relaxed text-ink-600">
                قد تُحدَّث هذه السياسة عند تغير الخدمة أو المتطلبات القانونية، ويظهر تاريخ آخر تحديث أعلى الصفحة.
              </p>
            </section>

            <section id="contact" className="scroll-mt-24 pt-8 border-t border-line">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">10. التواصل</h2>
              <p className="mb-4 leading-relaxed text-ink-600">
                لأي استفسار بخصوص الخصوصية، تواصل معنا عبر:
              </p>
              {/* Added suppressHydrationWarning to ignore browser extension interference */}
              <ContactEmailLink showAddress className="inline-flex items-center gap-2 text-brand-violet dark:text-cyan-300 font-bold hover:underline" />
            </section>

          </div>
        </div>

        {/* Back Link */}
        <div className="mt-16 pt-8 border-t border-line">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-ink-500 hover:text-ink transition-colors">
            <ArrowRight size={16} />
            العودة للرئيسية
          </Link>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}