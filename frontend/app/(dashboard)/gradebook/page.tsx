"use client";
import { formatPercent, formatNumber } from "@/lib/utils/numbers";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Select } from "@/components/ui/Select";
import { PageShell } from "@/components/ui/PageShell";
import { getGradebook } from "@/lib/api/campus";

export default function GradebookPage() {
  const [group, setGroup] = useState("");
  const q = useQuery({
    queryKey: ["gradebook", group],
    queryFn: () => getGradebook(group || undefined),
  });
  const data = q.data;
  return (
    <PageShell
      title="سجل الدرجات وقائمة الطلاب"
      description="طلاب مجموعاتك: الحضور ومتوسط الامتحانات المصححة ودرجة كل امتحان."
      isLoading={q.isLoading}
      isError={q.isError}
      onRetry={() => q.refetch()}
    >
      {data && data.groups.length === 0 && (
        <div className="rounded-xl border border-line bg-paper-elevated p-6 text-center text-sm text-ink-500">
          لا توجد مجموعات مسندة إليك بعد. اطلب من الإدارة إسناد مجموعة أو مادة إليك من صفحة تكليفات المعلمين.
        </div>
      )}
      {data && data.groups.length > 0 && (
        <>
          <div className="mb-4 max-w-sm">
            <Select
              label="المجموعة"
              value={group || data.group?.id || ""}
              onChange={(e) => setGroup(e.target.value)}
              options={data.groups.map((g) => ({ value: g.id, label: `${g.name} — ${g.grade_name}` }))}
            />
          </div>
          <div className="overflow-x-auto rounded-xl border border-line bg-paper-elevated">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-paper-muted text-ink-600">
                <tr>
                  <th className="p-2 text-start">الطالب</th>
                  <th className="p-2 text-start">الحضور</th>
                  <th className="p-2 text-start">غياب</th>
                  <th className="p-2 text-start">متوسط الامتحانات</th>
                  {data.assessments.map((a) => (
                    <th key={a.id} className="p-2 text-start">{a.title}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.student_id} className="border-t border-line">
                    <td className="p-2">
                      <span className="font-semibold text-ink">{s.student}</span>
                      {s.student_code && <span className="block text-[11px] text-ink-500" dir="ltr">{s.student_code}</span>}
                    </td>
                    <td className="p-2">{s.attendance.percentage === null ? "—" : `${formatPercent(s.attendance.percentage)}`} <span className="text-xs text-ink-500">({formatNumber(s.attendance.total)} حصة)</span></td>
                    <td className="p-2">{formatNumber(s.attendance.absent)}{s.attendance.excused > 0 ? ` (+${formatNumber(s.attendance.excused)} بعذر)` : ""}</td>
                    <td className="p-2">{s.exams.avg_percentage === null ? "—" : `${formatPercent(s.exams.avg_percentage)}`} <span className="text-xs text-ink-500">({formatNumber(s.exams.graded)} مصحح)</span></td>
                    {data.assessments.map((a) => (
                      <td key={a.id} className="p-2">{s.cells[a.id] === undefined ? "—" : `${formatPercent(s.cells[a.id])}`}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {data.students.length === 0 && (
              <p className="p-4 text-sm text-ink-500">لا يوجد طلاب مسجلون في هذه المجموعة بعد.</p>
            )}
          </div>
          {data.assessments.length === 0 && data.students.length > 0 && (
            <p className="mt-2 text-xs text-ink-500">لا توجد امتحانات مصححة لطلاب هذه المجموعة بعد، لذلك لا تظهر أعمدة درجات.</p>
          )}
        </>
      )}
    </PageShell>
  );
}
