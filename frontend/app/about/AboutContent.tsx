"use client";
import type { CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowLeft, BellRing, BookOpen, Briefcase, Building2, Check, CheckCircle2,
  GraduationCap, ListOrdered, ShieldCheck, Sparkles, Users, Wallet,
} from "lucide-react";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { ProductMock } from "@/components/landing/ProductMock";
import { StickyCta } from "@/components/landing/StickyCta";
import { TimetablePreview } from "@/components/landing/SchoolScenes";
import { CampusSkyline, HeroChips, SubjectTicker } from "@/components/landing/CampusScene";
import { usePlatformBranding } from "@/lib/api/platformBranding";

/** Icon per section position; owner-edited sections cycle through these. */
const SECTION_ICONS = [
  Building2, Briefcase, BookOpen, GraduationCap,
  BellRing, ListOrdered, Wallet, ShieldCheck,
];

const ROLES = [
  { icon: Building2, title: "مالك المؤسسة والإدارة", text: "متابعة الاشتراك والهوية والفصول والرسوم والتقارير من لوحة واحدة.", points: ["صلاحيات محددة لكل دور", "هوية بصرية مخصصة في الباقة الاحترافية"] },
  { icon: Users, title: "المعلم", text: "يسجّل الدخول برقم الجوال ويدير فصوله المسندة إليه وجدوله والحضور وبنك الأسئلة.", points: ["امتحانات بمؤقّت وتسليم تلقائي", "تصحيح موضوعي تلقائي ومراجعة للمقالي"] },
  { icon: GraduationCap, title: "الطالب", text: "يسجّل الدخول بكود الطالب وكلمة المرور، دون بريد إلكتروني، ويرى جدوله وواجباته ونتائجه المنشورة.", points: ["الجدول والحضور والامتحانات", "النتائج بعد التصحيح والنشر"] },
  { icon: BellRing, title: "ولي الأمر", text: "يسجّل الدخول برقم الجوال ويتابع أبناءه المرتبطين بحسابه: الحضور والنتائج المنشورة والرسوم.", points: ["إعلانات موجهة لأولياء الأمور", "تقديم أعذار الغياب ومتابعتها"] },
];

/** Honest capability facts — no invented customers or usage numbers. */
const FACTS = [
  ["٥ أدوار داخل المؤسسة", "مالك · إدارة · معلم · طالب · ولي أمر"],
  ["٤ أنواع أسئلة", "اختيار من متعدد · صح/خطأ · إجابة قصيرة · مقالي"],
  ["دخول دون بريد إجباري", "كود طالب ورقم جوال"],
  ["باقات مدفوعة", "دون باقة مجانية أو تسجيل ذاتي"],
];

