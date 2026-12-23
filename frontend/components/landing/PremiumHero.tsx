"use client";
import { formatPercent, formatNumber } from "@/lib/utils/numbers";
import { BellRing, CalendarCheck2, ClipboardCheck, GraduationCap, TrendingUp, Users } from "lucide-react";
import { HERO_STUDENT_IMAGE } from "./heroStudentImage";

/** Student photo alone — sits beside the platform text in the hero. */
export function StudentPhoto({ heroImageUrl }: { heroImageUrl?: string }) {
  return (
    <div className="relative w-full min-w-0" role="img" aria-label="طالب حقيقي يتعلم على حاسوب في مدرسة حديثة">
      <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-bl from-blue-400/25 sm:-inset-3 via-violet-400/20 to-cyan-300/20 blur-2xl" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[1.75rem] border border-white/70 shadow dark:border-white/15-[0_32px_70px_-28px_rgba(37,64,175,.5)]">
        <img src={heroImageUrl || HERO_STUDENT_IMAGE} alt="طالب يتعلم على حاسوب محمول في مدرسة حديثة" className="aspect-[4/3] w-full object-cover object-center sm:aspect-[16/10] lg:aspect-[4/3]" />
        <span className="absolute end-3 top-3 rounded-xl bg-white/92 px-3 py-2 text-xs font-extrabold leading-5 text-blue-700 dark:bg-slate-950/80 dark:text-cyan-200 shadow-lg backdrop-blur">تعليم أفضل<br /><span className="text-violet-600">لمستقبل أروع</span></span>
        <span className="absolute bottom-3 start-3 flex items-center gap-2 rounded-2xl bg-white/95 px-3.5 py-2.5 text-slate-900 dark:bg-slate-950/85 dark:text-white shadow-xl backdrop-blur">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-bl from-blue-600 to-violet-600 text-white"><GraduationCap size={18} /></span>
          <span className="leading-tight"><b className="block text-xs">كل مدرستك</b><span className="text-[11px] text-slate-500 dark:text-slate-300">في مكان واحد</span></span>
        </span>
      </div>
    </div>
  );
}

/** Dashboard preview alone — full-width section, readable, no clipping. */
export function DashboardPreview() {
  // Illustrative preview values only (labelled «معاينة توضيحية» above) —
  // no customer claims; real numbers come from each school's own data.
  const kpis = [
    { icon: Users, label: "الطلاب والمعلمون", tone: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300", value: `${formatNumber(1240)} طالبًا`, detail: `${formatNumber(86)} معلمًا في ${formatNumber(42)} فصلًا` },
    { icon: CalendarCheck2, label: "الحضور والغياب", tone: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300", value: `${formatPercent(94, 0)} حاضر اليوم`, detail: "تسجيل الحضور بـ QR" },
    { icon: ClipboardCheck, label: "الامتحانات والنتائج", tone: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-cyan-300", value: `${formatNumber(12)} امتحانًا هذا الأسبوع`, detail: "تصحيح تلقائي ونتيجة فورية" },
  ];
  const attendance = [
    { day: "السبت", pct: 88 }, { day: "الأحد", pct: 94 }, { day: "الاثنين", pct: 92 },
    { day: "الثلاثاء", pct: 96 }, { day: "الأربعاء", pct: 93 }, { day: "الخميس", pct: 90 },
  ];
  return (
    <div className="relative w-full min-w-0" role="img" aria-label="معاينة واضحة للوحة تحكم المدرسة">
      <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-bl from-blue-400/20 sm:-inset-3 via-violet-400/15 to-cyan-300/15 blur-2xl" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[1.75rem] border border-line bg-paper-elevated p-4 shadow-[0_32px_70px_-28px_rgba(37,64,175,.45)] sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="font-display text-lg font-extrabold text-ink sm:text-xl">لوحة التحكم · مدرستك في نظرة</p>
          <span className="shrink-0 rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-extrabold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200">معاينة توضيحية</span>
        </div>
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_20px_40px_-24px_rgba(30,64,175,.45)] sm:grid-cols-[9rem_minmax(0,1fr)]">
          <nav className="hidden space-y-1 sm:block bg-[#11184d] p-2.5 text-[11px] font-bold leading-5 text-white/80 sm:p-4 sm:text-sm" aria-hidden="true">
            <p className="rounded-lg bg-gradient-to-l from-blue-600 to-violet-600 px-2 py-1.5 text-white">الرئيسية</p>
            {["الطلاب", "الحضور", "الامتحانات", "الرسوم", "الإعلانات", "التقارير"].map((x) => <p key={x} className="px-2 py-1">{x}</p>)}
          </nav>
          <div className="min-w-0 p-3.5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <b className="truncate text-sm text-ink sm:text-lg">مرحبًا بك في لوحة التحكم</b>
              <span className="hidden shrink-0 rounded-full bg-paper-muted px-3 py-1.5 text-xs font-bold text-ink-500 sm:block">بحث في المنصة…</span>
            </div>
            <p className="mb-2 text-[11px] font-bold text-ink-500 sm:text-sm">نسبة حضور الطلاب اليومية · بيانات توضيحية</p>
            <div className="flex h-24 items-end gap-1.5 sm:h-36 sm:gap-3" aria-hidden="true">
              {attendance.map((d, i) => (
                <span key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] font-extrabold text-ink-600 sm:text-xs">{formatPercent(d.pct, 0)}</span>
                  <span className="flex w-full flex-1 items-end"><span className="w-full rounded-t-md" style={{ height: `${d.pct}%`, background: i % 2 ? "#7c3aed" : "#2563eb" }} /></span>
                  <span className="text-[10px] font-bold text-ink-500 sm:text-xs">{d.day}</span>
                </span>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-3 sm:gap-4">
              {kpis.map((c) => (
                <div key={c.label} className="flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-paper-elevated p-3 shadow-sm min-[480px]:block sm:p-4">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${c.tone}`}><c.icon size={18} /></span><div className="min-w-0">
                  <p className="mt-2 text-[11px] font-extrabold leading-4 text-ink-700 sm:text-sm">{c.label}</p>
                  <p className="mt-1.5 font-display text-sm font-extrabold leading-5 text-ink sm:text-lg">{c.value}</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-ink-500 sm:text-xs">{c.detail}</p></div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <p className="flex items-center gap-2 rounded-2xl bg-blue-50 px-3 py-2.5 font-bold text-slate-800 dark:bg-blue-500/15 dark:text-blue-100"><TrendingUp size={17} className="shrink-0 text-blue-600" />أداء الطلاب والرسوم</p>
          <p className="flex items-center gap-2 rounded-2xl bg-violet-50 px-3 py-2.5 font-bold text-slate-800 dark:bg-violet-500/15 dark:text-violet-100"><BellRing size={17} className="shrink-0 text-violet-600" />إشعارات ولي الأمر داخل المنصة</p>
        </div>
      </div>
    </div>
  );
}

/** Back-compat: student + dashboard stacked (unused on homepage now). */
export function PremiumHeroVisual({ heroImageUrl }: { primaryColor?: string; heroImageUrl?: string }) {
  return <div className="space-y-6"><StudentPhoto heroImageUrl={heroImageUrl} /><DashboardPreview /></div>;
}
