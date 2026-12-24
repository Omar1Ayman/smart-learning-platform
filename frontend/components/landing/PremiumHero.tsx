"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, GraduationCap, Pause, Play } from "lucide-react";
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

export type CarouselSlide = { image_url: string; title: string; subtitle: string };
const DEFAULT_SLIDES: CarouselSlide[] = [
  { image_url: "", title: "تعليم أفضل", subtitle: "لمستقبل أروع" },
  { image_url: "https://images.pexels.com/photos/8617765/pexels-photo-8617765.jpeg?auto=compress&cs=tinysrgb&w=1200", title: "فصول منظمة", subtitle: "حضور وجداول ومتابعة يومية" },
  { image_url: "https://images.pexels.com/photos/5427648/pexels-photo-5427648.jpeg?auto=compress&cs=tinysrgb&w=1200", title: "تعلم تفاعلي", subtitle: "امتحانات وواجبات ونتائج فورية" },
  { image_url: "https://images.pexels.com/photos/9572544/pexels-photo-9572544.jpeg?auto=compress&cs=tinysrgb&w=1200", title: "مدرسة كاملة", subtitle: "كل مدرستك في مكان واحد" },
];

export function HeroCarousel({ heroImageUrl, slides, autoplay = true, intervalSeconds = 5, transitionMs = 700, fill = false }: { heroImageUrl?: string; slides?: CarouselSlide[]; autoplay?: boolean; intervalSeconds?: number; transitionMs?: number; fill?: boolean }) {
  const items = (slides && slides.length ? slides : DEFAULT_SLIDES).map((s, i) => ({ ...s, image_url: s.image_url || (i === 0 ? heroImageUrl || HERO_STUDENT_IMAGE : HERO_STUDENT_IMAGE) }));
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const resumeTimer = useRef<number | null>(null);
  const pauseForTouch = () => { setPaused(true); if (resumeTimer.current) window.clearTimeout(resumeTimer.current); };
  const resumeAfterTouch = () => { if (resumeTimer.current) window.clearTimeout(resumeTimer.current); resumeTimer.current = window.setTimeout(() => setPaused(false), 4000); };
  useEffect(() => () => { if (resumeTimer.current) window.clearTimeout(resumeTimer.current); }, []);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches); update(); mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!autoplay || paused || reduced || items.length < 2 || document.hidden) return;
    const id = window.setInterval(() => { if (!document.hidden) setIndex((i) => (i + 1) % items.length); }, Math.min(15, Math.max(3, intervalSeconds)) * 1000);
    return () => window.clearInterval(id);
  }, [autoplay, paused, reduced, items.length, intervalSeconds]);
  const go = (dir: number) => setIndex((i) => (i + dir + items.length) % items.length);
  return (
    <div className={fill ? "absolute inset-0 z-0" : "relative w-full min-w-0"} role="region" aria-roledescription="carousel" aria-label="صور من الحياة المدرسية"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={(e) => { pauseForTouch(); touchX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => { const start = touchX.current; touchX.current = null; const end = e.changedTouches[0]?.clientX; if (start !== null && end !== undefined && Math.abs(end - start) > 48) go(end < start ? 1 : -1); resumeAfterTouch(); }}>
      {!fill && <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-bl from-blue-400/25 sm:-inset-3 via-violet-400/20 to-cyan-300/20 blur-2xl" aria-hidden="true" />}
      <div className={fill ? "relative h-full overflow-hidden" : "relative overflow-hidden rounded-[1.75rem] border border-white/70 shadow-[0_32px_70px_-28px_rgba(37,64,175,.5)] dark:border-white/15"}>
        <div className={fill ? "relative h-full min-h-full" : "relative aspect-[4/3] sm:aspect-[16/10] lg:aspect-[4/3]"}>
          {items.map((slide, i) => (
            <div key={i} aria-hidden={i !== index} className="absolute inset-0" style={{ opacity: i === index ? 1 : 0, transition: reduced ? "none" : `opacity ${Math.min(2000, Math.max(200, transitionMs))}ms ease`, pointerEvents: i === index ? "auto" : "none" }}>
              <img src={slide.image_url} alt={slide.title || "طلاب في مدرسة حديثة"} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "low"} decoding="async" className="h-full w-full scale-105 object-cover object-center" />
              {(slide.title || slide.subtitle) && <div className={`absolute ${fill ? "bottom-24 end-3 sm:bottom-8 sm:end-6" : "bottom-12 start-3"} max-w-[80%] rounded-2xl bg-slate-950/65 px-4 py-3 text-white shadow-xl backdrop-blur`}>
                {slide.title && <b className="block font-display text-base sm:text-lg">{slide.title}</b>}
                {slide.subtitle && <span className="text-xs text-white/85 sm:text-sm">{slide.subtitle}</span>}
              </div>}
            </div>
          ))}
        </div>
        {items.length > 1 && <>
          <button type="button" aria-label="الشريحة السابقة" onClick={() => go(-1)} className={`absolute start-3 top-1/2 h-10 w-10 ${fill ? "hidden sm:grid" : "grid"} -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-900 shadow-lg backdrop-blur`}><ChevronRight size={20} /></button>
          <button type="button" aria-label="الشريحة التالية" onClick={() => go(1)} className={`absolute end-3 top-1/2 h-10 w-10 ${fill ? "hidden sm:grid" : "grid"} -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-900 shadow-lg backdrop-blur`}><ChevronLeft size={20} /></button>
          <div className={`absolute left-1/2 flex -translate-x-1/2 gap-1.5 ${fill ? "bottom-[5.75rem] sm:bottom-3" : "bottom-3"}`}>
            {items.map((_, i) => <button key={i} type="button" aria-label={`الشريحة ${i + 1}`} aria-current={i === index} onClick={() => setIndex(i)} className={`h-2.5 rounded-full transition-all ${i === index ? "w-7 bg-white" : "w-2.5 bg-white/55"}`} />)}
          </div>
          {autoplay && !reduced && <button type="button" aria-label={paused ? "استئناف التشغيل التلقائي" : "إيقاف التشغيل التلقائي مؤقتًا"} onClick={() => setPaused((p) => !p)} className="absolute end-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-slate-950/55 text-white backdrop-blur">{paused ? <Play size={16} /> : <Pause size={16} />}</button>}
        </>}
      </div>
    </div>
  );
}
