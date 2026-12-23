"use client";
import { formatPercent, formatNumber, localizeNumbersInText } from "@/lib/utils/numbers";
import { formatAttendanceRate } from "@/lib/utils/attendanceRate";

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth/store";
import { getSchoolHealth, type DashboardRange } from "@/lib/api/dashboard";

function tone(score: number | null) {
  if (score === null) return "text-ink-500";
  if (score >= 80) return "text-success";
  if (score >= 65) return "text-info";
  if (score >= 50) return "text-warning";
  return "text-danger";
}

/** One-glance school health: a 0-100 score, the main numbers, and what needs attention. */
export function SchoolHealthCard({ days }: { days: DashboardRange }) {
  const userId = useAuthStore((s) => s.user?.id);
  const { data } = useQuery({
    queryKey: ["dashboard", userId, "school-health", days],
    queryFn: () => getSchoolHealth(days),
  });
  if (!data) return null;

  const fmt = (v: number | null) => (v === null ? "—" : `${formatPercent(Math.round(v))}`);

  return (
    <section className="card p-5" aria-labelledby="health-title">
      <h2 id="health-title" className="font-display text-base font-bold text-ink">
        صحة المدرسة
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-4">
        <div>
          <div className={`text-4xl font-bold tabular-nums ${tone(data.score)}`}>
            {data.score === null ? "—" : formatNumber(Math.round(data.score))}
          </div>
          <div className={`text-sm font-semibold ${tone(data.score)}`}>{data.label}</div>
        </div>
        <dl className="grid flex-1 grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-ink-400">الحضور</dt>
            <dd className="font-semibold text-ink">{formatAttendanceRate({ rate: data.attendance_rate })}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-400">متوسط الدرجات</dt>
            <dd className="font-semibold text-ink">{fmt(data.exam_avg)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-400">يحتاجون متابعة</dt>
            <dd className="font-semibold text-ink">
              {formatNumber(data.students_flagged)} من {formatNumber(data.students_total)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-400">بانتظار التصحيح</dt>
            <dd className="font-semibold text-ink">{formatNumber(data.pending_grading)}</dd>
          </div>
        </dl>
      </div>
      {data.notes.length > 0 && (
        <ul className="mt-4 list-disc ps-5 text-sm text-warning">
          {data.notes.map((n) => (
            <li key={n}>{localizeNumbersInText(n)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
