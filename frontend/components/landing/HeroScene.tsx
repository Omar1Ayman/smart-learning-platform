import type { CSSProperties } from "react";
import { BellRing, CalendarDays, Trophy } from "lucide-react";

/**
 * Animated school scene for the landing hero — pure inline SVG + CSS
 * (.lp-* utilities in globals.css). No external images.
 * School building with clock tower and waving flag, drifting clouds,
 * rotating sun, swaying trees, bobbing students with backpacks/books,
 * plus floating HTML cards (announcement, next lesson, exam result).
 * All animation is transform/opacity and stops under prefers-reduced-motion.
 */
export function HeroScene() {
  return (
    <div className="relative mx-auto w-full max-w-2xl">
      {/* glow behind the scene */}
      <div
        className="lp-glow pointer-events-none absolute -inset-6 -z-10 rounded-[2.5rem] bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.28),transparent_60%),radial-gradient(ellipse_at_bottom_left,rgba(14,124,134,0.25),transparent_60%)] blur-2xl"
        aria-hidden="true"
      />

      <div
        className="lp-float-slow relative overflow-hidden rounded-3xl border border-line shadow-card-hover"
        role="img"
        aria-label="رسم متحرك لمبنى مدرسة وطلاب يحملون حقائب وكتبًا في فناء المدرسة"
      >
        <svg viewBox="0 0 640 480" className="block h-auto w-full" aria-hidden="true">
          <defs>
            <linearGradient id="lp-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#bfe6f7" />
              <stop offset="55%" stopColor="#e8f6fd" />
              <stop offset="100%" stopColor="#fdf3d8" />
            </linearGradient>
            <linearGradient id="lp-roof" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#14506e" />
              <stop offset="100%" stopColor="#0d2b45" />
            </linearGradient>
            <linearGradient id="lp-wall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffaf0" />
              <stop offset="100%" stopColor="#f6ead2" />
            </linearGradient>
            <linearGradient id="lp-ground" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8fd694" />
              <stop offset="100%" stopColor="#5cb870" />
            </linearGradient>
          </defs>

          {/* sky */}
          <rect x="0" y="0" width="640" height="480" fill="url(#lp-sky)" />

          {/* sun with rotating rays */}
          <g>
            <g className="lp-spin-slow" style={{ transformOrigin: "84px 78px" }}>
              {Array.from({ length: 8 }).map((_, i) => (
                <line
                  key={i}
                  x1="84"
                  y1="34"
                  x2="84"
                  y2="48"
                  stroke="#f59e0b"
                  strokeWidth="5"
                  strokeLinecap="round"
                  transform={`rotate(${i * 45} 84 78)`}
                />
              ))}
            </g>
            <circle cx="84" cy="78" r="26" fill="#fcd34d" stroke="#f59e0b" strokeWidth="4" />
            <circle cx="76" cy="74" r="3" fill="#92400e" />
            <circle cx="92" cy="74" r="3" fill="#92400e" />
            <path d="M74 84 Q84 92 94 84" fill="none" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
          </g>

          {/* clouds */}
          <g className="lp-cloud" fill="#ffffff" opacity="0.95">
            <ellipse cx="470" cy="64" rx="46" ry="20" />
            <ellipse cx="500" cy="52" rx="34" ry="18" />
            <ellipse cx="440" cy="54" rx="28" ry="15" />
          </g>
          <g className="lp-cloud-slow" fill="#ffffff" opacity="0.8">
            <ellipse cx="210" cy="48" rx="36" ry="15" />
            <ellipse cx="234" cy="40" rx="24" ry="13" />
          </g>

          {/* birds */}
          <g fill="none" stroke="#14506e" strokeWidth="3" strokeLinecap="round" opacity="0.7">
            <path d="M540 118 q8 -8 16 0 q8 -8 16 0" />
            <path d="M150 128 q6 -6 12 0 q6 -6 12 0" />
          </g>

          {/* distant hills */}
          <path d="M0 372 Q120 318 260 360 T640 348 V480 H0 Z" fill="#a8ddb0" opacity="0.65" />

          {/* ===== school building ===== */}
          {/* side wings */}
          <rect x="86" y="258" width="104" height="132" rx="6" fill="url(#lp-wall)" stroke="#e3d3ae" strokeWidth="2" />
          <path d="M76 262 L138 222 L200 262 Z" fill="url(#lp-roof)" />
          <rect x="450" y="258" width="104" height="132" rx="6" fill="url(#lp-wall)" stroke="#e3d3ae" strokeWidth="2" />
          <path d="M440 262 L502 222 L564 262 Z" fill="url(#lp-roof)" />
          {/* wing windows */}
          {[108, 146, 472, 510].map((x) => (
            <g key={x}>
              <rect x={x} y="286" width="26" height="34" rx="12" fill="#8fd0f0" stroke="#b98a54" strokeWidth="3" />
              <rect x={x} y="336" width="26" height="34" rx="12" fill="#fcd34d" stroke="#b98a54" strokeWidth="3" opacity="0.9" />
            </g>
          ))}

          {/* main block */}
          <rect x="190" y="212" width="260" height="178" rx="8" fill="url(#lp-wall)" stroke="#e3d3ae" strokeWidth="2" />
          <path d="M176 216 L320 156 L464 216 Z" fill="url(#lp-roof)" />
          <rect x="176" y="210" width="288" height="10" rx="5" fill="#f59e0b" />

          {/* clock tower */}
          <rect x="292" y="96" width="56" height="76" rx="6" fill="url(#lp-wall)" stroke="#e3d3ae" strokeWidth="2" />
          <path d="M284 100 L320 66 L356 100 Z" fill="#0e7c86" />
          <circle cx="320" cy="128" r="21" fill="#ffffff" stroke="#b98a54" strokeWidth="4" />
          <line x1="320" y1="128" x2="320" y2="115" stroke="#0d2b45" strokeWidth="3.5" strokeLinecap="round" />
          <line
            x1="320"
            y1="128"
            x2="320"
            y2="112"
            stroke="#f59e0b"
            strokeWidth="3"
            strokeLinecap="round"
            className="lp-clock-hand"
            style={{ transformOrigin: "320px 128px" }}
          />
          <circle cx="320" cy="128" r="3" fill="#0d2b45" />

          {/* flag */}
          <line x1="320" y1="66" x2="320" y2="26" stroke="#8a6a3b" strokeWidth="4" strokeLinecap="round" />
          <g className="lp-flag" style={{ transformBox: "fill-box" }}>
            <path d="M320 27 L358 34 L320 45 Z" fill="#f59e0b" />
            <path d="M320 33 L344 37 L320 41 Z" fill="#0e7c86" opacity="0.85" />
          </g>

          {/* sign */}
          <rect x="252" y="226" width="136" height="34" rx="9" fill="#0d2b45" />
          <text x="320" y="250" textAnchor="middle" fontSize="19" fontWeight="700" fill="#fcd34d">
            مدرستنا
          </text>

          {/* main windows */}
          {[214, 262, 352, 400].map((x, i) => (
            <g key={x}>
              <rect x={x} y="276" width="30" height="42" rx="14" fill={i % 2 ? "#fcd34d" : "#8fd0f0"} stroke="#b98a54" strokeWidth="3" />
              <line x1={x + 15} y1="276" x2={x + 15} y2="318" stroke="#b98a54" strokeWidth="2.5" />
            </g>
          ))}

          {/* door + steps */}
          <path d="M296 390 V336 a24 24 0 0 1 48 0 V390 Z" fill="#14506e" />
          <path d="M320 316 V390" stroke="#0d2b45" strokeWidth="3" />
          <circle cx="312" cy="356" r="3.5" fill="#fcd34d" />
          <circle cx="328" cy="356" r="3.5" fill="#fcd34d" />
          <rect x="282" y="390" width="76" height="9" rx="4" fill="#d9c49a" />
          <rect x="270" y="399" width="100" height="9" rx="4" fill="#cbb384" />

          {/* ground + path */}
          <path d="M0 390 H640 V480 H0 Z" fill="url(#lp-ground)" />
          <path d="M296 408 L344 408 L376 480 L264 480 Z" fill="#f3e3bd" />
          {[424, 448, 470].map((y, i) => (
            <line key={y} x1={292 - i * 8} y1={y} x2={348 + i * 8} y2={y} stroke="#e0cb9c" strokeWidth="4" strokeLinecap="round" />
          ))}

          {/* trees */}
          {[
            { x: 52, s: 1 },
            { x: 588, s: 1.1 },
          ].map(({ x, s }) => (
            <g key={x} transform={`translate(${x} 392) scale(${s})`}>
              <rect x="-5" y="-34" width="10" height="36" rx="4" fill="#8a6a3b" />
              <g className="lp-sway" style={{ transformBox: "fill-box" }}>
                <circle cx="0" cy="-62" r="30" fill="#2f9e63" />
                <circle cx="-24" cy="-44" r="20" fill="#3cb371" />
                <circle cx="24" cy="-44" r="20" fill="#27ae60" />
                <circle cx="-10" cy="-66" r="4" fill="#ef4444" />
                <circle cx="14" cy="-52" r="4" fill="#ef4444" />
                <circle cx="2" cy="-42" r="4" fill="#f59e0b" />
              </g>
            </g>
          ))}

          {/* bushes + flowers */}
          {[130, 205, 440, 515].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="396" rx="26" ry="13" fill="#3cb371" />
              <circle cx={x - 10} cy="390" r="4" fill="#ec4899" />
              <circle cx={x + 8} cy="388" r="4" fill="#fcd34d" />
            </g>
          ))}

          {/* ===== students ===== */}
          {/* student 1 — boy with backpack, walking */}
          <g className="lp-walk">
            <g className="lp-bob">
              <rect x="150" y="416" width="17" height="26" rx="7" fill="#ef4444" />
              <rect x="164" y="410" width="30" height="38" rx="12" fill="#14506e" />
              <circle cx="179" cy="394" r="15" fill="#f2c79b" />
              <path d="M164 392 a15 15 0 0 1 30 0 l0 -4 a15 12 0 0 0 -30 0 Z" fill="#3b2a1e" />
              <circle cx="174" cy="395" r="2.2" fill="#26303b" />
              <circle cx="185" cy="395" r="2.2" fill="#26303b" />
              <path d="M173 402 Q179 407 186 402" fill="none" stroke="#26303b" strokeWidth="2.4" strokeLinecap="round" />
              <rect x="168" y="446" width="9" height="20" rx="4" fill="#0d2b45" />
              <rect x="183" y="446" width="9" height="20" rx="4" fill="#0d2b45" />
              <ellipse cx="171" cy="468" rx="7" ry="4" fill="#26303b" />
              <ellipse cx="189" cy="468" rx="7" ry="4" fill="#26303b" />
            </g>
          </g>

          {/* student 2 — girl with headscarf holding a book */}
          <g className="lp-bob-delay">
            <rect x="428" y="412" width="32" height="40" rx="13" fill="#0e7c86" />
            <path d="M428 398 a16 17 0 0 1 32 0 l3 20 a19 10 0 0 1 -38 0 Z" fill="#f59e0b" />
            <circle cx="444" cy="398" r="12.5" fill="#e8b088" />
            <circle cx="440" cy="399" r="2" fill="#26303b" />
            <circle cx="449" cy="399" r="2" fill="#26303b" />
            <path d="M439 405 Q444 409 450 405" fill="none" stroke="#26303b" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="452" y="424" width="20" height="15" rx="2" fill="#8b5cf6" transform="rotate(10 462 431)" />
            <rect x="434" y="450" width="9" height="17" rx="4" fill="#0d2b45" />
            <rect x="447" y="450" width="9" height="17" rx="4" fill="#0d2b45" />
            <ellipse cx="437" cy="469" rx="7" ry="4" fill="#26303b" />
            <ellipse cx="453" cy="469" rx="7" ry="4" fill="#26303b" />
          </g>

          {/* student 3 — small kid waving, with stacked books beside */}
          <g className="lp-bob">
            <rect x="508" y="426" width="26" height="30" rx="11" fill="#f59e0b" />
            <circle cx="521" cy="412" r="13" fill="#c98a5e" />
            <path d="M508 410 a13 13 0 0 1 26 0 l0 -3 a13 10 0 0 0 -26 0 Z" fill="#1f1710" />
            <circle cx="517" cy="413" r="2" fill="#26303b" />
            <circle cx="526" cy="413" r="2" fill="#26303b" />
            <path d="M516 419 Q521 423 527 419" fill="none" stroke="#26303b" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M532 430 Q546 418 544 404" fill="none" stroke="#c98a5e" strokeWidth="7" strokeLinecap="round" />
            <rect x="513" y="454" width="8" height="14" rx="4" fill="#14506e" />
            <rect x="523" y="454" width="8" height="14" rx="4" fill="#14506e" />
          </g>
          {/* book stack */}
          <g>
            <rect x="556" y="456" width="44" height="11" rx="3" fill="#3b82f6" />
            <rect x="560" y="445" width="38" height="11" rx="3" fill="#ef4444" />
            <rect x="564" y="434" width="32" height="11" rx="3" fill="#10b981" />
            <rect x="560" y="459" width="36" height="3" fill="#ffffff" opacity="0.75" />
            <rect x="564" y="448" width="30" height="3" fill="#ffffff" opacity="0.75" />
          </g>

          {/* giant pencil leaning by the path */}
          <g transform="rotate(24 96 448)">
            <rect x="88" y="402" width="15" height="52" rx="3" fill="#fcd34d" />
            <path d="M88 402 L95.5 384 L103 402 Z" fill="#f2c79b" />
            <path d="M92.5 391 L95.5 384 L98.5 391 Z" fill="#26303b" />
            <rect x="88" y="446" width="15" height="8" fill="#ec4899" />
          </g>
        </svg>
      </div>

      {/* floating card — announcement */}
      <div className="lp-float absolute -top-4 start-2 flex items-center gap-3 rounded-2xl border border-line bg-paper-elevated/95 px-4 py-3 shadow-card-hover backdrop-blur sm:-start-5 sm:top-8">
        <span className="lp-bell grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-dark dark:text-accent-light">
          <BellRing size={20} aria-hidden="true" />
        </span>
        <span>
          <span className="flex items-center gap-2 text-sm font-bold text-ink">
            إعلان جديد
            <span className="lp-pulse-dot h-2 w-2 rounded-full bg-success text-success" aria-hidden="true" />
          </span>
          <span className="block text-xs text-ink-500">اجتماع أولياء الأمور · الخميس</span>
        </span>
      </div>

      {/* floating card — next lesson */}
      <div
        className="lp-float-delay absolute top-16 end-2 hidden items-center gap-3 rounded-2xl border border-line bg-paper-elevated/95 px-4 py-3 shadow-card-hover backdrop-blur sm:flex lg:-end-5"
        style={{ "--lp-rot": "2deg" } as CSSProperties}
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0e7c86]/15 text-[#0e7c86] dark:text-teal-300">
          <CalendarDays size={20} aria-hidden="true" />
        </span>
        <span>
          <span className="block text-sm font-bold text-ink">الحصة القادمة</span>
          <span className="block text-xs text-ink-500">رياضيات · ٩:٠٠ صباحًا</span>
        </span>
      </div>

      {/* floating card — exam result */}
      <div
        className="lp-float-delay absolute -bottom-5 end-3 w-48 rounded-2xl border border-line bg-paper-elevated/95 px-4 py-3 shadow-card-hover backdrop-blur sm:end-8"
        style={{ "--lp-rot": "-2deg" } as CSSProperties}
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-bold text-ink">
            <Trophy size={17} className="text-accent" aria-hidden="true" />
            نتيجة الامتحان
          </span>
          <span className="font-display text-lg font-extrabold text-success">٩٨٪</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-muted" aria-hidden="true">
          <div
            className="lp-bar h-full rounded-full bg-gradient-to-l from-success to-teal-400"
            style={{ "--lp-w": "92%" } as CSSProperties}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-ink-500">تصحيح تلقائي فور التسليم</p>
      </div>
    </div>
  );
}
