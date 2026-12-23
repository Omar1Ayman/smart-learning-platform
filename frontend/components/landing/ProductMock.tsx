"use client";
import { formatNumber, formatPercent, formatTime } from "@/lib/utils/numbers";

import {
  BellRing, CalendarDays, Check, ClipboardList, KeyRound, QrCode, Wallet,
} from "lucide-react";
import { PlatformLogo } from "./PlatformLogo";

/**
 * CSS product visual: an app-like dashboard mock (illustrative data,
 * labelled as such) used on About / login instead of text-only pages.
 * One primary colour throughout.
 */
export function ProductMock({
  platformName,
  logoUrl,
  primaryColor,
  compact = false,
}: {
  platformName: string;
  logoUrl?: string;
  primaryColor: string;
  compact?: boolean;
}) {
  const rows = [
    { icon: CalendarDays, t: "الحصة القادمة", d: `رياضيات · الصف الأول · ${formatTime("09:00")}` },
    { icon: ClipboardList, t: "امتحان العلوم", d: "تصحيح تلقائي · النتيجة فور التسليم" },
    { icon: QrCode, t: "حضور اليوم", d: `تسجيل بـ QR · ${formatPercent(94, 0)} حاضر` },
    ...(compact
      ? []
      : [
          { icon: Wallet, t: "الرسوم", d: "المستحق والمدفوع واضح لولي الأمر" },
          { icon: BellRing, t: "إعلان جديد", d: "اجتماع أولياء الأمور · الخميس" },
        ]),
    { icon: KeyRound, t: "دخول بلا بريد", d: "كود للطالب · جوال للمعلم وولي الأمر" },
  ];
  return (
    <div
      className={`mx-auto w-full rounded-[2rem] border border-line bg-paper-elevated text-ink shadow-card-hover ${
        compact ? "max-w-[20rem] p-4" : "max-w-[26rem] p-4 sm:p-6"
      }`}
      role="img"
      aria-label="معاينة توضيحية للوحة تحكم المنصة ببيانات افتراضية"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <PlatformLogo logoUrl={logoUrl} primaryColor={primaryColor} size={44} />
          <div>
            <p className="font-display font-bold">{platformName}</p>
            <p className="text-xs text-ink-500">لوحة اليوم · بيانات توضيحية</p>
          </div>
        </div>
        <span
          className="rounded-full px-3 py-1 text-xs font-bold text-white"
          style={{ background: primaryColor }}
        >
          مباشر
        </span>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        {[
          ["الحضور اليوم", formatPercent(94, 0)],
          ["امتحان جارٍ", formatNumber(1)],
          ["إعلانات", formatNumber(3)],
        ].map(([a, b]) => (
          <div key={a} className="rounded-2xl bg-paper-muted p-3">
            <p className="font-display text-xl font-extrabold sm:text-2xl">{b}</p>
            <p className="mt-1 text-[11px] text-ink-500 sm:text-xs">{a}</p>
          </div>
        ))}
      </div>

      {/* attendance bar — static width, visible immediately */}
      <div className="mt-4" aria-hidden="true">
        <div className="mb-1.5 flex justify-between text-[11px] font-bold text-ink-500">
          <span>نسبة حضور الأسبوع</span>
          <span>{formatPercent(92, 0)}</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-paper-muted">
          <div className="h-full w-[92%] rounded-full" style={{ background: primaryColor }} />
        </div>
      </div>

      {/* Weekly rhythm chart + class faces (illustrative). Hidden in
          compact (auth panels): the full card overflowed the viewport. */}
      {!compact && (
      <div className="mt-4 grid grid-cols-[1fr_auto] items-end gap-4 rounded-2xl bg-paper-muted p-3.5" aria-hidden="true">
        <div>
          <p className="mb-2 text-[11px] font-bold text-ink-500">إيقاع الأسبوع · الحضور والامتحانات</p>
          <div className="flex h-16 items-end gap-1.5">
            {[55, 80, 64, 92, 74, 100, 86].map((h, i) => (
              <span
                key={i}
                className="wow-bar flex-1 rounded-t-lg"
                style={{
                  height: `${h}%`,
                  background: i === 5 ? "#f5b83d" : primaryColor,
                  animationDelay: `${i * 0.09}s`,
                }}
              />
            ))}
          </div>
          <div className="mt-1.5 flex gap-1.5 text-center text-[9px] font-bold text-ink-500">
            {["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"].map((d) => (
              <span key={d} className="flex-1">{d}</span>
            ))}
          </div>
        </div>
        <div className="pb-1">
          <div className="flex -space-x-2" dir="ltr">
            {["س", "ن", "ع", "ل"].map((ch, i) => (
              <span
                key={ch}
                className="grid h-9 w-9 place-items-center rounded-full border-2 border-paper-elevated font-display text-xs font-extrabold text-white"
                style={{ background: ["#1e3a8a", primaryColor, "#7c3aed", "#0891b2"][i] }}
              >
                {ch}
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-center text-[10px] font-bold text-ink-500">فصلك اليوم</p>
        </div>
      </div>
      )}

      <div className={compact ? "mt-3 space-y-2" : "mt-4 space-y-3"}>
        {rows.map((r) => (
          <div key={r.t} className={`flex items-center gap-3 rounded-2xl border border-line ${compact ? "p-3" : "p-3.5"}`}>
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white"
              style={{ background: primaryColor }}
            >
              <r.icon size={19} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{r.t}</p>
              <p className="truncate text-xs text-ink-500">{r.d}</p>
            </div>
            <Check className="ms-auto shrink-0 text-success" size={18} />
          </div>
        ))}
      </div>

      {!compact && (
      <div
        className="mt-5 grid grid-cols-5 gap-1 rounded-2xl bg-paper-muted p-2 text-center text-[10px] font-bold text-ink-500"
        aria-hidden="true"
      >
        {["الرئيسية", "الطلاب", "الحضور", "الجدول", "الإشعارات"].map((x, i) => (
          <span
            key={x}
            className={`rounded-xl px-1 py-2 ${i === 0 ? "text-white" : ""}`}
            style={i === 0 ? { background: primaryColor } : undefined}
          >
            {x}
          </span>
        ))}
      </div>
      )}
    </div>
  );
}
