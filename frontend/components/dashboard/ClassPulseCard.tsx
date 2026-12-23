"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth/store";
import Link from "next/link";
import { getClassPulse } from "@/lib/api/dashboard";
import { formatNumber, formatPercent, isolateCode } from "@/lib/utils/numbers";

const pct = (v: number | null) => (v === null ? "—" : formatPercent(Math.round(v), 0));

/** One row per group the teacher teaches: attendance, exam average, students to watch. */
export function ClassPulseCard() {
  const userId = useAuthStore((s) => s.user?.id);
  const { data } = useQuery({ queryKey: ["dashboard", userId, "class-pulse"], queryFn: getClassPulse });
  if (!data || data.groups.length === 0) return null;

  return (
    <section className="card p-5" aria-labelledby="pulse-title">
      <h2 id="pulse-title" className="font-display text-base font-bold text-ink">
        نبض فصولي
      </h2>
      <p className="mt-1 text-xs text-ink-400">آخر {formatNumber(data.days)} يومًا</p>
      <ul className="mt-3 divide-y divide-line">
        {data.groups.map((g) => (
          <li key={g.group_id} className="py-3">
            <div className="flex items-center justify-between gap-3">
              <Link href={`/enrollments?group=${g.group_id}`} className="font-medium text-ink hover:underline">
                {isolateCode(g.group_name)}
              </Link>
              {g.flagged > 0 && (
                <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-bold text-warning">
                  {formatNumber(g.flagged)} يحتاج متابعة
                </span>
              )}
            </div>
            <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-700">
              <div className="flex gap-1">
                <dt className="text-ink-400">الطلاب</dt>
                <dd>{formatNumber(g.students)}</dd>
              </div>
              <div className="flex gap-1">
                <dt className="text-ink-400">الحضور</dt>
                <dd>{pct(g.attendance_pct)}</dd>
              </div>
              <div className="flex gap-1">
                <dt className="text-ink-400">متوسط الدرجات</dt>
                <dd>{pct(g.exam_avg)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
