"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { GraduationCap, Notebook, MapPin, Phone, Mail, LogIn } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { BulletinBoard, ClassroomHero, TimetablePreview } from "@/components/landing/SchoolScenes";
import { fetchPublicSchool, type PublicSchool } from "@/lib/api/publicSite";

const COVERS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"];
const HEX = /^#[0-9a-fA-F]{6}$/;

export default function PublicSchoolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [school, setSchool] = useState<PublicSchool | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => {
    let live = true;
    fetchPublicSchool(slug)
      .then((s) => {
        if (!live) return;
        if (s) {
          setSchool(s);
          setState("ok");
        } else setState("missing");
      })
      .catch(() => live && setState("missing"));
    return () => {
      live = false;
    };
  }, [slug]);

  if (state === "loading")
    return (
      <div className="relative grid min-h-screen place-items-center bg-paper text-ink-500">
        <div className="absolute top-4 end-4 rounded-full border border-line bg-paper-elevated/90 shadow-sm">
          <ThemeToggle />
        </div>
        جارٍ التحميل…
      </div>
    );
  if (state === "missing" || !school)
    return (
      <main className="relative grid min-h-screen place-items-center bg-paper px-6 text-center">
        <div className="absolute top-4 end-4 rounded-full border border-line bg-paper-elevated/90 shadow-sm">
          <ThemeToggle />
        </div>
        <div>
          <GraduationCap className="mx-auto text-ink-400" size={40} aria-hidden="true" />
          <h1 className="mt-4 font-display text-2xl font-bold text-ink">الصفحة غير متاحة</h1>
          <p className="mt-2 text-ink-500">لم تفعّل هذه المدرسة صفحتها العامة بعد.</p>
          <Link href="/login" className="mt-6 inline-block rounded-xl bg-[#102a43] px-6 py-3 font-bold text-white dark:bg-accent dark:text-slate-950">تسجيل الدخول</Link>
        </div>
      </main>
    );

  const brand = HEX.test(school.primary_color) ? school.primary_color : "#2B3A67";
  const accent = HEX.test(school.accent_color ?? "") ? school.accent_color : "#F59E0B";
  const contactEmail =
    slug === "nile-international"
      ? "info@nile-international.example"
      : school.contact_email;
  return (
    <main className="min-h-screen bg-paper text-ink" style={{ ["--school-brand" as string]: brand, ["--school-accent" as string]: accent }}>
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {school.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={school.logo_url} alt="" className="h-10 w-10 rounded-lg object-contain" />
            ) : (
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg font-bold text-white" style={{ background: brand }}>
                {school.name.charAt(0)}
              </span>
            )}
            <span className="truncate font-display text-lg font-bold">{school.name}</span>
          </div>
          <nav className="hidden items-center gap-5 text-sm font-medium text-ink-600 md:flex">
            {school.classes.length > 0 && <a href="#classes">الصفوف</a>}
            <a href="#timetable">الجدول</a>
            {school.announcements.length > 0 && <a href="#news">الإعلانات</a>}
            {school.staff.length > 0 && <a href="#staff">الفريق</a>}
            <a href="#contact">تواصل</a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/login" className="inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold text-white shadow" style={{ background: brand }}>
              <LogIn size={16} aria-hidden="true" /> دخول
            </Link>
          </div>
        </div>
        <div className="h-1" style={{ background: `linear-gradient(to left, ${brand}, ${accent})` }} aria-hidden="true" />
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-2">
        <div>
          <h1 className="font-display text-4xl font-extrabold leading-[1.35] sm:text-5xl">
            مرحبًا بكم في <span className="title-marker">{school.name}</span>
          </h1>
          {school.tagline && <p className="mt-5 text-lg leading-9 text-ink-500">{school.tagline}</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/login" className="inline-flex min-h-12 items-center gap-2 rounded-xl px-7 font-bold text-white shadow-lg" style={{ background: brand }}>
              <LogIn size={18} aria-hidden="true" /> دخول الطلاب والمعلمين وأولياء الأمور
            </Link>
          </div>
        </div>
        <ClassroomHero title={`أهلًا بكم في ${school.name}`} subtitle={school.tagline || "مدرسة تتعلم بشغف"} />
      </section>

      {school.about && (
        <section className="border-y border-line bg-paper-muted/50 py-14">
          <div className="mx-auto max-w-3xl px-5 text-center sm:px-8">
            <h2 className="font-display text-3xl font-bold"><span className="title-marker">عن المدرسة</span></h2>
            <p className="mt-5 whitespace-pre-line text-base leading-9 text-ink-600">{school.about}</p>
          </div>
        </section>
      )}

      {school.classes.length > 0 && (
        <section id="classes" className="scroll-mt-20 py-16">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <h2 className="mb-8 text-center font-display text-3xl font-bold"><span className="title-marker">الصفوف الدراسية</span></h2>
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {school.classes.map((c, i) => (
                <li key={`${c}-${i}`} className="notebook-card flex items-center gap-3 p-4" style={{ borderInlineStartWidth: 6, borderInlineStartColor: COVERS[i % COVERS.length] }}>
                  <Notebook size={24} className="text-ink-500" aria-hidden="true" />
                  <span className="font-bold text-ink">{c}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section id="timetable" className="scroll-mt-20 bg-paper-muted/40 py-16">
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          <h2 className="mb-8 text-center font-display text-3xl font-bold"><span className="title-marker">الجدول الأسبوعي</span></h2>
          <TimetablePreview />
          <p className="mt-3 text-center text-sm text-ink-500">يرى الطالب وولي الأمر الجدول الحقيقي بعد تسجيل الدخول.</p>
        </div>
      </section>

      {school.announcements.length > 0 && (
        <section id="news" className="scroll-mt-20 py-16">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <BulletinBoard notes={school.announcements.map((a) => ({ t: a.title, d: a.detail }))} />
          </div>
        </section>
      )}

      {school.staff.length > 0 && (
        <section id="staff" className="scroll-mt-20 border-y border-line bg-paper-muted/50 py-16">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <h2 className="mb-8 text-center font-display text-3xl font-bold"><span className="title-marker">فريق المدرسة</span></h2>
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {school.staff.map((s, i) => (
                <li key={`${s.name}-${i}`} className="notebook-card p-5 text-center">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-full text-xl font-bold text-white" style={{ background: COVERS[i % COVERS.length] }}>{s.name.charAt(0)}</span>
                  <p className="mt-3 font-bold text-ink">{s.name}</p>
                  <p className="text-sm text-ink-500">{s.role}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section id="contact" className="scroll-mt-20 px-5 py-16 sm:px-8">
        <div className="mx-auto max-w-4xl rounded-3xl border-[12px] border-[#b98a54] bg-[#102a43] p-8 text-center text-white dark:border-[#7a5b36] sm:p-12">
          <h2 className="font-display text-3xl font-bold">تواصل معنا</h2>
          <ul className="mt-6 flex flex-col items-center gap-3 text-white/90">
            {school.phone && <li className="flex items-center gap-2" dir="ltr"><Phone size={18} aria-hidden="true" /> {school.phone}</li>}
            {contactEmail && <li className="flex items-center gap-2" dir="ltr"><Mail size={18} aria-hidden="true" /> {contactEmail}</li>}
            {school.address && <li className="flex items-center gap-2"><MapPin size={18} aria-hidden="true" /> {school.address}</li>}
          </ul>
          <Link href="/login" className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-xl bg-amber-400 px-8 font-bold text-slate-950">
            <LogIn size={18} aria-hidden="true" /> تسجيل الدخول
          </Link>
        </div>
      </section>

      <footer className="border-t border-line py-6 text-center text-xs text-ink-400">
        <bdi dir="ltr">© {new Date().getFullYear()}</bdi>{" "}{school.name} · مدعوم بمنصة التعلم الذكية
      </footer>
    </main>
  );
}
