"use client";

import { useRef, useState } from "react";
import { BellRing, BookOpen, ClipboardList, GraduationCap, Users } from "lucide-react";

/**
 * Role tour for the landing page. This is an honest, labeled preview
 * built from the product's own visual language — not a screenshot and
 * not invented customer data. Real captured screenshots can replace
 * the panels later without changing the tab structure.
 */
const TOURS = [
  {
    id: "admin",
    label: "الإدارة",
    icon: GraduationCap,
    title: "لوحة الإدارة: اليوم كله في نظرة",
    rows: [
      ["حضور اليوم", "نسبة الحضور والغياب لكل مرحلة"],
      ["طلبات القبول", "مراجعة وتحويل المقبولين لطلاب"],
      ["الرسوم المتأخرة", "المستحقات والدفعات الجزئية بوضوح"],
    ],
    note: "كل رقم يقود لصفحته: لا تقارير ميتة.",
  },
  {
    id: "teacher",
    label: "المعلم",
    icon: Users,
    title: "لوحة المعلم: حصصه وفصوله فقط",
    rows: [
      ["حصص اليوم", "الجدول والفصول المسندة إليه"],
      ["تسجيل الحضور", "جلسة حضور أو QR من الجوال"],
      ["التصحيح", "موضوعي تلقائيًا ومقالي بمراجعته"],
    ],
    note: "لا يرى فصولًا أو مواد ليست له.",
  },
  {
    id: "student",
    label: "الطالب",
    icon: BookOpen,
    title: "لوحة الطالب: ما المطلوب الآن؟",
    rows: [
      ["جدول اليوم", "الحصص ومواعيدها دون ازدحام"],
      ["الواجبات", "المطلوب وموعد التسليم وحالته"],
      ["النتائج", "تظهر بعد التسليم والتصحيح فقط"],
    ],
    note: "يدخل بكود طالب — بلا بريد إلكتروني.",
  },
  {
    id: "parent",
    label: "ولي الأمر",
    icon: BellRing,
    title: "لوحة ولي الأمر: أبناؤه فقط",
    rows: [
      ["الحضور والغياب", "لكل ابن مرتبط بحسابه"],
      ["النتائج والرسوم", "بعد التسليم، والمستحق بوضوح"],
      ["الأعذار والإعلانات", "إعلانات أولياء الأمور لا تصل للطالب"],
    ],
    note: "يدخل برقم جواله، ولا يتصفح الامتحانات قبل ابنه.",
  },
] as const;

export function ProductTour({ primaryColor }: { primaryColor: string }) {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tour = TOURS[active];

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    // RTL: ArrowLeft moves to the next tab visually.
    const delta = e.key === "ArrowLeft" ? 1 : -1;
    const next = (active + delta + TOURS.length) % TOURS.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div
        role="tablist"
        aria-label="جولة حسب الدور"
        onKeyDown={onKeyDown}
        className="grid grid-cols-2 gap-2 pb-1 sm:flex sm:flex-wrap sm:justify-center"
      >
        {TOURS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            role="tab"
            id={`tour-tab-${t.id}`}
            aria-selected={i === active}
            aria-controls={`tour-panel-${t.id}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className={`inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-bold transition active:scale-[.98] sm:gap-2 sm:px-5 sm:text-base ${
              i === active
                ? "border-transparent text-white shadow-lg"
                : "border-line bg-paper-elevated text-ink-600 hover:text-ink"
            }`}
            style={i === active ? { background: primaryColor } : undefined}
          >
            <t.icon size={17} aria-hidden="true" />
            {t.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`tour-panel-${tour.id}`}
        aria-labelledby={`tour-tab-${tour.id}`}
        className="mt-4 overflow-hidden rounded-[1.75rem] border border-line bg-paper-elevated shadow-card"
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 text-white sm:px-6"
          style={{ background: `linear-gradient(135deg, ${primaryColor}, #4c1d95)` }}
        >
          <h3 className="font-display text-lg font-bold">{tour.title}</h3>
          <span className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            معاينة توضيحية
          </span>
        </div>
        <ul className="divide-y divide-line">
          {tour.rows.map(([title, text]) => (
            <li key={title} className="flex items-start gap-3 px-6 py-4">
              <ClipboardList size={19} className="mt-0.5 shrink-0" style={{ color: primaryColor }} aria-hidden="true" />
              <span>
                <span className="block font-bold">{title}</span>
                <span className="mt-0.5 block text-sm leading-6 text-ink-500">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="border-t border-line bg-paper-muted/50 px-6 py-3 text-sm font-semibold text-ink-600">
          {tour.note}
        </p>
      </div>
    </div>
  );
}
