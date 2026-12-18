"use client";
import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, BellRing, BookOpen, Building2, Check, CheckCircle2, ChevronDown, ClipboardList, GraduationCap, Headset, Megaphone, MonitorSmartphone, QrCode, School, ShieldCheck, Sparkles, Users, Wallet, Zap } from "lucide-react";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { BulletinBoard, TimetablePreview } from "@/components/landing/SchoolScenes";
import { PricingSection } from "@/components/landing/PricingSection";
import { Reveal } from "@/components/landing/Motion";
import { ProductTour } from "@/components/landing/ProductTour";
import { StickyCta } from "@/components/landing/StickyCta";
import { CampusSkyline, SubjectTicker } from "@/components/landing/CampusScene";
import { PremiumHeroVisual } from "@/components/landing/PremiumHero";
import { InstallAppButton } from "@/components/layout/InstallAppButton";
import { usePlatformBranding } from "@/lib/api/platformBranding";

const roles = [
  { icon: GraduationCap, title: "صاحب المدرسة", text: "الاشتراك والهوية والسياسات والتقارير من لوحة واحدة.", points: ["هوية بصرية خاصة", "صلاحيات دقيقة", "متابعة الرسوم"] },
  { icon: Users, title: "الإدارة والمعلم", text: "الفصول والجدول والحضور وبنك الأسئلة والتصحيح بدون أوراق متناثرة.", points: ["حضور QR", "امتحانات بمؤقّت", "تصحيح تلقائي ومقالي"] },
  { icon: BookOpen, title: "الطالب", text: "يدخل بكود طالب بسيط — لا يحتاج بريدًا إلكترونيًا — ويرى جدوله ونتائجه.", points: ["دخول بالكود", "جدول وحضور", "نتائج فورية"] },
  { icon: BellRing, title: "ولي الأمر", text: "يدخل برقم جواله ويتابع أبناءه: الحضور والرسوم والإعلانات والأعذار.", points: ["دخول بالجوال", "إعلانات المدرسة", "أعذار غياب"] },
];
const modules = [
  { icon: ClipboardList, title: "الامتحانات وبنك الأسئلة", text: "اختيار من متعدد وصح/خطأ وقصير ومقالي، مؤقّت وتسليم تلقائي ومراجعة أسئلة قبل النشر." },
  { icon: QrCode, title: "الحضور والجدول", text: "جلسات حضور وQR وجدول أسبوعي واضح لكل فصل ومعلم وطالب." },
  { icon: Wallet, title: "الرسوم", text: "مطالبات ودفعات جزئية ومتأخرات، وولي الأمر يرى المستحق بوضوح." },
  { icon: Megaphone, title: "الإعلانات والرسائل", text: "إعلان للمدرسة كلها أو فصل أو أولياء الأمور، مع حالة قراءة وإشعارات." },
  { icon: BarChart3, title: "التقارير والدرجات", text: "دفتر درجات ونسب حضور ومتوسطات تساعد الإدارة على قرار سريع." },
  { icon: ShieldCheck, title: "عزل وأمان", text: "كل مدرسة معزولة عن غيرها، وصلاحيات حسب الدور، وروابط تفعيل لمرة واحدة." },
];
const steps = [
  ["اطلب عرضًا", "اختر الباقة وأرسل بيانات مؤسستك."],
  ["نراجع ونفعّل", "صاحب المنصة يعتمد الاشتراك أو التجربة التي يقررها."],
  ["جهّز مدرستك", "الفصول والمعلمون والطلاب — الطالب بكود، والمعلم وولي الأمر بالجوال."],
  ["اشتغل يوميًا", "جدول وحضور وامتحانات ورسوم وإعلانات من مكان واحد."],
];
const dayJourney = [
  ["٧:٣٠ صباحًا", "الإدارة تفتح اليوم", "ترى الحضور والغياب وجدول الحصص وتنبيهات اليوم من لوحة واحدة."],
  ["أثناء الحصة", "المعلم يسجّل ويشرح", "حضور QR وواجب جديد، والطلاب يرونه فورًا في حساباتهم."],
  ["وقت الامتحان", "الطالب يمتحن بكوده", "مؤقّت وتسليم تلقائي، والأسئلة الموضوعية تُصحح في اللحظة نفسها."],
  ["آخر اليوم", "ولي الأمر يطمئن", "نتيجة ابنه وحضوره والمستحق عليه — بلا مكالمات ولا أوراق ضائعة."],
];
const faqs = [
  ["هل توجد باقة مجانية أو تسجيل ذاتي؟", "لا. الباقات مدفوعة، والانضمام يبدأ بطلب عرض يراجعه صاحب المنصة، وهو من يقرر أي فترة تجريبية."],
  ["هل يحتاج الطالب بريدًا إلكترونيًا؟", "لا. الطالب يدخل بكود طالب وكلمة مرور، والمعلم وولي الأمر برقم الجوال. البريد اختياري."],
  ["هل تستطيع المدرسة استخدام اسمها وألوانها؟", "نعم، الهوية البصرية المخصصة متاحة في الباقة الاحترافية: الاسم والشعار ولونان يظهران في لوحتها وصفحتها العامة."],
  ["هل تعمل على الجوال؟", "نعم، الواجهة عربية RTL ومصممة للجوال أولًا، ويمكن تثبيتها كتطبيق على الشاشة الرئيسية."],
  ["كيف تُصحح الامتحانات؟", "الأسئلة الموضوعية تُصحح تلقائيًا، والمقالية يصححها المعلم، ثم تظهر النتيجة للطالب وولي الأمر."],
];

