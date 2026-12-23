"use client";

import { useQuery } from "@tanstack/react-query";
import { getProgressSummary } from "@/lib/api/dashboard";
import { localizeNumbersInText } from "@/lib/utils/numbers";

/** Auto-generated plain-language summary of the last 4 weeks (rule-based, a draft). */
export function ProgressSummaryCard({ studentId }: { studentId: string }) {
  const { data } = useQuery({
    queryKey: ["progress-summary", studentId],
    queryFn: () => getProgressSummary(studentId),
  });
  if (!data) return null;
  const lines = data.text.split("\n");
  return (
    <section className="card p-5" aria-labelledby="ps-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="ps-title" className="font-display text-base font-bold text-ink">
          ملخص التقدّم
        </h2>
        <button
          className="rounded-lg border border-line px-3 py-1 text-xs hover:bg-paper-muted"
          onClick={() => navigator.clipboard?.writeText(data.text)}
        >
          نسخ
        </button>
      </div>
      <p className="mt-1 text-xs text-ink-400">مولَّد تلقائيًا من البيانات، وليس تقييمًا نهائيًا</p>
      <ul className="mt-3 space-y-1 text-sm text-ink-700">
        {lines.slice(1).map((l, i) => (
          <li key={i}>{localizeNumbersInText(l.replace(/^- /, ""))}</li>
        ))}
      </ul>
    </section>
  );
}
