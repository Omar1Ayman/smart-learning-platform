"use client";
import { BellRing, CalendarDays, CheckCircle2, QrCode } from "lucide-react";

/** Award-style campus scene: dawn sky, arched international-school facade,
 *  palms, pathway and a compact live-day glass card. Original SVG. */
export function PremiumHeroVisual({ primaryColor }: { primaryColor: string }) {
  return (
    <div className="relative mx-auto w-full max-w-[34rem]" role="img" aria-label="حرم مدرسة دولية عند الشروق مع بطاقة يوم دراسي مباشر">
      <div className="wow-arch relative overflow-hidden border border-white/15 shadow-[0_40px_90px_-30px_rgba(0,0,0,.75)]" style={{ background: "linear-gradient(180deg,#07182e 0%,#0b2c47 46%,#0e4a56 72%,#123f3a 100%)" }}>
        <svg viewBox="0 0 640 560" className="block aspect-[8/7] w-full sm:aspect-[4/3.4]" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#061527"/><stop offset=".55" stopColor="#0b3552"/><stop offset="1" stopColor="#17616a"/></linearGradient>
            <linearGradient id="facade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff6df"/><stop offset="1" stopColor="#ecd9ae"/></linearGradient>
            <linearGradient id="roof" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#0a3d4a"/><stop offset=".5" stopColor={primaryColor}/><stop offset="1" stopColor="#0a3d4a"/></linearGradient>
            <radialGradient id="sun"><stop offset="0" stopColor="#ffe9a8"/><stop offset=".55" stopColor="#f5b83d"/><stop offset="1" stopColor="#f59e0b"/></radialGradient>
          </defs>
          <rect width="640" height="560" fill="url(#sky)"/>
          {[[70,70],[150,42],[520,58],[580,120],[430,36],[250,64]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i%2?2:3} fill="#fff" opacity=".75"/>)}
          <circle cx="512" cy="118" r="76" fill="none" stroke="#f5b83d" strokeWidth="2" strokeDasharray="2 12" strokeLinecap="round" className="wow-spin-slow" style={{transformOrigin:"512px 118px"}}/>
          <circle cx="512" cy="118" r="48" fill="url(#sun)"/>
          <path d="M60 150q28-22 58 0M92 138q20-16 42 0M452 190q24-18 50 0" stroke="#bfe7ea" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".8"/>
          {/* distant skyline */}
          <g fill="#0a243d"><rect x="0" y="300" width="86" height="170"/><rect x="548" y="282" width="92" height="188"/><rect x="36" y="258" width="54" height="212"/></g>
          <g fill="#f7c65c">{[0,1,2,3,4,5,6,7].map(i=><rect key={i} x={14+(i%2)*34} y={322+Math.floor(i/2)*34} width="16" height="20" rx="4" opacity={i%3?.95:.45}/>)}
          {[0,1,2,3,4,5,6,7].map(i=><rect key={'r'+i} x={566+(i%2)*36} y={306+Math.floor(i/2)*36} width="16" height="20" rx="4" opacity={i%3?.5:.95}/>)}</g>
          {/* main building */}
          <rect x="92" y="238" width="456" height="232" rx="14" fill="url(#facade)"/>
          <rect x="92" y="238" width="456" height="20" fill="url(#roof)"/>
          <path d="M78 244 L320 176 L562 244 Z" fill="url(#roof)"/>
          <rect x="276" y="116" width="88" height="354" rx="12" fill="#fff1cf"/>
          <path d="M262 126 Q320 52 378 126 Z" fill={primaryColor}/>
          <line x1="320" y1="62" x2="320" y2="28" stroke="#f5b83d" strokeWidth="5" strokeLinecap="round"/>
          <path d="M320 30 l42 11 -42 12 Z" fill="#f5b83d"/>
          <circle cx="320" cy="158" r="30" fill="#fffaf0" stroke="#d99a25" strokeWidth="6"/>
          <path d="M320 158 V138 M320 158 L336 166" stroke="#0d263f" strokeWidth="5" strokeLinecap="round"/>
          {/* arched windows */}
          {[0,1,2,3,4,5].map(i=>{const x=118+i*68+(i>2?34:0);return <g key={i}><path d={`M${x} 386 v-72 a22 22 0 0 1 44 0 v72 Z`} fill={i%2?"#8fd3d8":"#f7c65c"} stroke="#c9a45c" strokeWidth="4"/><line x1={x+22} y1="296" x2={x+22} y2="386" stroke="#8a6a2f" strokeWidth="3"/></g>})}
          {[0,1,2,3,4,5].map(i=>{const x=126+i*68+(i>2?34:0);return <rect key={'s'+i} x={x} y="410" width="30" height="34" rx="8" fill={i%2?"#f7c65c":"#8fd3d8"} opacity=".92"/>})}
          {/* entrance */}
          <path d="M282 470 v-82 a38 38 0 0 1 76 0 v82 Z" fill="#0d263f"/>
          <path d="M296 470 v-70 a24 24 0 0 1 48 0 v70 Z" fill="#ffe9a8"/>
          <path d="M252 470 h136 l22 24 H230 Z" fill="#d9bd7f"/>
          {/* palms */}
          {[72,568].map((x,side)=><g key={x} stroke="#123f3a" strokeWidth="9" fill="none" strokeLinecap="round"><path d={`M${x} 478 Q${x+(side?-14:14)} 390 ${x+(side?-26:26)} 318`}/><g stroke="#1d8a6e" strokeWidth="8">{[-58,-30,0,30,58].map(a=><path key={a} d={`M${x+(side?-26:26)} 318 q${a} -42 ${a*1.7} -18`}/>)}</g></g>)}
          {/* ground + pathway */}
          <path d="M0 470 H640 V560 H0 Z" fill="#0f4a3e"/>
          <path d="M276 494 H364 L430 560 H210 Z" fill="#e8d5a4"/>
          <path d="M320 494 V560" stroke="#c9a45c" strokeWidth="4" strokeDasharray="10 12"/>
          {/* student silhouettes */}
          {[[238,502,"#0d263f"],[398,506,"#7c2d12"],[432,492,"#0e4a56"]].map(([x,y,c],i)=><g key={i} fill={c as string}><circle cx={x as number} cy={(y as number)-34} r="11"/><path d={`M${(x as number)-13} ${y} q13-30 26 0 l4 34 h-34 Z`}/><rect x={(x as number)+10} y={(y as number)-22} width="18" height="26" rx="6" fill="#f5b83d"/></g>)}
        </svg>
        <div className="absolute inset-x-0 bottom-0 h-28" style={{background:"linear-gradient(180deg,transparent,rgba(4,18,32,.72))"}} aria-hidden="true"/>
      </div>

      <div className="wow-float absolute -top-3 start-3 flex items-center gap-2 rounded-2xl border border-white/40 bg-white/95 px-3.5 py-2.5 text-[#0d263f] shadow-2xl sm:-start-6">
        <span className="grid h-9 w-9 place-items-center rounded-xl text-white" style={{background:primaryColor}}><QrCode size={18}/></span>
        <span className="leading-tight"><b className="block text-xs">حضور اليوم ٩٤٪</b><span className="text-[11px] text-slate-500">سُجّل بـ QR</span></span>
      </div>

      <div className="relative z-10 mx-3 -mt-16 rounded-[1.6rem] border border-white/50 bg-white/95 p-4 text-[#0d263f] shadow-[0_28px_60px_-24px_rgba(0,0,0,.65)] backdrop-blur sm:mx-6 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div><p className="font-display text-base font-extrabold">يوم مدرستك، مباشرة</p><p className="text-xs text-slate-500">بيانات توضيحية</p></div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500"/>مباشر</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[["٩٤٪","الحضور"],["١","امتحان جارٍ"],["٣","إعلانات"]].map(([n,l])=><div key={l} className="rounded-2xl bg-slate-50 px-2 py-3"><p className="font-display text-xl font-extrabold">{n}</p><p className="mt-0.5 text-[11px] font-bold text-slate-500">{l}</p></div>)}
        </div>
        <div className="mt-3 space-y-2 text-sm">
          <p className="flex items-center gap-2.5 rounded-2xl border border-slate-100 px-3 py-2.5"><CalendarDays size={17} style={{color:primaryColor}}/><b>الحصة القادمة</b><span className="ms-auto text-xs text-slate-500">رياضيات · ٩:٠٠</span></p>
          <p className="flex items-center gap-2.5 rounded-2xl border border-slate-100 px-3 py-2.5"><BellRing size={17} className="text-amber-600"/><b>إشعار ولي الأمر</b><CheckCircle2 size={17} className="ms-auto text-emerald-600"/></p>
        </div>
      </div>
    </div>
  );
}
