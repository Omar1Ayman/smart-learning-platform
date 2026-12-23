"use client";

import { BellRing, ClipboardCheck, QrCode } from "lucide-react";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { HERO_STUDENT_IMAGE } from "./heroStudentImage";

/**
 * Real school photo banner (no cartoon illustration anywhere).
 * Admin-changeable via white-label hero image; falls back to the
 * bundled realistic student photo.
 */
export function CampusSkyline({
  primaryColor,
  className = "",
}: {
  primaryColor: string;
  className?: string;
}) {
  const { branding } = usePlatformBranding();
  return (
    <span className={`relative block overflow-hidden rounded-3xl ${className}`} aria-hidden="true">
      <img
        src={branding.hero_image_url || HERO_STUDENT_IMAGE}
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-center"
        loading="lazy"
      />
      <span className="absolute inset-x-0 bottom-0 h-1.5" style={{ background: primaryColor }} />
    </span>
  );
}

/** Solid floating proof chips around the hero product visual. */
export function HeroChips({ primaryColor }: { primaryColor: string }) {
  const chips = [
    { icon: QrCode, t: "حضور QR", d: "سُجّل في ثوانٍ", cls: "-top-5 start-1 sm:-start-4", delay: "0s" },
    { icon: ClipboardCheck, t: "نتيجة الامتحان", d: "ظهرت فور التسليم", cls: "top-1/3 end-1 sm:-end-4", delay: "1.2s" },
    { icon: BellRing, t: "إشعار ولي الأمر", d: "وصل قبل بدء الحصة", cls: "-bottom-5 start-6", delay: "2.1s" },
  ];
  return (
    <>
      {chips.map((c) => (
        <div
          key={c.t}
          aria-hidden="true"
          className={`wow-float absolute z-10 flex items-center gap-2.5 rounded-2xl border border-line bg-paper-elevated px-3.5 py-2.5 shadow-xl ${c.cls}`}
          style={{ animationDelay: c.delay }}
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: primaryColor }}>
            <c.icon size={18} />
          </span>
          <span className="leading-tight">
            <span className="block text-xs font-extrabold text-ink">{c.t}</span>
            <span className="block text-[11px] text-ink-500">{c.d}</span>
          </span>
        </div>
      ))}
    </>
  );
}

const SUBJECTS = [
  "الرياضيات", "Mathematics", "العلوم", "Science", "اللغة العربية", "English",
  "الحاسب", "Computing", "الدراسات", "Social Studies", "الفنون", "Arts",
  "التربية البدنية", "Sports", "القرآن الكريم", "Qur’an",
];

/** Bilingual subjects ticker — the international-school corridor feel. */
export function SubjectTicker({ primaryColor }: { primaryColor: string }) {
  const row = [...SUBJECTS, ...SUBJECTS];
  return (
    <div className="overflow-hidden border-y border-line bg-[#0d263f] py-3 text-white" aria-hidden="true" dir="ltr">
      <div className="wow-ticker flex w-max items-center gap-8 pe-8">
        {row.map((s, i) => (
          <span key={i} className="flex items-center gap-8 whitespace-nowrap font-display text-sm font-bold">
            {s}
            <span className="h-2 w-2 rotate-45" style={{ background: i % 2 ? "#f5b83d" : primaryColor }} />
          </span>
        ))}
      </div>
    </div>
  );
}

/** Compact campus banner so mobile forms are never lonely. */
export function MobileCampusBanner({
  primaryColor,
  title,
}: {
  primaryColor: string;
  title: string;
}) {
  return (
    <div className="relative mb-8 overflow-hidden rounded-[1.75rem] bg-[#0d263f] px-5 pb-5 pt-5 text-white lg:hidden">
      <p className="relative z-10 font-display text-lg font-extrabold leading-snug">{title}</p>
      <CampusSkyline primaryColor={primaryColor} className="mt-3 block h-28 w-full" />
    </div>
  );
}
