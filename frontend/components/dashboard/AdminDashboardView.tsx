"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ClipboardCheck, GraduationCap, TrendingUp, Users } from "lucide-react";
import { ErrorState } from "@/components/ui/States";
import {
  getAdminDashboard,
  downloadAttendanceReport,
  downloadPrincipalReport,
  getAdminReports,
  type DashboardRange,
} from "@/lib/api/dashboard";
import { toastError } from "@/lib/utils/toast";
import { useUrlState } from "@/lib/hooks/useUrlState";
import { arabicPlural } from "@/lib/utils/arabicPlural";
import { formatNumber, isolateCode, formatPercent, formatDate } from "@/lib/utils/numbers";
import type { AdminReports } from "@/types";
import { ParentGapsCard } from "./ParentGapsCard";
import { SchoolHealthCard } from "./SchoolHealthCard";
import { AtRiskCard } from "./AtRiskCard";
import { AnomaliesCard } from "./AnomaliesCard";
import { ActivityChart } from "./ActivityChart";
import { DateRangeSelector } from "./DateRangeSelector";
import { MetricCard } from "./MetricCard";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { SetupProgressCard } from "@/components/setup/SetupProgressCard";

const ALLOWED_RANGES: DashboardRange[] = [7, 14, 30, 90];

const ATTEMPT_FORMS = {
  zero: "لا محاولات",
  one: "محاولة",
  two: "محاولتان",
  few: "محاولات",
  many: "محاولة",
};

const DAY_FORMS = {
  zero: "أيام",
  one: "يوم",
  two: "يومان",
  few: "أيام",
  many: "يومًا",
};

function parseRange(raw: string, fallback: DashboardRange = 7): DashboardRange {
  const n = parseInt(raw, 10);
  return (ALLOWED_RANGES as number[]).includes(n) ? (n as DashboardRange) : fallback;
}

