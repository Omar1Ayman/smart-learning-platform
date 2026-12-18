"use client";
import { BellRing, CalendarCheck2, ClipboardCheck, GraduationCap, TrendingUp, Users } from "lucide-react";

/** Bright premium hero: student learning visual + honest illustrative KPI preview. Original SVG, no fake customers/stats claims. */
export function PremiumHeroVisual({ primaryColor }: { primaryColor: string }) {
  const spark = (pts: string, color: string) => (
    <svg viewBox="0 0 100 28" className="h-7 w-full" aria-hidden="true"><polyline points={pts} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/><polyline points={`${pts} 100,28 0,28`} fill={color} opacity=".12" stroke="none"/></svg>
  );
  return (
    <div className="relative mx-auto w-full max-w-[36rem]" role="img" aria-label="طالب يتعلم على حاسوب بجانب لوحة مؤشرات مدرسية توضيحية">
      <div className="absolute -inset-6 rounded-[3rem] bg-gradient-to-bl from-blue-400/25 via-violet-400/20 to-cyan-300/20 blur-2xl" aria-hidden="true"/>
      <div className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-white/80 shadow-[0_35px_80px_-30px_rgba(37,64,175,.45)] backdrop-blur">
        <div className="relative bg-gradient-to-bl from-[#dbeafe] via-[#ede9fe] to-[#cffafe] px-5 pt-6 sm:px-7">
          <div className="absolute end-6 top-5 rounded-2xl bg-white/85 px-3 py-2 text-xs font-extrabold text-blue-700 shadow-lg">تعليم أفضل<br/><span className="text-violet-600">لمستقبل أروع</span></div>
          <svg viewBox="0 0 560 300" className="block w-full" aria-hidden="true">
            <defs><linearGradient id="bh-sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#bfdbfe"/><stop offset="1" stopColor="#ddd6fe"/></linearGradient><linearGradient id="bh-shirt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff"/><stop offset="1" stopColor="#dbeafe"/></linearGradient></defs>
            <rect width="560" height="300" fill="url(#bh-sky)" rx="24"/>
            <circle cx="468" cy="62" r="38" fill="#fff" opacity=".55"/><circle cx="92" cy="58" r="54" fill="#fff" opacity=".45"/>
            <g opacity=".9"><rect x="382" y="118" width="132" height="112" rx="14" fill="#fff"/><path d="M374 124 448 76l74 48Z" fill="#2563eb"/><rect x="430" y="166" width="36" height="64" rx="16" fill="#7c3aed"/><g fill="#93c5fd">{[0,1,2,3].map(i=><rect key={i} x={398+(i%2)*72} y={138+Math.floor(i/2)*42} width="24" height="28" rx="7"/>)}</g><path d="M448 76V48" stroke="#1e3a8a" strokeWidth="5" strokeLinecap="round"/><path d="M448 48l34 9-34 10Z" fill="#f59e0b"/></g>
            {/* student */}
            <circle cx="190" cy="104" r="48" fill="#f2c29b"/><path d="M142 102c2-44 34-66 58-58 30 9 42 34 36 66-18-28-34-34-52-30-18 3-30 12-42 22Z" fill="#3b2416"/>
            <path d="M132 112a58 58 0 0 1 116 0" fill="none" stroke="#1e293b" strokeWidth="13" strokeLinecap="round"/><rect x="122" y="104" width="24" height="42" rx="12" fill="#2563eb"/><rect x="234" y="104" width="24" height="42" rx="12" fill="#7c3aed"/>
            <circle cx="172" cy="106" r="5" fill="#1e293b"/><circle cx="208" cy="106" r="5" fill="#1e293b"/><path d="M174 128q16 14 34 0" fill="none" stroke="#9a3412" strokeWidth="5" strokeLinecap="round"/><circle cx="154" cy="122" r="8" fill="#fda4af" opacity=".7"/><circle cx="226" cy="122" r="8" fill="#fda4af" opacity=".7"/>
            <path d="M116 300c4-78 34-118 74-118s70 40 74 118Z" fill="url(#bh-shirt)"/><path d="M164 184l26 28 26-28-8 44h-36Z" fill="#dbeafe"/>
            <path d="M126 238q54 28 108 6l14 34H112Z" fill="#334155"/><rect x="132" y="204" width="116" height="76" rx="10" fill="#1e293b" transform="rotate(-3 190 242)"/><rect x="142" y="214" width="96" height="56" rx="6" fill="#eff6ff" transform="rotate(-3 190 242)"/><path d="M154 252l24-18 18 10 30-24" fill="none" stroke="#7c3aed" strokeWidth="6" strokeLinecap="round"/><circle cx="226" cy="220" r="7" fill="#2563eb"/>
            <g><rect x="286" y="188" width="92" height="58" rx="16" fill="#fff"/><path d="M302 228l18-18 14 10 26-24" fill="none" stroke="#2563eb" strokeWidth="6" strokeLinecap="round"/><path d="M348 190l14 4-6 13" fill="none" stroke="#7c3aed" strokeWidth="6" strokeLinecap="round"/></g>
          </svg>
        </div>
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between"><p className="font-display font-extrabold text-slate-900">لوحة مدرستك في نظرة</p><span className="rounded-full bg-violet-50 px-3 py-1 text-[11px] font-extrabold text-violet-700">معاينة توضيحية</span></div>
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
      <div className="wow-float absolute -top-3 start-3 flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-slate-900 shadow-2xl sm:-start-5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-bl from-blue-600 to-violet-600 text-white"><GraduationCap size={18}/></span>
        <span className="leading-tight"><b className="block text-xs">كل مدرستك</b><span className="text-[11px] text-slate-500">في مكان واحد</span></span>
      </div>
      <span className="sr-only" style={{color:primaryColor}}>هوية المنصة قابلة للتخصيص</span>
    </div>
  );
}
