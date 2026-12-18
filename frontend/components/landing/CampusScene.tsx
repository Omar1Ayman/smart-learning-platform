"use client";

import { BellRing, ClipboardCheck, QrCode } from "lucide-react";

/**
 * Original CSS/SVG campus artwork: arched international-school facade,
 * clock tower, sun disc and trees. Pure decoration (aria-hidden),
 * solid colours only — no opacity fade anywhere, so nothing looks washed.
 * Motion is transform-only (slow float / ticker) and is disabled by the
 * global prefers-reduced-motion rule in globals.css.
 */
export function CampusSkyline({
  primaryColor,
  className = "",
}: {
  primaryColor: string;
  className?: string;
}) {
  const windows = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  return (
    <svg
      viewBox="0 0 720 240"
      className={className}
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMax slice"
    >
      {/* sun / moon disc */}
      <circle cx="612" cy="52" r="34" fill="#f5b83d" />
      <circle cx="612" cy="52" r="48" fill="none" stroke="#f5b83d" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
      {/* distant blocks */}
      <rect x="8" y="118" width="92" height="122" rx="6" fill="#16324f" />
      <rect x="620" y="104" width="92" height="136" rx="6" fill="#16324f" />
      {windows.map((i) => (
        <rect key={`l${i}`} x={24 + (i % 3) * 26} y={136 + Math.floor(i / 3) * 26} width="14" height="16" rx="3" fill={i % 3 === 0 ? "#f5b83d" : "#9fd8dd"} />
      ))}
      {windows.map((i) => (
        <rect key={`r${i}`} x={636 + (i % 3) * 26} y={122 + Math.floor(i / 3) * 26} width="14" height="16" rx="3" fill={i % 4 === 0 ? "#f5b83d" : "#9fd8dd"} />
      ))}
      {/* main facade */}
      <rect x="120" y="96" width="480" height="144" rx="10" fill="#0d263f" />
      <rect x="120" y="96" width="480" height="14" rx="7" fill={primaryColor} />
      {/* clock tower */}
      <rect x="322" y="34" width="76" height="206" rx="8" fill="#102f4d" />
      <path d="M312 40 L360 6 L408 40 Z" fill={primaryColor} />
      <line x1="360" y1="6" x2="360" y2="-14" stroke="#f5b83d" strokeWidth="4" />
      <circle cx="360" cy="72" r="24" fill="#fff8e7" />
      <circle cx="360" cy="72" r="24" fill="none" stroke="#f5b83d" strokeWidth="4" />
      <path d="M360 72 L360 56 M360 72 L372 78" stroke="#0d263f" strokeWidth="4" strokeLinecap="round" />
      {/* arched windows */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const x = 146 + i * 52 + (i > 2 ? 76 : 0);
        return (
          <g key={i}>
            <path d={`M${x} 196 v-44 a17 17 0 0 1 34 0 v44 Z`} fill={i % 2 ? "#9fd8dd" : "#f7c65c"} />
            <line x1={x + 17} y1="136" x2={x + 17} y2="196" stroke="#0d263f" strokeWidth="3" />
          </g>
        );
      })}
      {/* grand entrance arch */}
      <path d="M326 240 v-58 a34 34 0 0 1 68 0 v58 Z" fill={primaryColor} />
      <path d="M340 240 v-50 a20 20 0 0 1 40 0 v50 Z" fill="#fff8e7" />
      {/* trees */}
      {[104, 600].map((x) => (
        <g key={x}>
          <rect x={x - 4} y="196" width="8" height="44" rx="3" fill="#7a4a21" />
          <circle cx={x} cy="176" r="30" fill="#1d8a6e" />
          <circle cx={x - 22} cy="194" r="20" fill="#27a37f" />
          <circle cx={x + 22} cy="194" r="20" fill="#16755c" />
        </g>
      ))}
      {/* ground line */}
      <rect x="0" y="236" width="720" height="4" fill={primaryColor} />
    </svg>
  );
}

/** Solid floating proof chips around the hero product visual. */
export function HeroChips({ primaryColor }: { primaryColor: string }) {
  const chips = [
    { icon: QrCode, t: "حضور QR", d: "سُجّل في ثوانٍ", cls: "-top-5 -start-2 sm:-start-8", delay: "0s" },
    { icon: ClipboardCheck, t: "نتيجة الامتحان", d: "ظهرت فور التسليم", cls: "top-1/3 -end-2 sm:-end-8", delay: "1.2s" },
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
    <div className="relative mb-8 overflow-hidden rounded-[1.75rem] bg-[#0d263f] px-5 pb-0 pt-5 text-white lg:hidden">
      <p className="relative z-10 font-display text-lg font-extrabold leading-snug">{title}</p>
      <CampusSkyline primaryColor={primaryColor} className="mt-3 block h-28 w-full" />
    </div>
  );
}
