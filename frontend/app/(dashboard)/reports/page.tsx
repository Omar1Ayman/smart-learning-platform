"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ErrorState } from "@/components/ui/States";
import { Skeleton } from "@/components/ui/Skeleton";
import { arabicPlural } from "@/lib/utils/arabicPlural";
import { formatFraction, formatNumber, formatPercent, isolateCode, formatDate } from "@/lib/utils/numbers";
import {
  getAdminReports,
  type DashboardRange,
} from "@/lib/api/dashboard";
import { useUrlState } from "@/lib/hooks/useUrlState";
import type { TeacherActivity, TeacherActivityRow } from "@/types";

const ALLOWED_RANGES: DashboardRange[] = [7, 14, 30, 90];

function parseRange(raw: string, fallback: DashboardRange = 7): DashboardRange {
  const n = parseInt(raw, 10);
  return (ALLOWED_RANGES as number[]).includes(n) ? (n as DashboardRange) : fallback;
}

const ACTIVITY_META: Record<
  TeacherActivity,
  { label: string; cls: string; dot: string }
> = {
  active: { label: "نشط", cls: "bg-success/10 text-success", dot: "bg-success" },
  low: { label: "منخفض", cls: "bg-accent/20 text-accent-dark", dot: "bg-accent" },
  inactive: { label: "خامل", cls: "bg-ink-50 text-ink-400", dot: "bg-ink-400" },
};

