"use client";
import { formatNumber } from "@/lib/utils/numbers";

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth/store";
import { getWeeklyDigest } from "@/lib/api/parent";

export function WeeklyDigestCard() {
  const userId = useAuthStore((s) => s.user?.id);
  const q = useQuery({ queryKey: ["parent", userId, "weekly-digest"], queryFn: getWeeklyDigest });
  const children = q.data?.children ?? [];
  if (q.isLoading || q.isError || children.length === 0) return null;

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-line px-5 py-3">
        <h2 className="font-display text-base font-bold text-ink">ملخص الأسبوع</h2>
        <p className="text-xs text-ink-500">
          آخر {q.data?.period_days} أيام · من <bdi dir="ltr">{q.data?.from}</bdi> إلى <bdi dir="ltr">{q.data?.to}</bdi>
        </p>
      </div>
      <ul className="divide-y divide-line">
        {children.map((c) => (
          <li key={c.student_id} className="flex flex-col gap-2 px-5 py-4">
            <div className="font-semibold text-ink">{c.name}</div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-700 dark:text-ink-300">
              <span>الحضور: {formatNumber(c.attendance.present)} من {c.attendance.sessions}</span>
              <span>تأخر: {c.attendance.late}</span>
              <span>غياب: {c.attendance.absent}</span>
              <span>امتحانات: {c.exams.length}</span>
            </div>
            {c.attention.length === 0 ? (
              <p className="text-sm text-success">لا توجد ملاحظات هذا الأسبوع.</p>
            ) : (
              <ul className="list-disc ps-5 text-sm text-warning">
                {c.attention.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
