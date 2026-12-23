"use client";

import type { DashboardRange } from "@/lib/api/dashboard";

const RANGES: Array<{ value: DashboardRange; label: string }> = [
  { value: 7, label: "٧ أيام" },
  { value: 14, label: "١٤ يومًا" },
  { value: 30, label: "٣٠ يومًا" },
  { value: 90, label: "٩٠ يومًا" },
];

interface DateRangeSelectorProps {
  value: DashboardRange;
  onChange: (v: DashboardRange) => void;
}

/**
 * Wave D0c-3a — range switcher for the dashboard. Pill-style buttons
 * (not a dropdown) because there are only 4 options and the choice is
 * frequent — a dropdown would hide them behind one extra click.
 */
export function DateRangeSelector({ value, onChange }: DateRangeSelectorProps) {
  return (
    <div
      role="group"
      aria-label="الفترة الزمنية"
      className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-line bg-paper-elevated p-0.5"
    >
      {RANGES.map((r) => {
        const active = value === r.value;
        return (
          <button
            key={r.value}
            type="button"
            onClick={() => onChange(r.value)}
            className={`whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors sm:px-2.5 ${
              active
                ? "bg-ink text-white dark:bg-accent dark:text-[#111827]"
                : "text-ink-400 hover:bg-paper-muted hover:text-ink"
            }`}
            aria-pressed={active}
          >
            {r.label}
          </button>
        );
      })}
    </div>
  );
}
