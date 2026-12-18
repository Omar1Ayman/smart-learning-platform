"use client";
import { HERO_STUDENT_IMAGE } from "./heroStudentImage";
import { BellRing, CalendarCheck2, ClipboardCheck, GraduationCap, TrendingUp, Users } from "lucide-react";

/** Bright premium hero: student learning visual + honest illustrative KPI preview. Original SVG, no fake customers/stats claims. */
export function PremiumHeroVisual({ primaryColor, heroImageUrl }: { primaryColor: string; heroImageUrl?: string }) {
  const spark = (pts: string, color: string) => (
    <svg viewBox="0 0 100 28" className="h-7 w-full" aria-hidden="true"><polyline points={pts} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/><polyline points={`${pts} 100,28 0,28`} fill={color} opacity=".12" stroke="none"/></svg>
  );
  return (
    <div className="relative mx-auto w-full max-w-none lg:max-w-[36rem]" role="img" aria-label="طالب يتعلم على حاسوب بجانب لوحة مؤشرات مدرسية توضيحية">
      <div className="absolute -inset-6 rounded-[3rem] bg-gradient-to-bl from-blue-400/25 via-violet-400/20 to-cyan-300/20 blur-2xl" aria-hidden="true"/>
      <div className="relative rounded-[2rem] border border-white/70 bg-white/80 shadow-[0_35px_80px_-30px_rgba(37,64,175,.45)] backdrop-blur">
        <div className="relative overflow-hidden rounded-t-[2rem]">
          <img src={heroImageUrl || HERO_STUDENT_IMAGE} alt="طالب يتعلم على حاسوب محمول في مدرسة حديثة" className="aspect-[4/3] w-full object-cover object-center sm:aspect-[16/10]" />
          <div className="absolute end-4 top-4 rounded-2xl bg-white/90 px-3 py-2 text-xs font-extrabold text-blue-700 shadow-lg backdrop-blur">تعليم أفضل<br/><span className="text-violet-600">لمستقبل أروع</span></div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between"><p className="font-display font-extrabold text-slate-900">لوحة التحكم · مدرستك في نظرة</p><span className="rounded-full bg-violet-50 px-3 py-1 text-[11px] font-extrabold text-violet-700">معاينة توضيحية</span></div>
          <div className="mb-4 px-1 py-2 lg:[perspective:1400px]"><div className="grid origin-center grid-cols-[4.8rem_minmax(0,1fr)] overflow-hidden rounded-[1.35rem] border border-blue-100 bg-white text-start shadow-[0_24px_45px_-24px_rgba(30,64,175,.45)] ring-1 ring-white transition-transform duration-500 lg:motion-safe:[transform:perspective(1400px)_rotateX(2deg)_rotateY(-4deg)] lg:motion-safe:hover:[transform:perspective(1400px)_rotateX(0deg)_rotateY(0deg)] sm:grid-cols-[5.6rem_minmax(0,1fr)]"><div className="space-y-1 bg-[#11184d] p-2.5 text-[11px] leading-5 font-bold text-white/80"><p className="rounded-lg bg-gradient-to-l from-blue-600 to-violet-600 px-1.5 py-1.5 text-white">الرئيسية</p><p className="px-1.5 py-1">الطلاب</p><p className="px-1.5 py-1">الحضور</p><p className="px-1.5 py-1">الامتحانات</p><p className="px-1.5 py-1">الرسوم</p></div><div className="min-w-0 p-3.5"><div className="mb-2 flex items-center justify-between gap-2"><b className="text-sm text-slate-800">مرحبًا بك في لوحة التحكم</b><span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold text-slate-500">بحث في المنصة…</span></div><div className="flex h-20 items-end gap-1.5" aria-hidden="true">{[42,68,55,82,64,95,76].map((h,i)=><span key={i} className="flex-1 rounded-t-md" style={{height:`${h}%`,background:i%2?'#7c3aed':'#2563eb',opacity:.55+i*.06}}/>)}</div><p className="mt-1.5 text-[11px] font-bold text-slate-500">أداء الطلاب · الحضور · الامتحانات</p></div></div></div>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              {icon:Users,label:"الطلاب والمعلمون",pts:"0,22 20,18 40,20 60,12 80,14 100,6",color:"#7c3aed",bg:"bg-violet-50 text-violet-600"},
              {icon:CalendarCheck2,label:"الحضور والغياب",pts:"0,20 20,14 40,17 60,9 80,12 100,5",color:"#059669",bg:"bg-emerald-50 text-emerald-600"},
              {icon:ClipboardCheck,label:"الامتحانات والنتائج",pts:"0,24 20,20 40,13 60,16 80,8 100,7",color:"#2563eb",bg:"bg-blue-50 text-blue-600"},
            ].map(c=><div key={c.label} className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm"><span className={`grid h-9 w-9 place-items-center rounded-xl ${c.bg}`}><c.icon size={18}/></span><p className="mt-2 text-[11px] font-extrabold leading-4 text-slate-700">{c.label}</p>{spark(c.pts,c.color)}</div>)}
          </div>
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <p className="flex items-center gap-2 rounded-2xl bg-blue-50 px-3 py-2.5 font-bold text-slate-800"><TrendingUp size={17} className="text-blue-600"/>أداء الطلاب والرسوم</p>
            <p className="flex items-center gap-2 rounded-2xl bg-violet-50 px-3 py-2.5 font-bold text-slate-800"><BellRing size={17} className="text-violet-600"/>إشعار ولي الأمر فورًا</p>
          </div>
        </div>
      </div>
      <div className="wow-float absolute -top-3 start-4 flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-slate-900 shadow-2xl sm:-start-5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-bl from-blue-600 to-violet-600 text-white"><GraduationCap size={18}/></span>
        <span className="leading-tight"><b className="block text-xs">كل مدرستك</b><span className="text-[11px] text-slate-500">في مكان واحد</span></span>
      </div>
      <span className="sr-only" style={{color:primaryColor}}>هوية المنصة قابلة للتخصيص</span>
    </div>
  );
}
