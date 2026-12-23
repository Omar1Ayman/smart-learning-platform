"use client";
import { isolateCode, formatDate, formatNumber, formatTime } from "@/lib/utils/numbers";
import { formatAttendanceRate } from "@/lib/utils/attendanceRate";
import { statusLabelAr } from "@/lib/utils/enumLabels";

import { useQuery } from "@tanstack/react-query";
import { PageShell } from "@/components/ui/PageShell";
import { myAttendance } from "@/lib/api/campus";
import { ATTENDANCE_STATUS_STYLE } from "@/lib/api/parent";

export default function MyAttendancePage() {
  const q = useQuery({ queryKey: ["my-attendance"], queryFn: () => myAttendance() });
  const s = q.data?.summary;
  return (
    <PageShell
      title="حضوري وغيابي"
      description="سجل حضورك في الحصص المكتملة."
      isLoading={q.isLoading}
      isError={q.isError}
      onRetry={() => q.refetch()}
    >
      {s && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["نسبة الحضور", formatAttendanceRate({ present: s.present, late: s.late, total: s.total, percentage: s.percentage })],
            ["حصص مكتملة", formatNumber(s.total)],
            ["حاضر", formatNumber(s.present)],
            ["متأخر", formatNumber(s.late)],
            ["غائب", formatNumber(s.absent)],
            ["بعذر", formatNumber(s.excused)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line bg-paper-elevated p-3 text-center">
              <div className="text-xs text-ink-500">{k}</div>
              <div className="mt-1 text-lg font-bold text-ink">{v}</div>
            </div>
          ))}
        </div>
      )}
      <ul className="space-y-2">
        {(q.data?.records ?? []).map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper-elevated p-3 text-sm">
            <div>
              <span className="font-semibold text-ink">{formatDate(r.date)}</span>
              <span className="text-ink-500"> · {isolateCode(r.group_name)}{r.course_name ? ` · ${r.course_name}` : ""} · </span>
              <span className="text-ink-500">{formatTime(r.start_time)} - {formatTime(r.end_time)}</span>
            </div>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ATTENDANCE_STATUS_STYLE[r.status] ?? ""}`}>
              {statusLabelAr(r.status)}
            </span>
          </li>
        ))}
        {q.data && q.data.records.length === 0 && (
          <li className="rounded-xl border border-line bg-paper-elevated p-6 text-center text-sm text-ink-500">
            لا توجد حصص مكتملة مسجلة بعد. سيظهر سجل حضورك هنا بعد أول حصة.
          </li>
        )}
      </ul>
    </PageShell>
  );
}
