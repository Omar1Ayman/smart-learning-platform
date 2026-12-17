import { Apple, BookOpen, Backpack, Bell, Calculator, Clock, Pencil, Ruler, Sun } from "lucide-react";

/** A classroom wall: window, wall clock, chalkboard on a wooden frame, desk with books. */
export function ClassroomHero({
  title = "أهلًا بكم في مدرستنا",
  subtitle = "اليوم: الحصة الأولى · رياضيات",
}: {
  title?: string;
  subtitle?: string;
}) {
  return (
    <div
      className="relative mx-auto w-full max-w-2xl select-none overflow-hidden rounded-3xl border border-line shadow-card-hover"
      role="img"
      aria-label="رسم توضيحي لفصل دراسي: سبورة ونافذة وساعة ومكتب"
    >
      {/* wall */}
      <div className="relative bg-[#f6ead2] px-4 pb-0 pt-5 dark:bg-[#2a2f3a] sm:px-8 sm:pt-8">
        <div className="absolute inset-x-0 top-0 h-2 school-stripe" aria-hidden="true" />
        {/* window + clock row */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="grid h-20 w-28 grid-cols-2 gap-1 rounded-lg border-4 border-[#b98a54] bg-[#8fd0f0] p-1 dark:border-[#7a5b36] dark:bg-[#1b2f55] sm:h-24 sm:w-36">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="relative overflow-hidden rounded-sm bg-white/30 dark:bg-white/5">
                {i === 0 && <Sun className="absolute start-1 top-1 text-amber-300" size={22} aria-hidden="true" />}
              </div>
            ))}
          </div>
          <div className="mt-1 flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#b98a54] bg-white text-ink shadow-md dark:border-[#7a5b36] dark:bg-[#e8e4da] sm:h-20 sm:w-20">
            <Clock size={34} className="text-[#16244a]" aria-hidden="true" />
          </div>
        </div>

        {/* chalkboard */}
        <div className="relative rounded-xl border-[10px] border-[#b98a54] bg-[#102a43] p-4 shadow-xl dark:border-[#7a5b36] dark:bg-[#0d2138] sm:p-6">
          <p className="font-display text-xl font-bold leading-snug text-white/95 sm:text-3xl">
            {title}
          </p>
          <p className="mt-1 text-sm text-white/70 sm:text-base">{subtitle}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-white/85">
            <span className="font-mono text-base sm:text-lg" dir="ltr">٣ × ٤ = ١٢</span>
            <span className="font-mono text-base sm:text-lg" dir="ltr">٧ + ٨ = ١٥</span>
            <span className="inline-flex items-center gap-1 text-sm text-amber-200">
              <Pencil size={15} aria-hidden="true" /> الواجب: صفحة ٤٢
            </span>
          </div>
          <div className="mt-4 flex h-1.5 w-24 rounded-full bg-white/70" aria-hidden="true" />
          {/* chalk tray */}
          <div className="absolute -bottom-3 start-6 h-2.5 w-14 rotate-0 rounded-full bg-white/90" aria-hidden="true" />
          <div className="absolute -bottom-3 start-24 h-2.5 w-8 rounded-full bg-amber-200" aria-hidden="true" />
        </div>

        {/* desk */}
        <div className="relative mt-8 flex items-end justify-between gap-2 px-1 sm:px-4">
          <div className="flex items-end gap-2 pb-0.5">
            <span className="grid h-12 w-9 place-items-center rounded-sm bg-red-500 text-white shadow"><BookOpen size={18} aria-hidden="true" /></span>
            <span className="grid h-14 w-9 place-items-center rounded-sm bg-sky-500 text-white shadow"><Calculator size={18} aria-hidden="true" /></span>
            <span className="grid h-10 w-9 place-items-center rounded-sm bg-emerald-500 text-white shadow"><Ruler size={18} aria-hidden="true" /></span>
          </div>
          <Apple className="mb-1 text-red-500" size={40} aria-hidden="true" />
          <span className="mb-0.5 grid h-14 w-12 place-items-center rounded-t-2xl bg-amber-400 text-[#16244a] shadow"><Backpack size={24} aria-hidden="true" /></span>
        </div>
        <div className="-mx-4 h-7 bg-[#b98a54] dark:bg-[#7a5b36] sm:-mx-8" aria-hidden="true" />
      </div>
    </div>
  );
}

const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"];
const COL = [
  "border-s-red-500 bg-red-500/10",
  "border-s-sky-500 bg-sky-500/10",
  "border-s-emerald-500 bg-emerald-500/10",
  "border-s-amber-500 bg-amber-500/10",
  "border-s-violet-500 bg-violet-500/10",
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
