"use client";
import { formatPercent, formatNumber } from "@/lib/utils/numbers";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PageShell } from "@/components/ui/PageShell";
import { downloadAttendanceReport, getAttendanceReport } from "@/lib/api/dashboard";
import { toastError } from "@/lib/utils/toast";

const PAGE_SIZE = 50;

export default function AttendanceReportPage() {
  const [days, setDays] = useState(30);
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["attendance-report", days, page],
    queryFn: () => getAttendanceReport(days, page, PAGE_SIZE),
    placeholderData: (prev) => prev,
  });
  const rows = q.data?.students ?? [];
  const total = q.data?.total ?? 0;
  return (
    <PageShell
      title="تقرير الحضور"
      description={q.data?.average_rate != null ? `متوسط الحضور: ${formatPercent(q.data.average_rate)}` : undefined}
      isLoading={q.isLoading}
      isError={q.isError}
      onRetry={q.refetch}
      isEmpty={!q.isLoading && rows.length === 0}
      emptyTitle="لا توجد سجلات حضور في هذه الفترة"
      pagination={{
        page,
        totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
        totalItems: total,
        pageSize: PAGE_SIZE,
        onPageChange: setPage,
        isLoading: q.isFetching,
      }}
      actions={
        <div className="flex items-center gap-2">
          <select
            aria-label="الفترة"
            className="rounded-lg border border-line bg-paper px-2 py-1 text-sm"
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value));
              setPage(1);
            }}
          >
            {[7, 30, 90].map((d) => (
              <option key={d} value={d}>
                آخر {formatNumber(d)} يوم
              </option>
            ))}
          </select>
          <button
            className="rounded-lg border border-line px-3 py-1 text-sm hover:bg-paper-muted"
            onClick={() => downloadAttendanceReport(days as 7 | 30 | 90).catch((e) => toastError(e, "تعذّر التصدير"))}
          >
            تصدير Excel
          </button>
        </div>
      }
    >
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-start text-ink-400">
              <th className="p-3 text-start">الطالب</th>
              <th className="p-3 text-start">المجموعة</th>
              <th className="p-3 text-start">حضور</th>
              <th className="p-3 text-start">تأخر</th>
              <th className="p-3 text-start">غياب</th>
              <th className="p-3 text-start">بعذر</th>
              <th className="p-3 text-start">النسبة</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.student_id}-${r.group}`} className="border-t border-line">
                <td className="p-3">{r.student}</td>
                <td className="p-3">{r.group}</td>
                <td className="p-3">{r.present}</td>
                <td className="p-3">{r.late}</td>
                <td className="p-3">{r.absent}</td>
                <td className="p-3">{r.excused}</td>
                <td className={`p-3 font-bold ${r.rate != null && r.rate < 75 ? "text-danger" : ""}`}>
                  {r.rate != null ? `${formatPercent(r.rate)}` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PageShell>
  );
}