function Heading({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return <Reveal className="mx-auto mb-10 max-w-2xl text-center sm:mb-14">
    <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-paper-elevated px-4 py-2 text-sm font-bold" style={{ color: "var(--brand-primary)" }}><Sparkles size={15} />{eyebrow}</span>
    <h2 className="font-display text-3xl font-extrabold leading-tight text-ink sm:text-4xl">{title}</h2>
    <p className="mt-4 leading-8 text-ink-500">{text}</p>
  </Reveal>;
}

export default function LandingPage() {
  const { branding } = usePlatformBranding();
  const vars = { "--brand-primary": branding.primary_color } as CSSProperties;
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen overflow-x-clip bg-paper pb-[calc(6.5rem+env(safe-area-inset-bottom))] text-ink md:pb-0" style={vars}>
      <LandingNavbar />

      {/* HERO — premium international-school campus */}
      <section className="relative isolate overflow-hidden text-slate-950" style={{background:"radial-gradient(900px 520px at 85% -10%, rgba(124,58,237,.22), transparent 60%), radial-gradient(800px 600px at 0% 110%, rgba(37,99,235,.20), transparent 55%), linear-gradient(160deg,#eff6ff 0%,#f5f3ff 52%,#ecfeff 100%)"}}>
        <div className="pointer-events-none absolute inset-0 opacity-[.13]" style={{backgroundImage:"linear-gradient(rgba(37,99,235,.35) 1px,transparent 1px),linear-gradient(90deg,rgba(124,58,237,.35) 1px,transparent 1px)",backgroundSize:"72px 72px",maskImage:"radial-gradient(ellipse at center,black,transparent 75%)"}} aria-hidden="true"/>
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[1.02fr_.98fr] lg:pb-28 lg:pt-20">
          <div className="wow-rise text-center lg:text-start">
            <span className="inline-flex max-w-full items-center gap-2.5 rounded-full border border-blue-200 bg-white/80 px-4 py-2 text-xs font-extrabold tracking-wide text-blue-700 shadow-sm backdrop-blur sm:text-sm">
              <span className="h-2 w-2 shrink-0 rotate-45 bg-violet-500"/>{branding.hero_eyebrow}
            </span>
            <h1 className="mx-auto mt-7 max-w-[12ch] font-display text-[2.75rem] font-extrabold leading-[1.18] sm:text-6xl lg:mx-0 lg:text-[4.4rem] lg:leading-[1.15]">
              {branding.hero_title.split(" ").slice(0,-2).join(" ")}{" "}
              <span className="bg-gradient-to-l from-blue-600 via-violet-600 to-cyan-500 bg-clip-text text-transparent">{branding.hero_title.split(" ").slice(-2).join(" ")}</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-base leading-8 text-slate-600 sm:text-lg sm:leading-9 lg:mx-0">{branding.hero_subtitle}</p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Link href="/request-demo" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-blue-600 to-violet-600 px-8 font-extrabold text-white shadow-[0_18px_40px_-14px_rgba(124,58,237,.75)] transition hover:-translate-y-0.5 active:scale-[.98]">
                {branding.hero_cta_label} <ArrowLeft size={19}/>
              </Link>
              <Link href="#tour" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-white/85 px-8 font-extrabold text-blue-800 shadow-sm backdrop-blur transition hover:bg-white active:scale-[.98]">
                {branding.hero_secondary_label}
              </Link>
            </div>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-slate-500 lg:mx-0">بعد طلب العرض نراجع بيانات مؤسستك ونتواصل معك للتفعيل — لا يُنشأ حساب تلقائيًا.</p>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2.5 text-sm font-bold text-slate-700 lg:justify-start">
              {["الطالب يدخل بكود","المعلم وولي الأمر بالجوال","عربي RTL بالكامل"].map(x=>(
                <li key={x} className="inline-flex items-center gap-1.5"><CheckCircle2 size={17} className="text-violet-600"/>{x}</li>
              ))}
            </ul>
            <div className="mt-5 flex justify-center lg:justify-start"><InstallAppButton/></div>
          </div>
          <div className="wow-rise wow-rise-1 relative px-1 pt-4 sm:px-4">
            {branding.hero_image_url ? <div className="overflow-hidden rounded-[2rem] border border-white/70 shadow-[0_35px_80px_-30px_rgba(37,64,175,.45)]"><img src={branding.hero_image_url} alt="" className="aspect-[4/3] w-full object-cover" /></div> : <PremiumHeroVisual primaryColor={branding.primary_color}/>}
          </div>
        </div>
        <SubjectTicker primaryColor={branding.primary_color}/>
      </section>

      {/* Honest capability strip (no invented customers) */}
      <section className="border-b border-line bg-paper-elevated">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-px px-5 py-6 text-center sm:px-8 lg:grid-cols-4">
          {[["٥ أدوار", "مالك · إدارة · معلم · طالب · ولي أمر"], ["٤ أنواع أسئلة", "حتى المقالي بتصحيح المعلم"], ["دخول بلا بريد", "كود طالب ورقم جوال"], ["هوية خاصة", "اسم وشعار وألوان مدرستك"]].map(([a, b]) => (
            <div key={a} className="px-3 py-2"><p className="font-display text-xl font-extrabold sm:text-2xl">{a}</p><p className="mt-1 text-xs leading-5 text-ink-500">{b}</p></div>
          ))}
        </div>
      </section>


      {/* INSTITUTIONS + BENEFITS (ChatGPT mock language, honest claims) */}
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Heading eyebrow="مناسبة لمؤسستك" title={branding.institution_title} text={branding.institution_subtitle} />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {branding.institution_cards.map((card,i)=>{const icons=[School,Building2,BookOpen,GraduationCap];const grads=["from-blue-500 to-blue-700","from-violet-500 to-fuchsia-600","from-cyan-500 to-blue-600","from-indigo-500 to-violet-700"];const x={icon:icons[i%4],t:card.title,d:card.detail,c:grads[i%4]};return (
              <article key={x.t} className="rounded-[1.6rem] border border-blue-100 bg-white p-5 text-center shadow-[0_18px_40px_-28px_rgba(37,64,175,.55)] transition hover:-translate-y-1">
                <span className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-bl text-white shadow-lg ${x.c}`}><x.icon size={26}/></span>
                <h3 className="mt-4 font-display text-base font-extrabold sm:text-lg">{x.t}</h3><p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">{x.d}</p>
              </article>)})}
          </div>
          <div className="mt-6 grid gap-3 rounded-[1.8rem] border border-violet-100 bg-gradient-to-l from-blue-50 via-white to-violet-50 p-5 sm:grid-cols-2 lg:grid-cols-4">
            {branding.benefits.map((card,i)=>{const icons=[Zap,MonitorSmartphone,ShieldCheck,Headset];const x={icon:icons[i%4],t:card.title,d:card.detail};return (
              <div key={x.t} className="flex items-center gap-3 rounded-2xl bg-white/80 p-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-600"><x.icon size={20}/></span><span><b className="block text-sm">{x.t}</b><span className="text-xs text-slate-500">{x.d}</span></span></div>)})}
          </div>
        </div>
      </section>

      {/* DAY JOURNEY — one school day, four roles (brief: practical scenario) */}
      <section id="day-journey" className="scroll-mt-24 py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Heading eyebrow="سيناريو عملي" title="يوم واحد في مدرستك" text="من أول حصة لآخر إشعار: كل دور يعمل في مكانه، والمعلومة تنتقل وحدها." />
          <ol className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {dayJourney.map(([time, title, text], i) => (
              <li key={title} className="relative rounded-3xl border border-line bg-paper-elevated p-6">
                <span className="inline-flex rounded-full px-3 py-1 text-xs font-extrabold text-white" style={{ background: branding.primary_color }}>{time}</span>
                <h3 className="mt-4 font-display text-lg font-bold">{i + 1}. {title}</h3>
                <p className="mt-2 text-sm leading-7 text-ink-500">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ROLES — swipeable on mobile */}
      <section id="roles" className="scroll-mt-24 py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Heading eyebrow="تجربة لكل دور" title="كل شخص يرى ما يحتاجه فقط" text="صلاحيات وواجهات منفصلة للإدارة والمعلم والطالب وولي الأمر — بلا فوضى وبلا بيانات زائدة." />
          <p className="mb-4 text-center text-sm font-semibold text-ink-500 lg:hidden" aria-hidden="true">اسحب لترى كل الأدوار ←</p>
        </div>
        <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 [scrollbar-width:none] sm:px-8 lg:mx-auto lg:grid lg:max-w-7xl lg:grid-cols-4 lg:overflow-visible">
          {roles.map((r) => (
            <article key={r.title} className="w-[82vw] max-w-sm shrink-0 snap-center rounded-[1.75rem] border border-line bg-paper-elevated p-6 shadow-card transition hover:-translate-y-1.5 hover:shadow-xl lg:w-auto">
              <span className="wow-arch grid h-14 w-12 place-items-center text-white shadow-lg" style={{ background: `linear-gradient(180deg, ${branding.primary_color}, #0d263f)` }}><r.icon size={23} /></span>
              <h3 className="mt-5 font-display text-xl font-bold">{r.title}</h3>
              <p className="mt-2 text-sm leading-7 text-ink-500">{r.text}</p>
              <ul className="mt-4 space-y-2 text-sm font-medium">{r.points.map((p) => <li key={p} className="flex gap-2"><Check size={16} className="mt-1 shrink-0" style={{ color: branding.primary_color }} />{p}</li>)}</ul>
            </article>
          ))}
        </div>
      </section>

      {/* PRODUCT TOUR by role (labeled preview, not a screenshot) */}
      <section id="tour" className="scroll-mt-24 pb-16 sm:pb-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Heading eyebrow="جولة داخل المنصة" title="شاهد يوم كل دور" text="اختر الدور لترى ما يفتحه أولًا كل صباح، وما لا يراه أبدًا." />
          <ProductTour primaryColor={branding.primary_color} />
        </div>
      </section>

      {/* MODULES */}
      <section id="features" className="scroll-mt-24 border-y border-line bg-paper-muted/40 py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Heading eyebrow="وحدات المنصة" title="من الجدول إلى النتيجة" text="أدوات يومية مترابطة، لا تطبيقات منفصلة: ما يُسجّل في الحضور والامتحان يصل للإدارة وولي الأمر." />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((m) => (
              <article key={m.title} className="rounded-3xl border border-line bg-paper-elevated p-6 transition hover:-translate-y-1 hover:shadow-card-hover">
                <span className="grid h-11 w-11 place-items-center rounded-2xl" style={{ background: `${branding.primary_color}1a`, color: branding.primary_color }}><m.icon size={21} /></span>
                <h3 className="mt-4 font-display text-lg font-bold">{m.title}</h3>
                <p className="mt-2 text-sm leading-7 text-ink-500">{m.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SCHOOL DAY: timetable + editable announcements board */}
      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Heading eyebrow="يوم دراسي كامل" title="الجدول والإعلانات كما يعرفهما فريقك" text="جدول أسبوعي ملوّن بالمواد، ولوحة إعلانات يحرّرها صاحب المنصة من لوحته وتظهر هنا فورًا." />
          <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
            <TimetablePreview />
            <BulletinBoard notes={branding.announcements.map((a) => ({ t: a.title, d: a.detail }))} />
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="scroll-mt-24 border-y border-line bg-paper-muted/40 py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Heading eyebrow="كيف تبدأ" title="أربع خطوات واضحة" text="لا تسجيل ذاتي ولا باقة مجانية: الانضمام بمراجعة صاحب المنصة حتى تبدأ مدرستك بإعداد صحيح." />
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(([t, d], i) => (
              <li key={t} className="rounded-3xl border border-line bg-paper-elevated p-6">
                <span className="grid h-10 w-10 place-items-center rounded-full font-display font-extrabold text-white" style={{ background: branding.primary_color }}>{i + 1}</span>
                <h3 className="mt-4 font-display text-lg font-bold">{t}</h3><p className="mt-2 text-sm leading-7 text-ink-500">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <PricingSection />

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 py-16 sm:py-24">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <Heading eyebrow="الأسئلة الشائعة" title="قبل أن تطلب العرض" text="إجابات صريحة عن الاشتراك والدخول والهوية والجوال." />
          <div className="space-y-3">
            {faqs.map(([q, a], i) => (
              <details key={q} open={i === 0} className="group rounded-2xl border border-line bg-paper-elevated">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 p-5 font-bold marker:hidden [&::-webkit-details-marker]:hidden">{q}<ChevronDown className="shrink-0 transition group-open:rotate-180" size={18} /></summary>
                <p className="border-t border-line p-5 text-sm leading-8 text-ink-500">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="px-5 pb-16 sm:px-8 sm:pb-24">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] px-6 py-14 text-center text-white sm:px-12" style={{ background: `linear-gradient(135deg, ${branding.primary_color}, #0d263f)` }}>
          <GraduationCap className="mx-auto" size={42} />
          <h2 className="mt-5 font-display text-3xl font-extrabold leading-tight sm:text-4xl">{branding.final_cta_title}</h2>
          <p className="mx-auto mt-4 max-w-xl leading-8 text-white/80">{branding.final_cta_subtitle}</p>
          <Link href="/request-demo" className="mt-8 inline-flex min-h-14 items-center gap-2 rounded-2xl bg-white px-8 font-bold text-slate-950 shadow-xl transition hover:-translate-y-0.5 active:scale-[.98]">{branding.final_cta_label} <ArrowLeft size={18} /></Link>
          <CampusSkyline primaryColor={branding.primary_color} className="mx-auto mt-10 block h-28 w-full max-w-3xl sm:h-36" />
        </div>
      </section>

      <LandingFooter />

      <StickyCta primaryColor={branding.primary_color} />
    </main>
  );
}