export function AdminDashboardView({ name, userId, headerExtras }: { name?: string; userId: string; headerExtras?: ReactNode }) {
  const { branding } = usePlatformBranding();
  const [rangeRaw, setRangeRaw] = useUrlState("range", "7");
  const days = parseRange(rangeRaw, 7);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard", userId, "admin", days],
    queryFn: () => getAdminDashboard(days),
  });

  const reportsQ = useQuery({
    queryKey: ["dashboard", userId, "admin-reports", days],
    queryFn: () => getAdminReports(days),
  });

  if (isLoading) return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="school-hero">
        <h1 className="text-2xl font-bold font-display text-white">{branding.copy_texts.dashboard_greeting}{name ? `، ${name}` : ""}</h1>
        <p className="mt-1 text-sm text-white/85">{branding.copy_texts.dashboard_loading_subtitle}</p>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0,1,2,3].map((i)=>(<div key={i} className="card h-28 animate-pulse border-line-strong bg-ink-100" />))}
      </div>
      <div className="card h-48 animate-pulse border-line-strong bg-ink-100" />
    </div>
  );
  if (isError || !data) return <ErrorState message="تعذّر تحميل اللوحة — قد يكون الخادم يستيقظ. حاول مرة أخرى." onRetry={() => void refetch()} />;

  return (
    <div className="flex flex-col gap-6">
      <div className="school-hero flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            {branding.dashboard_welcome}{name ? `، ${name}` : ""}</h1><p className="mt-1 text-sm text-white/85">{branding.dashboard_subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeSelector
            value={days}
            onChange={(v) => setRangeRaw(String(v))}
          />
          <details className="relative">
            <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg border border-line bg-paper-elevated px-4 py-2 text-sm font-medium text-ink hover:bg-paper-muted">
              تصدير
            </summary>
            <div className="absolute end-0 z-20 mt-1 flex w-56 flex-col rounded-lg border border-line bg-paper-elevated p-1 shadow-lg">
              <button className="rounded px-3 py-2 text-start text-sm hover:bg-paper-muted" onClick={() => downloadPrincipalReport(days).catch((e) => toastError(e, "تعذّر تصدير التقرير"))}>
                تقرير المدير (Excel)
              </button>
              <button className="rounded px-3 py-2 text-start text-sm hover:bg-paper-muted" onClick={() => downloadPrincipalReport(days, "pdf").catch((e) => toastError(e, "تعذّر تصدير التقرير"))}>
                تقرير المدير (PDF)
              </button>
              <button className="rounded px-3 py-2 text-start text-sm hover:bg-paper-muted" onClick={() => downloadAttendanceReport(days).catch((e) => toastError(e, "تعذّر تصدير الحضور"))}>
                تقرير الحضور (Excel)
              </button>
            </div>
          </details>
          <ButtonLink href="/assessments/new">+ امتحان جديد</ButtonLink>
          <ButtonLink href="/enrollments" variant="secondary">+ تسجيل طالب</ButtonLink>
        </div>
      </div>

      {headerExtras}
      <SetupProgressCard />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard label="إجمالي الطلاب" value={data.metrics.total_students} icon={Users} accent="violet" />
        <MetricCard label="إجمالي المعلمين" value={data.metrics.total_teachers} icon={GraduationCap} accent="success" />
        <MetricCard
          label="امتحانات نشطة"
          value={data.metrics.active_assessments}
          accent="blue" icon={ClipboardCheck}
        />
        <MetricCard
          label="متوسط الأداء"
          value={
            data.metrics.avg_percentage !== null
              ? `${formatPercent(data.metrics.avg_percentage)}`
              : "—"
          }
          hint={`${arabicPlural(data.metrics.attempts_in_range, ATTEMPT_FORMS)} في آخر ${arabicPlural(days, DAY_FORMS)}`}
          accent="warning" icon={TrendingUp} spark={data.chart.map(x=>x.avg_percentage ?? 0)}
        />
      </div>

      {reportsQ.data && <AdminAttentionPanel report={reportsQ.data} title={branding.copy_texts.dashboard_admin_attention_title} />}

      <SchoolHealthCard days={days} />

      <AtRiskCard />
      <AnomaliesCard />

      <ParentGapsCard />

      <ActivityChart data={data.chart} />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 font-display text-base font-bold text-ink">
            {branding.copy_texts.dashboard_admin_recent_exams_title}
          </h2>
          {data.recent_assessments.length === 0 ? (
            <p className="text-sm text-ink-400">لم يُنشأ أي امتحان بعد.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.recent_assessments.map((a) => (
                <li key={a.id} className="flex items-center justify-between py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {a.title}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-400">
                      {formatNumber(a.attempts_count)} محاولة ·{" "}
                      {a.avg_percentage !== null
                        ? `${formatPercent(a.avg_percentage)}`
                        : "بدون تصحيح"}
                    </p>
                  </div>
                  <ButtonLink href={`/assessments/${a.id}/results`} variant="ghost" className="text-xs">
                      النتائج
                    </ButtonLink>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <h2 className="mb-3 font-display text-base font-bold text-ink">
            {branding.copy_texts.dashboard_admin_recent_students_title}
          </h2>
          {data.recent_students.length === 0 ? (
            <p className="text-sm text-ink-400">لا توجد تسجيلات بعد.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.recent_students.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {s.name}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-400">{isolateCode(s.group_name)}</p>
                  </div>
                  <span className="text-xs text-ink-400">
                    {formatDate(s.enrolled_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function AdminAttentionPanel({ report, title }: { report: AdminReports; title: string }) {
  const lowAttendanceGroups = report.attendance.by_group
    .filter(
      (group) =>
        group.total_records >= 3 &&
        group.avg_present_pct !== null &&
        group.avg_present_pct < 75
    )
    .sort((a, b) => (a.avg_present_pct ?? 0) - (b.avg_present_pct ?? 0))
  const visibleLowAttendanceGroups = lowAttendanceGroups.slice(0, 3);

  return (
    <section className="p-5 card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold font-display text-ink">
            {title}
          </h2>
          <p className="mt-1 text-xs text-ink-400">
            ملخص واضح للفترة المحددة — مبني على الحصص المغلقة والامتحانات.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mt-4 sm:grid-cols-3">
        <InsightStat
          label="نسبة الحضور"
          value={
            report.attendance.overall_rate !== null
              ? `${formatPercent(report.attendance.overall_rate)}`
              : "—"
          }
          tone={
            report.attendance.overall_rate !== null &&
            report.attendance.overall_rate < 75
              ? "warning"
              : "default"
          }
        />
        <InsightStat
          label="محاولات تنتظر التصحيح"
          value={report.exams.pending_grading}
          tone={report.exams.pending_grading > 0 ? "warning" : "success"}
          href="/assessments"
        />
        <InsightStat
          label="مجموعات منخفضة الحضور"
          value={lowAttendanceGroups.length}
          tone={lowAttendanceGroups.length > 0 ? "warning" : "success"}
        />
      </div>

      {lowAttendanceGroups.length > 0 ? (
        <ul className="mt-4 divide-y divide-line">
          {visibleLowAttendanceGroups.map((group) => (
            <li key={group.group_id}>
              <Link
                href={`/attendance?group=${group.group_id}`}
                className="flex items-center justify-between gap-3 py-3 hover:text-accent-dark"
              >
                <span className="truncate text-sm font-medium text-ink">
                  {isolateCode(group.group_name)}
                </span>
                <span className="shrink-0 text-xs font-semibold text-danger">
                  {formatPercent(group.avg_present_pct)} حضور · {formatNumber(group.total_sessions)} حصة
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-lg bg-success/5 px-3 py-3 text-sm text-ink-700">
          لا توجد مجموعات منخفضة الحضور في هذه الفترة.
        </p>
      )}
    </section>
  );
}

function InsightStat({
  label,
  value,
  tone,
  href,
}: {
  label: string;
  value: number | string;
  tone: "default" | "warning" | "success";
  href?: string;
}) {
  const style = {
    default: "bg-ink-50/60 text-ink",
    warning: "bg-accent/5 text-accent-dark",
    success: "bg-success/5 text-success",
  }[tone];

  const content = (
    <>
      <p className="text-xl font-bold font-display">{value}</p>
      <p className="mt-1 text-[11px] leading-4">{label}</p>
    </>
  );

  return href ? (
    <Link href={href} className={`rounded-lg px-3 py-3 transition-opacity hover:opacity-80 ${style}`}>
      {content}
    </Link>
  ) : (
    <div className={`rounded-lg px-3 py-3 ${style}`}>{content}</div>
  );
}