export default function ReportsPage() {
  const [rangeRaw, setRangeRaw] = useUrlState("range", "7");
  const days = parseRange(rangeRaw, 7);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["dashboard", "reports", days],
    queryFn: () => getAdminReports(days),
    refetchInterval: 60_000,
  });

  if (isLoading) return <ReportsSkeleton />;
  if (isError || !data) return <ErrorState message="تعذّر تحميل التقارير." />;

  const { attendance, exams, teachers } = data;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display text-ink">التقارير</h1>
          <p className="mt-1 text-sm text-ink-400">
            نظرة شاملة على الحضور والامتحانات ونشاط المعلمين
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ALLOWED_RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRangeRaw(String(r))}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                days === r
                  ? "bg-ink text-white dark:bg-accent dark:text-[#111827]"
                  : "bg-ink-50 text-ink-700 hover:bg-ink-100"
              }`}
            >
              {arabicPlural(r, { zero: "أيام", one: "يوم", two: "يومان", few: "أيام", many: "يومًا" })}
            </button>
          ))}
          <ButtonLink href="/settings/data" variant="ghost" className="text-xs">
              تصدير البيانات الخام
            </ButtonLink>
        </div>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          label="نسبة الحضور"
          value={
            attendance.overall_rate !== null
              ? formatPercent(attendance.overall_rate)
              : "—"
          }
          hint={arabicPlural(attendance.by_group.length, { zero: "لا مجموعات", one: "مجموعة واحدة", two: "مجموعتان", few: "مجموعات", many: "مجموعة" })}
          accent={
            attendance.overall_rate === null
              ? "default"
              : attendance.overall_rate >= 80
              ? "success"
              : attendance.overall_rate >= 50
              ? "warning"
              : "danger"
          }
        />
        <MetricCard
          label="محاولات الامتحانات"
          value={formatNumber(exams.total_attempts)}
          hint={`${formatNumber(exams.completed)} مصححة · ${formatNumber(exams.pending_grading)} بانتظار التصحيح · ${formatNumber(exams.in_progress)} قيد التنفيذ`}
          accent="default"
        />
        <MetricCard
          label="بانتظار التصحيح"
          value={formatNumber(exams.pending_grading)}
          hint={exams.pending_grading > 0 ? "تحتاج مراجعة" : "كل شيء نظيف"}
          accent={exams.pending_grading > 0 ? "warning" : "default"}
        />
        <MetricCard
          label="معلمون نشطون"
          value={formatFraction(teachers.active, teachers.total)}
          hint={`${formatNumber(teachers.inactive)} خامل`}
          accent={teachers.inactive > 0 ? "warning" : "success"}
        />
      </div>

      {/* Attendance section */}
      <section className="p-5 card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold font-display text-ink">
            الحضور والغياب
          </h2>
          <span className="text-xs text-ink-400">
            {arabicPlural(attendance.trend.length, { zero: "لا أيام بها جلسات", one: "يوم به جلسات", two: "يومان بهما جلسات", few: "أيام بها جلسات", many: "يومًا به جلسات" })}
          </span>
        </div>

        {attendance.by_group.length === 0 ? (
          <p className="py-8 text-sm text-center text-ink-400">
            لا توجد جلسات مغلقة في هذه الفترة. أغلق جلسة حضور أولًا.
          </p>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Trend chart */}
            <div>
              <p className="mb-2 text-xs text-ink-400">اتجاه الحضور اليومي</p>
              <div dir="ltr" style={{ width: "100%", height: 220 }}>
                <ResponsiveContainer>
                  <LineChart
                    data={attendance.trend}
                    margin={{ top: 5, right: 12, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: "#6B7280" }}
                      tickFormatter={(v: string) => formatDate(v, { day: "numeric", month: "short" })}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#6B7280" }}
                      tickFormatter={(v: number) => formatPercent(v, 0)}
                      width={52}
                      domain={[0, 100]}
                    />
                    <Tooltip
                      contentStyle={{
                        direction: "rtl",
                        fontFamily: "inherit",
                        fontSize: 12,
                        borderRadius: 8,
                      }}
                      labelFormatter={(label: unknown) => formatDate(String(label))}
                      formatter={(value: unknown) => [
                        formatPercent(Number(value ?? 0)),
                        "نسبة الحضور",
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="present_pct"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Group ranking bar chart */}
            <div>
              <p className="mb-2 text-xs text-ink-400">
                نسبة الحضور لكل مجموعة
              </p>
              <div dir="ltr" style={{ width: "100%", height: 220 }}>
                <ResponsiveContainer>
                  <BarChart
                    data={attendance.by_group.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 5, right: 16, left: 8, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => formatPercent(v, 0)} />
                    <YAxis
                      type="category"
                      dataKey="group_name"
                      tick={{ fontSize: 10, fill: "#6B7280" }}
                      tickFormatter={(v: string) => isolateCode(v.length > 14 ? `${v.slice(0, 13)}…` : v)}
                      interval={0}
                      width={104}
                    />
                    <Tooltip
                      contentStyle={{
                        direction: "rtl",
                        fontFamily: "inherit",
                        fontSize: 12,
                        borderRadius: 8,
                      }}
                      formatter={(value: unknown) => [
                        formatPercent(Number(value ?? 0)),
                        "الحضور",
                      ]}
                    />
                    <Bar dataKey="avg_present_pct" radius={[0, 4, 4, 0]}>
                      {attendance.by_group.slice(0, 8).map((e, i) => {
                        const pct = e.avg_present_pct ?? 0;
                        const fill =
                          pct >= 80
                            ? "#10B981"
                            : pct >= 50
                            ? "#F59E0B"
                            : "#EF4444";
                        return <Cell key={i} fill={fill} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Exams section */}
      <section className="p-5 card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold font-display text-ink">
            الامتحانات
          </h2>
          <span className="text-xs text-ink-400">
            متوسط الدرجة:{" "}
            {exams.avg_score_pct !== null ? formatPercent(exams.avg_score_pct) : "—"}
          </span>
        </div>

        {exams.total_attempts === 0 ? (
          <p className="py-8 text-sm text-center text-ink-400">
            لا توجد محاولات في هذه الفترة.
          </p>
        ) : (
          <>
            {/* Status cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="p-3 text-center border rounded-lg border-line">
                <p className="text-[10px] text-ink-400">إجمالي</p>
                <p className="mt-1 text-lg font-bold font-display text-ink">
                  {formatNumber(exams.total_attempts)}
                </p>
              </div>
              <div className="p-3 text-center border rounded-lg border-success/30 bg-success/5">
                <p className="text-[10px] text-ink-400">مصححة ومكتملة</p>
                <p className="mt-1 text-lg font-bold font-display text-success">
                  {formatNumber(exams.completed)}
                </p>
              </div>
              <div className="p-3 text-center border rounded-lg border-accent/30 bg-accent/5">
                <p className="text-[10px] text-ink-400">بانتظار التصحيح</p>
                <p className="mt-1 text-lg font-bold font-display text-accent-dark">
                  {formatNumber(exams.pending_grading)}
                </p>
              </div>
              <div className="p-3 text-center border rounded-lg border-info/30 bg-info/5">
                <p className="text-[10px] text-ink-400">قيد التنفيذ</p>
                <p className="mt-1 text-lg font-bold font-display text-info">
                  {formatNumber(exams.in_progress)}
                </p>
              </div>
            </div>

            {/* Top assessments table */}
            {exams.by_assessment.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs text-ink-400">
                  أكثر الامتحانات استخدامًا
                </p>
                <div className="overflow-x-auto border rounded-lg border-line">
                  <table className="w-full text-sm">
                    <thead className="bg-ink-50 text-start text-ink-700">
                      <tr>
                        <th className="px-3 py-2 font-medium text-start">
                          الامتحان
                        </th>
                        <th className="px-3 py-2 font-medium text-center">
                          محاولات
                        </th>
                        <th className="px-3 py-2 font-medium text-center">
                          مصححة ومكتملة
                        </th>
                        <th className="px-3 py-2 font-medium text-center">
                          نسبة الإكمال
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {exams.by_assessment.map((a) => {
                        const pct =
                          a.attempts > 0
                            ? Math.round((a.completed / a.attempts) * 100)
                            : 0;
                        return (
                          <tr
                            key={a.assessment_id}
                            className="border-b border-line last:border-0"
                          >
                            <td className="px-3 py-2 text-ink">{a.title}</td>
                            <td className="px-3 py-2 text-center text-ink-700">
                              {formatNumber(a.attempts)}
                            </td>
                            <td className="px-3 py-2 text-center text-success">
                              {formatNumber(a.completed)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-ink-100">
                                  <div
                                    className={`h-full rounded-full ${
                                      pct >= 80
                                        ? "bg-success"
                                        : pct >= 50
                                        ? "bg-accent"
                                        : "bg-danger"
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="text-xs tabular-nums text-ink-400">
                                  {formatPercent(pct, 0)}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Teachers section */}
      <section className="p-5 card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold font-display text-ink">
            نشاط المعلمين
          </h2>
          <span className="text-xs text-ink-400">
            {formatNumber(teachers.total)} معلم · {formatNumber(teachers.active)} نشط ·{" "}
            {formatNumber(teachers.inactive)} خامل
          </span>
        </div>

        {teachers.total === 0 ? (
          <p className="py-8 text-sm text-center text-ink-400">
            لا يوجد معلمون في المؤسسة بعد.
          </p>
        ) : (
          <div className="overflow-x-auto border rounded-lg border-line">
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-start text-ink-700">
                <tr>
                  <th className="px-3 py-2 font-medium text-start">المعلم</th>
                  <th className="px-3 py-2 font-medium text-center">امتحانات</th>
                  <th className="px-3 py-2 font-medium text-center">محتوى</th>
                  <th className="px-3 py-2 font-medium text-center">حصص</th>
                  <th className="px-3 py-2 font-medium text-center">
                    بانتظار التصحيح
                  </th>
                  <th className="px-3 py-2 font-medium text-center">النشاط</th>
                </tr>
              </thead>
              <tbody>
                {teachers.by_teacher.map((t) => (
                  <TeacherRow key={t.teacher_id} teacher={t} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ReportsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="جارٍ تحميل التقارير">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="mt-2 h-4 w-64" />
        </div>
        <Skeleton className="h-9 w-56" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card p-5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-3 h-8 w-16" />
            <Skeleton className="mt-2 h-3 w-24" />
          </div>
        ))}
      </div>
      {[0, 1, 2].map((i) => (
        <section key={i} className="card p-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-4 h-52 w-full" />
        </section>
      ))}
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
  accent = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: "default" | "success" | "warning" | "danger";
}) {
  const color = {
    default: "text-ink",
    success: "text-success",
    warning: "text-accent-dark",
    danger: "text-danger",
  }[accent];
  return (
    <div className="p-5 card">
      <p className="text-xs text-ink-400">{label}</p>
      <p className={`mt-2 font-display text-2xl font-bold ${color}`}>{typeof value === "number" ? formatNumber(value) : value}</p>
      {hint && <p className="mt-1 text-xs text-ink-400">{hint}</p>}
    </div>
  );
}

