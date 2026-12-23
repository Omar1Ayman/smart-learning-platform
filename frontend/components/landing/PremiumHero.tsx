"use client";
import { GraduationCap } from "lucide-react";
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

/** Real dashboard screenshot in a clean browser frame; admin can replace the image. */
export function DashboardPreview({ imageUrl }: { imageUrl?: string }) {
  return (
    <figure className="relative w-full min-w-0">
      <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-bl from-blue-400/20 sm:-inset-3 via-violet-400/15 to-cyan-300/15 blur-2xl" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[1.75rem] border border-line bg-paper-elevated shadow-[0_32px_70px_-28px_rgba(37,64,175,.45)]">
        <div className="flex items-center gap-2 border-b border-line bg-paper-muted/70 px-4 py-3" aria-hidden="true">
          <span className="h-3 w-3 rounded-full bg-rose-400" /><span className="h-3 w-3 rounded-full bg-amber-400" /><span className="h-3 w-3 rounded-full bg-emerald-400" />
          <span className="ms-3 hidden rounded-full bg-paper-elevated px-4 py-1 text-xs font-bold text-ink-500 sm:block">لوحة تحكم المدرسة</span>
        </div>
        <img src={imageUrl || "/dashboard-preview.svg"} alt="صورة من لوحة تحكم المدرسة ببيانات توضيحية" loading="lazy" className="aspect-[4/3] w-full object-cover object-top sm:aspect-[16/10]" />
        <figcaption className="absolute bottom-3 start-3 rounded-full bg-slate-950/75 px-3 py-1.5 text-[11px] font-extrabold text-white backdrop-blur">بيانات توضيحية</figcaption>
      </div>
    </figure>
  );
}

/** Back-compat: student + dashboard stacked (unused on homepage now). */
export function PremiumHeroVisual({ heroImageUrl }: { primaryColor?: string; heroImageUrl?: string }) {
  return <div className="space-y-6"><StudentPhoto heroImageUrl={heroImageUrl} /><DashboardPreview /></div>;
}
