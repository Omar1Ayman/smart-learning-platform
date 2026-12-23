"use client";
import { formatPercent, formatDate, formatNumber } from "@/lib/utils/numbers";

import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getStudentTimeline } from "@/lib/api/dashboard";

/** 12-week attendance and exam trend, plus the latest events for one student. */
export function StudentTimelineSection({ studentId }: { studentId: string }) {
  const { data } = useQuery({
    queryKey: ["student-timeline", studentId],
    queryFn: () => getStudentTimeline(studentId),
  });
  if (!data) return null;

  const hasData = data.weeks.some((w) => w.sessions > 0 || w.exams > 0);
  const rows = data.weeks.map((w) => ({
    label: formatDate(w.week_start, { day: "numeric", month: "short" }),
    attendance: w.attendance_pct,
    exams: w.exam_avg,
  }));

  return (
    <section className="card p-5" aria-labelledby="timeline-title">
      <h2 id="timeline-title" className="font-display text-base font-bold text-ink">
        تطور الطالب (آخر {formatNumber(12)} أسبوعًا)
      </h2>
      {!hasData ? (
        <p className="mt-3 rounded-lg bg-paper-muted p-3 text-sm text-ink-500">
          لا توجد بيانات حضور أو امتحانات في هذه الفترة.
        </p>
      ) : (
        <>
          <div className="mt-3" style={{ width: "100%", height: 240 }} dir="ltr">
            <ResponsiveContainer>
              <LineChart data={rows} margin={{ top: 5, right: 8, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6B7280" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#6B7280" }} tickFormatter={(v: number) => formatPercent(v, 0)} />
                <Tooltip formatter={(v) => (typeof v === "number" ? `${formatPercent(v)}` : v)} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="attendance"
                  name="الحضور ٪"
                  stroke="#10B981"
                  strokeWidth={2}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="exams"
                  name="متوسط الامتحانات ٪"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          {data.events.length > 0 && (
            <ul className="mt-4 divide-y divide-line text-sm">
              {data.events.slice(0, 8).map((e, i) => (
                <li key={`${e.date}-${i}`} className="flex justify-between gap-3 py-2">
                  <span className="text-ink-700">{e.label}</span>
                  <span className="text-xs text-ink-400">{formatDate(e.date)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
