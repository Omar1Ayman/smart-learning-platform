"use client";
import { Bell } from "lucide-react";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { HERO_STUDENT_IMAGE } from "./heroStudentImage";

/** Real school photo hero (no cartoon classroom). Admin hero image wins. */
export function ClassroomHero({
  title = "أهلًا بكم في مدرستنا",
  subtitle = "اليوم: الحصة الأولى · رياضيات",
}: {
  title?: string;
  subtitle?: string;
}) {
  const { branding } = usePlatformBranding();
  return (
    <div className="relative mx-auto w-full max-w-2xl select-none overflow-hidden rounded-3xl border border-line shadow-card-hover">
      <img src={branding.hero_image_url || HERO_STUDENT_IMAGE} alt="طالب يتعلم في مدرسة حديثة" className="aspect-[16/9] w-full object-cover object-center" />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-5 pt-14 text-white sm:p-7 sm:pt-16">
        <p className="font-display text-xl font-extrabold leading-snug sm:text-3xl">{title}</p>
        <p className="mt-1 text-sm text-white/85 sm:text-base">{subtitle}</p>
      </div>
    </div>
  );
}

const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"];
const COL = [
  "border-s-[#2563eb] bg-[#2563eb]/10",
  "border-s-[#102a43] bg-[#102a43]/10 dark:border-s-slate-300 dark:bg-slate-300/10",
  "border-s-cyan-500 bg-cyan-500/10",
  "border-s-cyan-700 bg-cyan-700/10",
  "border-s-slate-500 bg-slate-500/10",
];
const GRID: [string, number][][] = [
  [["رياضيات", 0], ["عربي", 1], ["علوم", 2], ["إنجليزي", 3], ["حاسب", 4]],
  [["عربي", 1], ["علوم", 2], ["رياضيات", 0], ["دراسات", 4], ["إنجليزي", 3]],
  [["علوم", 2], ["رياضيات", 0], ["إنجليزي", 3], ["عربي", 1], ["رسم", 4]],
  [["إنجليزي", 3], ["دراسات", 4], ["عربي", 1], ["رياضيات", 0], ["علوم", 2]],
];
const TIMES = ["٨:٠٠", "٩:٠٠", "١١:٠٠", "١٢:٠٠"];

/** Weekly timetable preview, coloured like exercise-book covers. */
export function TimetablePreview() {
  return (
    <div className="notebook-card school-ruled overflow-hidden p-3 sm:p-6" aria-label="جدول حصص توضيحي">
      <div>
        <div className="grid grid-cols-[2.4rem_repeat(5,minmax(0,1fr))] gap-1 text-center text-[10px] sm:grid-cols-[3.5rem_repeat(5,minmax(0,1fr))] sm:gap-2 sm:text-xs font-bold text-ink-600 sm:text-sm">
          <span />
          {DAYS.map((d) => (
            <span key={d} className="rounded-lg bg-paper-elevated py-2 shadow-sm">{d}</span>
          ))}
        </div>
        {GRID.map((row, r) => (
          <div key={r} className="mt-1.5 grid grid-cols-[2.4rem_repeat(5,minmax(0,1fr))] gap-1 sm:mt-2 sm:grid-cols-[3.5rem_repeat(5,minmax(0,1fr))] sm:gap-2">
            <span className="grid place-items-center text-xs font-semibold text-ink-500" dir="ltr">{TIMES[r]}</span>
            {row.map(([name, c], i) => (
              <div key={i} className={`truncate rounded-lg border border-line border-s-4 px-1 py-2 text-center text-[10px] font-bold text-ink sm:px-2 sm:py-2.5 sm:text-sm ${COL[c]}`}>
                {name}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="mt-4 text-center text-[11px] text-ink-400">جدول توضيحي ببيانات افتراضية</p>
    </div>
  );
}

const NOTES = [
  { t: "اجتماع أولياء الأمور", d: "الخميس القادم · ٥ مساءً", c: "bg-[#fff3a8]", r: "-rotate-2" },
  { t: "بدء الامتحانات الشهرية", d: "الأسبوع المقبل", c: "bg-[#bfe3ff]", r: "rotate-1" },
  { t: "رحلة إلى المتحف", d: "الصف الثاني · الأحد", c: "bg-[#ffc9d6]", r: "rotate-2" },
  { t: "يوم الرياضة المدرسي", d: "الأربعاء · في الفناء", c: "bg-[#c8f0c4]", r: "-rotate-1" },
];

/** Cork bulletin board with pinned announcements. */
export function BulletinBoard({ notes }: { notes?: { t: string; d: string }[] }) {
  const items = notes?.length
    ? notes.map((n, i) => ({ ...NOTES[i % NOTES.length], t: n.t, d: n.d }))
    : NOTES;
  return (
    <div
      className="relative rounded-2xl border-8 border-[#b98a54] p-4 sm:border-[10px] sm:p-8 shadow-card-hover dark:border-[#7a5b36] sm:p-8"
      style={{
        backgroundColor: "#c99a62",
        backgroundImage:
          "radial-gradient(rgba(120,80,40,.35) 1px, transparent 1.5px), radial-gradient(rgba(255,255,255,.18) 1px, transparent 1.5px)",
        backgroundSize: "14px 14px, 22px 22px",
        backgroundPosition: "0 0, 7px 9px",
      }}
      aria-label="لوحة إعلانات توضيحية"
    >
      <div className="mb-5 inline-flex items-center gap-2 rounded-md bg-white/90 px-3 py-1.5 text-sm font-bold text-[#16244a] shadow">
        <Bell size={16} aria-hidden="true" /> لوحة إعلانات المدرسة
      </div>
      <div className="grid gap-4 min-[430px]:grid-cols-2 sm:gap-5">
        {items.map((n, i) => (
          <div key={`${n.t}-${i}`} className={`relative rounded-sm p-4 pt-6 text-[#2b2b2b] shadow-lg ${n.c} ${n.r}`}>
            <span className="absolute start-1/2 top-1.5 h-3 w-3 -translate-x-1/2 rounded-full bg-red-600 shadow ring-2 ring-red-300" aria-hidden="true" />
            <p className="font-display text-base font-bold">{n.t}</p>
            <p className="mt-1 text-sm opacity-80">{n.d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
