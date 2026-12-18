import Link from "next/link";
import { 
  FileText, ArrowRight, ShieldAlert, CheckCircle2, 
  Server 
} from "lucide-react";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { ContactEmailLink } from "@/components/landing/ContactEmailLink";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "الشروط والأحكام",
  description: "شروط استخدام المنصة للمؤسسات التعليمية.",
};

const SECTIONS = [
  { id: "acceptance", title: "1. قبول الشروط" },
  { id: "accounts", title: "2. الحسابات والتسجيل" },
  { id: "acceptable-use", title: "3. الاستخدام المقبول" },
  { id: "content", title: "4. مسؤولية المحتوى" },
  { id: "payment", title: "5. الاشتراك والدفع" },
  { id: "termination", title: "6. التعليق والإلغاء" },
  { id: "availability", title: "7. توفر الخدمة" },
  { id: "liability", title: "8. حدود المسؤولية" },
  { id: "ip", title: "9. الملكية الفكرية" },
  { id: "law", title: "10. القانون المعمول به" },
  { id: "contact", title: "11. التواصل" },
];

export default function TermsPage() {
  const lastUpdated = "١٨ ديسمبر ٢٠٢٦";

  return (
    <div className="min-h-screen bg-paper">
      <LandingNavbar />
      
      <main className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
        
        {/* Header */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-paper-muted text-ink-500 text-xs font-bold mb-4">
            <FileText size={14} />
            الوثائق القانونية
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-ink mb-4">
            شروط الاستخدام
          </h1>
          <p className="text-ink-500 flex items-center gap-2">
            آخر تحديث: <span className="font-bold text-ink">{lastUpdated}</span>
          </p>
        </div>

        {/* TL;DR Summary Box */}
        <div className="mb-16 p-6 md:p-8 rounded-2xl bg-brand-violet/10 border border-brand-violet/25">
          <h3 className="flex items-center gap-2 text-lg font-bold text-brand-violet dark:text-cyan-300 mb-3">
            <ShieldAlert size={20} />
            باختصار (الملخص)
          </h3>
          <p className="text-ink-700 leading-relaxed">
            المنصة مخصصة للمؤسسات التعليمية. المؤسسة مسؤولة عن المحتوى والبيانات التي تدخلها وعن إدارة حسابات مستخدميها. 
            لا توجد باقة مجانية أو تسجيل ذاتي؛ يبدأ الاشتراك بعد طلب عرض توضيحي ومراجعته واعتماده من صاحب المنصة، وقد تُمنح فترة تجريبية بقراره. 
            تُحدد مدة الاشتراك وإنهاؤه وتصدير البيانات والاحتفاظ بها في اتفاق الاشتراك أو ما تعلنه إدارة المنصة للمؤسسة.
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
            
            <section id="acceptance" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">1. قبول الشروط</h2>
              <p className="leading-relaxed text-ink-600">
                باستخدامك المنصة توافق على هذه الشروط. إذا لم توافق عليها، فلا تستخدم المنصة.
              </p>
            </section>

            <section id="accounts" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">2. الحسابات والتسجيل</h2>
              <p className="leading-relaxed text-ink-600">
                المنصة مخصصة للمؤسسات التعليمية، ولا يتوفر تسجيل ذاتي. تُنشأ حسابات المؤسسة ومستخدميها بعد اعتماد الاشتراك. كل مستخدم مسؤول عن سرية بيانات دخوله، والمؤسسة مسؤولة عن منح الصلاحيات وإلغائها.
              </p>
            </section>

            <section id="acceptable-use" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">3. الاستخدام المقبول</h2>
              <p className="mb-4 leading-relaxed text-ink-600">يُمنع استخدام المنصة من أجل:</p>
              <ul className="space-y-3">
                {[
                  "نشر محتوى غير قانوني أو مسيء",
                  "انتهاك حقوق الملكية الفكرية",
                  "محاولة اختراق أو تعطيل المنصة",
                  "استخدامها لأغراض غير تعليمية",
                  "مشاركة بيانات الدخول أو استخدام حساب مؤسسة أخرى"
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <CheckCircle2 size={18} className="text-danger shrink-0 mt-0.5" />
                    <span className="text-ink-600">{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section id="content" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">4. مسؤولية المحتوى</h2>
              <p className="leading-relaxed text-ink-600">
                المؤسسة مسؤولة عن المحتوى والبيانات التي تدخلها أو ترفعها، وعن امتلاك الحقوق والموافقات اللازمة لمعالجتها.
              </p>
            </section>

            <section id="payment" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">5. الاشتراك والدفع</h2>
              <ul className="space-y-3">
                {[
                  "الفترة التجريبية لا تُمنح تلقائيًا؛ يقرر صاحب المنصة منحها ومدتها عند اعتماد المؤسسة.",
                  "تظهر أسعار الباقة وعملتها ومدة الاشتراك في صفحة الأسعار واتفاق الاشتراك، وقد تختلف الأسعار بحسب الباقة والعملة.",
                  "لا يتغير سعر اشتراك قائم خلال مدته المتفق عليها إلا وفق اتفاق الاشتراك.",
                  "تُحدد سياسة الإلغاء والاسترداد في اتفاق الاشتراك أو العرض المعتمد للمؤسسة."
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <CheckCircle2 size={18} className="text-brand-violet dark:text-cyan-300 shrink-0 mt-0.5" />
                    <span className="text-ink-600">{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section id="termination" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">6. التعليق والإلغاء</h2>
              <p className="mb-4 leading-relaxed text-ink-600">
                يجوز تعليق الوصول عند انتهاء الاشتراك أو الفترة التجريبية، أو عند مخالفة هذه الشروط أو تعريض أمن المنصة أو بيانات مؤسسة أخرى للخطر.
              </p>
              <div className="p-5 rounded-xl bg-paper-muted border border-line">
                <p className="flex items-center gap-2 text-ink-700 font-medium">
                  <Server size={18} className="text-ink-500" />
                  تُحدد إمكانية تصدير البيانات ومدة الاحتفاظ بها بعد انتهاء الاشتراك في اتفاق الاشتراك.
                </p>
              </div>
            </section>

            <section id="availability" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">7. توفر الخدمة</h2>
              <p className="leading-relaxed text-ink-600">
                نسعى إلى إتاحة الخدمة باستمرار، لكن قد يحدث توقف للصيانة أو الطوارئ أو أسباب خارجة عن السيطرة المعقولة. لا تُعد هذه الشروط ضمانًا لنسبة توفر محددة ما لم ينص اتفاق الاشتراك على خلاف ذلك.
              </p>
            </section>

            <section id="liability" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">8. حدود المسؤولية</h2>
              <p className="leading-relaxed text-ink-600">
                تُحدد حدود المسؤولية والتعويض في اتفاق الاشتراك، ولا تحد هذه الشروط من أي مسؤولية لا يجوز استبعادها قانونًا.
              </p>
            </section>

            <section id="ip" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">9. الملكية الفكرية</h2>
              <p className="leading-relaxed text-ink-600">
                حقوق المنصة وبرمجياتها وتصميمها محفوظة لصاحبها. تبقى بيانات المؤسسة ومحتواها ملكًا للمؤسسة أو أصحاب الحقوق، وتُعالج فقط لتقديم الخدمة وإدارتها.
              </p>
            </section>

            <section id="law" className="scroll-mt-24">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">10. القانون المعمول به</h2>
              <p className="leading-relaxed text-ink-600">
                يُحدد القانون الواجب التطبيق وجهة فض النزاعات في اتفاق الاشتراك المبرم مع المؤسسة.
              </p>
            </section>

            <section id="contact" className="scroll-mt-24 pt-8 border-t border-line">
              <h2 className="mb-4 font-display text-2xl font-bold text-ink">11. التواصل</h2>
              <p className="mb-4 leading-relaxed text-ink-600">
                لأي استفسار بخصوص هذه الشروط، تواصل معنا عبر:
              </p>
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