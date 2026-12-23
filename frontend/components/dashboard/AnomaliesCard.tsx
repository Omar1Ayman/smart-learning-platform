"use client";
import { localizeNumbersInText } from "@/lib/utils/numbers";

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth/store";
import { getAttendanceAnomalies } from "@/lib/api/dashboard";

const KIND: Record<string, string> = {
  streak: "غياب متتابع",
  weekday: "نمط يوم محدد",
  drop: "انخفاض مفاجئ",
  mass_absence: "غياب جماعي",
};

/** Rule-based attendance patterns worth a look (streaks, same-weekday absences, drops, mass absence). */
export function AnomaliesCard() {
  const userId = useAuthStore((s) => s.user?.id);
  const { data } = useQuery({ queryKey: ["dashboard", userId, "att-anomalies"], queryFn: getAttendanceAnomalies });
  if (!data || data.items.length === 0) return null;
  return (
    <section className="card p-5" aria-labelledby="anom-title">
      <h2 id="anom-title" className="font-display text-base font-bold text-ink">
        أنماط غياب تستحق النظر
      </h2>
      <p className="mt-1 text-xs text-ink-400">قواعد بسيطة وقابلة للتفسير، وليست حكمًا نهائيًا</p>
      <ul className="mt-3 divide-y divide-line">
        {data.items.slice(0, 8).map((a, i) => (
          <li key={i} className="flex items-start justify-between gap-3 py-2 text-sm">
            <div>
              <div className="font-medium text-ink">{a.student ?? a.group}</div>
              <div className="text-ink-600">{localizeNumbersInText(a.detail)}</div>
              {a.student && <div className="text-xs text-ink-400">{a.group}</div>}
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${a.severity === "HIGH" ? "bg-danger/10 text-danger" : "bg-warning/15 text-warning"}`}
            >
              {KIND[a.type]}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
