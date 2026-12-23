"use client";
import { formatPercent, formatFraction, formatNumber } from "@/lib/utils/numbers";

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth/store";
import { getStudentWeakAreas } from "@/lib/api/dashboard";

/**
 * "Where am I losing marks?" — accuracy per question bank over the last
 * 90 days, with the most-missed questions. Hidden until the student has at
 * least one graded answer, so new students never see an empty box.
 */
export function WeakAreasCard() {
  const userId = useAuthStore((s) => s.user?.id);
  const { data } = useQuery({
    queryKey: ["dashboard", userId, "student-weak-areas"],
    queryFn: () => getStudentWeakAreas(90),
  });

  if (!data || data.areas.length === 0) return null;

  return (
    <section className="card p-5" aria-labelledby="weak-areas-title">
      <h2 id="weak-areas-title" className="font-display text-lg font-bold text-ink">
        أين تفقد الدرجات؟
      </h2>
      <p className="mt-1 text-xs text-ink-400">
        نسبة إجاباتك الصحيحة في كل بنك أسئلة خلال آخر {formatNumber(90)} يومًا.
        {data.weak_count > 0
          ? ` ${formatNumber(data.weak_count)} يحتاج مراجعة.`
          : " كل المجالات في مستوى جيد."}
      </p>

      <ul className="mt-4 flex flex-col gap-3">
        {data.areas.map((a) => (
          <li key={a.bank_id}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-ink">
                {a.bank_name}
                {a.subject_name ? (
                  <span className="text-xs text-ink-400"> · {a.subject_name}</span>
                ) : null}
              </span>
              <span className={a.weak ? "font-bold text-danger" : "text-ink-700"}>
                {formatPercent(Math.round(a.accuracy))}
                <span className="text-xs text-ink-400">
                  {" "}
                  ({formatFraction(a.correct, a.answered)})
                </span>
              </span>
            </div>
            <div
              className="mt-1 h-2 overflow-hidden rounded-full bg-paper-muted"
              role="progressbar"
              aria-valuenow={Math.round(a.accuracy)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`نسبة الإجابات الصحيحة في ${a.bank_name}`}
            >
              <div
                className={`h-full rounded-full ${a.weak ? "bg-danger" : "bg-success"}`}
                style={{ width: `${Math.max(2, Math.min(100, a.accuracy))}%` }}
              />
            </div>
          </li>
        ))}
      </ul>

      {data.most_missed.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-sm font-bold text-ink">أكثر الأسئلة التي أخطأت فيها</h3>
          <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm text-ink-700">
            {data.most_missed.map((m) => (
              <li key={m.question_id}>{m.text}</li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