function TeacherRow({ teacher }: { teacher: TeacherActivityRow }) {
  const meta = ACTIVITY_META[teacher.activity];
  return (
    <tr className="border-b border-line last:border-0 hover:bg-ink-50/30">
      <td className="px-3 py-2">
        <p className="font-medium text-ink">{teacher.name}</p>
        <p dir="ltr" className="mt-0.5 text-start text-xs text-ink-400">{teacher.phone || teacher.email || "—"}</p>
      </td>
      <td className="px-3 py-2 text-center text-ink-700">
        {formatNumber(teacher.assessments_created)}
      </td>
      <td className="px-3 py-2 text-center text-ink-700">
        {formatNumber(teacher.content_uploaded)}
      </td>
      <td className="px-3 py-2 text-center text-ink-700">
        {formatNumber(teacher.sessions_taught)}
      </td>
      <td className="px-3 py-2 text-center">
        {teacher.grading_pending > 0 ? (
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent-dark">
            {formatNumber(teacher.grading_pending)}
          </span>
        ) : (
          <span className="text-xs text-ink-300">—</span>
        )}
      </td>
      <td className="px-3 py-2 text-center">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${meta.cls}`}
        >
          <span className={`h-1 w-1 rounded-full ${meta.dot}`} />
          {meta.label}
        </span>
      </td>
    </tr>
  );
}