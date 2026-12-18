"use client";
import { BellRing, CalendarCheck2, ClipboardCheck, GraduationCap, TrendingUp, Users } from "lucide-react";
import { HERO_STUDENT_IMAGE } from "./heroStudentImage";

/** Student photo alone — sits beside the platform text in the hero. */
export function StudentPhoto({ heroImageUrl }: { heroImageUrl?: string }) {
  return (
    <div className="relative w-full" role="img" aria-label="طالب حقيقي يتعلم على حاسوب في مدرسة حديثة">
      <div className="absolute -inset-3 rounded-[2.5rem] bg-gradient-to-bl from-blue-400/25 via-violet-400/20 to-cyan-300/20 blur-2xl" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[1.75rem] border border-white shadow-[0_32px_70px_-28px_rgba(37,64,175,.5)]">
        <img src={heroImageUrl || HERO_STUDENT_IMAGE} alt="طالب يتعلم على حاسوب محمول في مدرسة حديثة" className="aspect-[4/3] w-full object-cover object-center sm:aspect-[16/10] lg:aspect-[4/3]" />
        <span className="absolute end-3 top-3 rounded-xl bg-white/92 px-3 py-2 text-xs font-extrabold leading-5 text-blue-700 shadow-lg backdrop-blur">تعليم أفضل<br /><span className="text-violet-600">لمستقبل أروع</span></span>
        <span className="absolute bottom-3 start-3 flex items-center gap-2 rounded-2xl bg-white/95 px-3.5 py-2.5 text-slate-900 shadow-xl backdrop-blur">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-bl from-blue-600 to-violet-600 text-white"><GraduationCap size={18} /></span>
          <span className="leading-tight"><b className="block text-xs">كل مدرستك</b><span className="text-[11px] text-slate-500">في مكان واحد</span></span>
        </span>
      </div>
    </div>
  );
}

/** Dashboard preview alone — full-width section, readable, no clipping. */
export function DashboardPreview() {
  const kpis = [
    { icon: Users, label: "الطلاب والمعلمون", tone: "bg-violet-50 text-violet-600", bars: [35, 55, 45, 75, 65, 90] },
    { icon: CalendarCheck2, label: "الحضور والغياب", tone: "bg-emerald-50 text-emerald-600", bars: [50, 70, 60, 85, 75, 95] },
    { icon: ClipboardCheck, label: "الامتحانات والنتائج", tone: "bg-blue-50 text-blue-600", bars: [40, 60, 80, 65, 90, 100] },
  ];
  return (
    <div className="relative w-full" role="img" aria-label="معاينة واضحة للوحة تحكم المدرسة">
      <div className="absolute -inset-3 rounded-[2.5rem] bg-gradient-to-bl from-blue-400/20 via-violet-400/15 to-cyan-300/15 blur-2xl" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[1.75rem] border border-white bg-white p-4 shadow-[0_32px_70px_-28px_rgba(37,64,175,.45)] sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="font-display text-lg font-extrabold text-slate-900 sm:text-xl">لوحة التحكم · مدرستك في نظرة</p>
          <span className="shrink-0 rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-extrabold text-violet-700">معاينة توضيحية</span>
        </div>
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-[0_20px_40px_-24px_rgba(30,64,175,.45)] sm:grid-cols-[9rem_minmax(0,1fr)]">
          <nav className="space-y-1 bg-[#11184d] p-2.5 text-[11px] font-bold leading-5 text-white/80 sm:p-4 sm:text-sm" aria-hidden="true">
            <p className="rounded-lg bg-gradient-to-l from-blue-600 to-violet-600 px-2 py-1.5 text-white">الرئيسية</p>
            {["الطلاب", "الحضور", "الامتحانات", "الرسوم", "الإعلانات", "التقارير"].map((x) => <p key={x} className="px-2 py-1">{x}</p>)}
          </nav>
          <div className="min-w-0 p-3.5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <b className="truncate text-sm text-slate-800 sm:text-lg">مرحبًا بك في لوحة التحكم</b>
              <span className="hidden shrink-0 rounded-full bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-500 sm:block">بحث في المنصة…</span>
            </div>
            <div className="flex h-24 items-end gap-1.5 sm:h-36 sm:gap-3" aria-hidden="true">
              {[42, 68, 55, 82, 64, 95, 76, 88, 60, 100].map((h, i) => <span key={i} className="flex-1 rounded-t-md" style={{ height: `${h}%`, background: i % 2 ? "#7c3aed" : "#2563eb", opacity: .55 + (i % 5) * .1 }} />)}
            </div>
            <p className="mt-3 text-[11px] font-bold text-slate-500 sm:text-sm">أداء الطلاب · الحضور · الامتحانات</p>
            <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-4">
              {kpis.map((c) => (
                <div key={c.label} className="min-w-0 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm sm:p-4">
                  <span className={`grid h-9 w-9 place-items-center rounded-xl ${c.tone}`}><c.icon size={18} /></span>
                  <p className="mt-2 min-h-8 text-[11px] font-extrabold leading-4 text-slate-700 sm:text-sm">{c.label}</p>
                  <span className="mt-1 flex h-7 items-end gap-1" aria-hidden="true">{c.bars.map((h, i) => <i key={i} className="flex-1 rounded-t bg-current opacity-30" style={{ height: `${h}%` }} />)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <p className="flex items-center gap-2 rounded-2xl bg-blue-50 px-3 py-2.5 font-bold text-slate-800"><TrendingUp size={17} className="shrink-0 text-blue-600" />أداء الطلاب والرسوم</p>
          <p className="flex items-center gap-2 rounded-2xl bg-violet-50 px-3 py-2.5 font-bold text-slate-800"><BellRing size={17} className="shrink-0 text-violet-600" />إشعار ولي الأمر فورًا</p>
        </div>
      </div>
    </div>
  );
}

/** Back-compat: student + dashboard stacked (unused on homepage now). */
export function PremiumHeroVisual({ heroImageUrl }: { primaryColor?: string; heroImageUrl?: string }) {
  return <div className="space-y-6"><StudentPhoto heroImageUrl={heroImageUrl} /><DashboardPreview /></div>;
}
