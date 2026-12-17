"use client";
import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, BellRing, BookOpen, CalendarDays, Check, CheckCircle2, ChevronDown, ClipboardList, GraduationCap, KeyRound, Megaphone, QrCode, ShieldCheck, Smartphone, Sparkles, Users, Wallet } from "lucide-react";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { BulletinBoard, TimetablePreview } from "@/components/landing/SchoolScenes";
import { PricingSection } from "@/components/landing/PricingSection";
import { Reveal } from "@/components/landing/Motion";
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
  const vars = { "--brand-primary": branding.primary_color, "--brand-accent": branding.accent_color } as CSSProperties;
  return (
    <main className="min-h-screen overflow-x-clip bg-paper pb-24 text-ink md:pb-0" style={vars}>
      <LandingNavbar />

      {/* HERO — value first, product visual, one primary CTA */}
      <section className="relative isolate overflow-hidden">
        <div className="pointer-events-none absolute inset-0 -z-10 opacity-70" style={{ background: `radial-gradient(ellipse at top right, ${branding.accent_color}33, transparent 55%), radial-gradient(ellipse at bottom left, ${branding.primary_color}30, transparent 55%)` }} />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-14 pt-10 sm:px-8 sm:pt-16 lg:grid-cols-2 lg:pb-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper-elevated/90 px-4 py-2 text-xs font-bold sm:text-sm" style={{ color: branding.primary_color }}>
              <Smartphone size={15} /> {branding.hero_eyebrow}
            </span>
            <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.3] sm:text-5xl lg:text-6xl">{branding.hero_title}</h1>
            <p className="mt-5 max-w-xl text-base leading-8 text-ink-500 sm:text-lg sm:leading-9">{branding.hero_subtitle}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/request-demo" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl px-7 font-bold text-white shadow-lg transition active:scale-[.98]" style={{ background: branding.primary_color }}>
                اطلب عرضًا توضيحيًا <ArrowLeft size={18} />
              </Link>
              <Link href="#pricing" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-line bg-paper-elevated px-7 font-bold transition active:scale-[.98]">
                شاهد الباقات <ChevronDown size={17} />
              </Link>
            </div>
            <InstallAppButton />
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-600">
              {["الطالب يدخل بكود", "المعلم وولي الأمر بالجوال", "عربي RTL بالكامل"].map((x) => (
                <li key={x} className="inline-flex items-center gap-1.5"><CheckCircle2 size={16} style={{ color: branding.primary_color }} />{x}</li>
              ))}
            </ul>
          </div>

          {/* Original product visual: app-like dashboard card */}
          <div className="relative mx-auto w-full max-w-xl" role="img" aria-label="معاينة توضيحية للوحة المنصة على الجوال والحاسوب">
            <div className="rounded-[2rem] border border-line bg-paper-elevated p-4 shadow-card-hover sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl font-display font-extrabold text-white" style={{ background: `linear-gradient(135deg, ${branding.primary_color}, ${branding.accent_color})` }}>{branding.platform_name.charAt(0)}</span>
                  <div><p className="font-display font-bold">{branding.platform_name}</p><p className="text-xs text-ink-500">لوحة اليوم · مدرسة تجريبية</p></div>
                </div>
                <span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: branding.accent_color }}>مباشر</span>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                {[["الحضور اليوم", "٩٤٪"], ["امتحان جارٍ", "١"], ["إعلانات", "٣"]].map(([a, b]) => (
                  <div key={a} className="rounded-2xl bg-paper-muted p-3"><p className="font-display text-xl font-extrabold sm:text-2xl">{b}</p><p className="mt-1 text-[11px] text-ink-500 sm:text-xs">{a}</p></div>
                ))}
              </div>
              <div className="mt-4 space-y-3">
                {[
                  { icon: CalendarDays, t: "الحصة القادمة", d: "رياضيات · الصف الأول · ٩:٠٠" },
                  { icon: ClipboardList, t: "امتحان العلوم", d: "يُصحح تلقائيًا · النتيجة فور التسليم" },
                  { icon: KeyRound, t: "دخول بلا بريد", d: "كود للطالب · جوال للمعلم وولي الأمر" },
                ].map((r) => (
                  <div key={r.t} className="flex items-center gap-3 rounded-2xl border border-line p-3.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: branding.primary_color }}><r.icon size={19} /></span>
                    <div className="min-w-0"><p className="truncate text-sm font-bold">{r.t}</p><p className="truncate text-xs text-ink-500">{r.d}</p></div>
                    <Check className="ms-auto shrink-0 text-success" size={18} />
                  </div>
                ))}
              </div>
              <div className="mt-5 grid grid-cols-5 gap-1 rounded-2xl bg-paper-muted p-2 text-center text-[10px] font-bold text-ink-500" aria-hidden="true">
                {["الرئيسية", "الطلاب", "الحضور", "الجدول", "الإشعارات"].map((x, i) => (
                  <span key={x} className={`rounded-xl px-1 py-2 ${i === 0 ? "text-white" : ""}`} style={i === 0 ? { background: branding.primary_color } : undefined}>{x}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Honest capability strip (no invented customers) */}
      <section className="border-y border-line bg-paper-muted/50">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-px px-5 py-6 text-center sm:px-8 lg:grid-cols-4">
          {[["٥ أدوار", "مالك · إدارة · معلم · طالب · ولي أمر"], ["٤ أنواع أسئلة", "حتى المقالي بتصحيح المعلم"], ["دخول بلا بريد", "كود طالب ورقم جوال"], ["هوية خاصة", "اسم وشعار وألوان مدرستك"]].map(([a, b]) => (
            <div key={a} className="px-3 py-2"><p className="font-display text-lg font-extrabold sm:text-xl">{a}</p><p className="mt-1 text-xs leading-5 text-ink-500">{b}</p></div>
          ))}
        </div>
      </section>

      {/* ROLES — swipeable on mobile */}
      <section id="roles" className="scroll-mt-24 py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Heading eyebrow="تجربة لكل دور" title="كل شخص يرى ما يحتاجه فقط" text="صلاحيات وواجهات منفصلة للإدارة والمعلم والطالب وولي الأمر — بلا فوضى وبلا بيانات زائدة." />
        </div>
        <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 [scrollbar-width:none] sm:px-8 lg:mx-auto lg:grid lg:max-w-7xl lg:grid-cols-4 lg:overflow-visible">
          {roles.map((r) => (
            <article key={r.title} className="w-[82vw] max-w-sm shrink-0 snap-center rounded-3xl border border-line bg-paper-elevated p-6 shadow-card lg:w-auto">
              <span className="grid h-12 w-12 place-items-center rounded-2xl text-white" style={{ background: branding.primary_color }}><r.icon size={23} /></span>
              <h3 className="mt-5 font-display text-xl font-bold">{r.title}</h3>
              <p className="mt-2 text-sm leading-7 text-ink-500">{r.text}</p>
              <ul className="mt-4 space-y-2 text-sm font-medium">{r.points.map((p) => <li key={p} className="flex gap-2"><Check size={16} className="mt-1 shrink-0" style={{ color: branding.accent_color }} />{p}</li>)}</ul>
            </article>
          ))}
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
                <span className="grid h-10 w-10 place-items-center rounded-full font-display font-extrabold text-white" style={{ background: i % 2 ? branding.accent_color : branding.primary_color }}>{i + 1}</span>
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
          <h2 className="mt-5 font-display text-3xl font-extrabold leading-tight sm:text-4xl">جاهز ترى مدرستك منظمة؟</h2>
          <p className="mx-auto mt-4 max-w-xl leading-8 text-white/80">اطلب عرضًا توضيحيًا وسنراجع احتياج مؤسستك والباقة المناسبة معك.</p>
          <Link href="/request-demo" className="mt-8 inline-flex min-h-14 items-center gap-2 rounded-2xl bg-white px-8 font-bold text-slate-950 transition active:scale-[.98]">اطلب عرضًا توضيحيًا <ArrowLeft size={18} /></Link>
        </div>
      </section>

      <LandingFooter />

      {/* App-like sticky CTA on phones */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper-elevated/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-lg gap-3">
          <Link href="/request-demo" className="flex min-h-12 flex-1 items-center justify-center rounded-2xl font-bold text-white active:scale-[.98]" style={{ background: branding.primary_color }}>اطلب عرضًا</Link>
          <Link href="/login" className="flex min-h-12 flex-1 items-center justify-center rounded-2xl border border-line font-bold active:scale-[.98]">تسجيل الدخول</Link>
        </div>
      </div>
    </main>
  );
}