export function AboutContent() {
  const { branding } = usePlatformBranding();
  const vars = { "--brand-primary": branding.primary_color } as CSSProperties;
  const introParagraphs = branding.about_intro
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="min-h-screen overflow-x-clip bg-paper pb-[calc(6.5rem+env(safe-area-inset-bottom))] text-ink md:pb-0"
      style={vars}
    >
      <LandingNavbar />

      {/* HERO — copy + product visual side by side (no text wall) */}
      <section className="relative isolate overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 -z-10 opacity-70"
          style={{
            background: `radial-gradient(ellipse at top right, ${branding.primary_color}26, transparent 55%), radial-gradient(ellipse at bottom left, ${branding.primary_color}1a, transparent 55%)`,
          }}
        />
        <div className="mx-auto grid min-w-0 grid-cols-1 max-w-7xl items-center gap-10 px-5 pb-14 pt-10 sm:px-8 sm:pt-16 lg:grid-cols-2 lg:pb-20">
          <div className="min-w-0">
            <span
              className="inline-flex items-center gap-2 rounded-full border border-line bg-paper-elevated/90 px-4 py-2 text-xs font-bold sm:text-sm"
              style={{ color: branding.primary_color }}
            >
              <Sparkles size={15} /> عن {branding.platform_name}
            </span>
            <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.3] sm:text-5xl">
              {branding.about_title.trim() || "عن المنصة"}
            </h1>
            {introParagraphs.map((p) => (
              <p key={p} className="mt-5 max-w-xl text-base leading-8 text-ink-500 sm:text-lg sm:leading-9">
                {p}
              </p>
            ))}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/request-demo"
                className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl px-7 font-bold text-white shadow-lg transition active:scale-[.98]"
                style={{ background: branding.primary_color }}
              >
                {branding.hero_cta_label} <ArrowLeft size={18} />
              </Link>
              <Link
                href="/#pricing"
                className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-line bg-paper-elevated px-7 font-bold transition active:scale-[.98]"
              >
                {branding.copy_texts.about_pricing_button}
              </Link>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-600">
              {["لا باقة مجانية ولا تسجيل ذاتي", branding.copy_texts.hero_point_student, branding.copy_texts.hero_point_staff].map((x) => (
                <li key={x} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={16} style={{ color: branding.primary_color }} />
                  {x}
                </li>
              ))}
            </ul>
          </div>
          <div className="wow-rise wow-rise-1 relative mx-auto w-full min-w-0 max-w-xl px-2 pt-6 sm:px-6">
            <div className="wow-arch absolute inset-x-0 top-0 -z-10 h-full border border-line" style={{ background: `linear-gradient(180deg, ${branding.primary_color}22, #f5b83d14 55%, transparent)` }} aria-hidden="true" />
            <HeroChips primaryColor={branding.primary_color} />
            <ProductMock
              platformName={branding.platform_name}
              logoUrl={branding.logo_url}
              primaryColor={branding.primary_color}
            />
            <CampusSkyline primaryColor={branding.primary_color} className="mx-auto mt-4 block h-24 w-full max-w-md sm:h-28" />
          </div>
        </div>
        <SubjectTicker primaryColor={branding.primary_color} />
      </section>

      {/* Honest capability strip */}
      <section className="border-y border-line bg-paper-muted/50">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-px px-5 py-6 text-center sm:px-8 lg:grid-cols-4">
          {FACTS.map(([a, b]) => (
            <div key={a} className="px-3 py-2">
              <p className="font-display text-lg font-extrabold sm:text-xl">{a}</p>
              <p className="mt-1 text-xs leading-5 text-ink-500">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ROLE CARDS */}
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
              {branding.copy_texts.about_roles_title}
            </h2>
            <p className="mt-4 leading-8 text-ink-500">
              {branding.copy_texts.about_roles_subtitle}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES.map((r) => (
              <article key={r.title} className="rounded-3xl border border-line bg-paper-elevated p-6 shadow-card">
                <span
                  className="grid h-12 w-12 place-items-center rounded-2xl text-white"
                  style={{ background: branding.primary_color }}
                >
                  <r.icon size={23} />
                </span>
                <h3 className="mt-5 font-display text-lg font-bold">{r.title}</h3>
                <p className="mt-2 text-sm leading-7 text-ink-500">{r.text}</p>
                <ul className="mt-4 space-y-2 text-sm font-medium">
                  {r.points.map((pt) => (
                    <li key={pt} className="flex gap-2">
                      <Check size={16} className="mt-1 shrink-0" style={{ color: branding.primary_color }} />
                      {pt}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          {/* timetable visual as product proof */}
          <div className="mx-auto mt-12 max-w-4xl">
            <h3 className="mb-4 text-center font-display text-xl font-bold">مثال على الجدول الأسبوعي</h3>
            <TimetablePreview />
          </div>
        </div>
      </section>

      {/* SECTIONS — owner-editable detail */}
      {branding.about_sections.length > 0 && (
        <section className="border-t border-line bg-paper-muted/40 py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <h2 className="mb-10 text-center font-display text-3xl font-extrabold">{branding.copy_texts.about_details_title}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {branding.about_sections.map((section, i) => {
                const Icon = SECTION_ICONS[i % SECTION_ICONS.length];
                return (
                  <article
                    key={`${section.title}-${i}`}
                    className="h-full rounded-3xl border border-line bg-paper-elevated p-6 shadow-card sm:p-7"
                  >
                    <span
                      className="grid h-12 w-12 place-items-center rounded-2xl text-white"
                      style={{ background: branding.primary_color }}
                    >
                      <Icon size={23} />
                    </span>
                    <h3 className="mt-5 font-display text-xl font-bold">{section.title}</h3>
                    {section.body && (
                      <p className="mt-3 whitespace-pre-line text-sm leading-8 text-ink-500 sm:text-base">
                        {section.body}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* FINAL CTA */}
      <section className="px-5 py-14 sm:px-8 sm:py-20">
        <div
          className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-6 py-14 text-center text-white sm:px-12"
          style={{ background: `linear-gradient(135deg, ${branding.primary_color}, #4c1d95)` }}
        >
          <GraduationCap className="mx-auto" size={42} />
          <h2 className="mt-5 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            {branding.final_cta_title}
          </h2>
          <p className="mx-auto mt-4 max-w-xl leading-8 text-white/80">
            {branding.final_cta_subtitle}
          </p>
          <Link
            href="/request-demo"
            className="mt-8 inline-flex min-h-14 items-center gap-2 rounded-2xl bg-white px-8 font-bold text-slate-950 transition active:scale-[.98]"
          >
            {branding.final_cta_label} <ArrowLeft size={18} />
          </Link>
          <CampusSkyline primaryColor={branding.primary_color} className="mx-auto mt-10 block h-28 w-full max-w-3xl sm:h-36" />
        </div>
      </section>

      <LandingFooter />
      <StickyCta primaryColor={branding.primary_color} />
    </main>
  );
}
