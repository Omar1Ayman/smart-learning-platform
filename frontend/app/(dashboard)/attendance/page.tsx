"use client";
import { isolateCode, formatPercent, formatNumber, formatDate, formatTime } from "@/lib/utils/numbers";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { QuickStartSessionModal } from "@/components/attendance/QuickStartSessionModal";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { PageShell } from "@/components/ui/PageShell";
import {
  SESSION_STATUS_LABEL,
  SESSION_STATUS_STYLE,
  listAttendanceSessions,
} from "@/lib/api/attendance";
import { listGroups } from "@/lib/api/groups";
import { useAuthStore } from "@/lib/auth/store";
import { useCanWriteContent } from "@/lib/auth/useCanWrite";
import { attendanceRate } from "@/lib/utils/attendanceRate";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { useUrlState } from "@/lib/hooks/useUrlState";
import type { AttendanceSessionStatus } from "@/types";

const PAGE_SIZE = 20;

type StatusTab = "ALL" | AttendanceSessionStatus;
const TABS: Array<{ key: StatusTab; label: string }> = [
  { key: "ALL", label: "الكل" },
  { key: "SCHEDULED", label: "مجدولة" },
  { key: "OPEN", label: "مفتوحة" },
  { key: "CLOSED", label: "مغلقة" },
  { key: "CANCELLED", label: "ملغاة" },
];

function localDateKey(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** "اليوم / أمس / غدًا / ١٢ ديسمبر" — never a bare ISO date. */
function dateLabel(date: string): string {
  const today = localDateKey();
  const y = new Date(); y.setDate(y.getDate() - 1);
  const t = new Date(); t.setDate(t.getDate() + 1);
  if (date === today) return "اليوم";
  if (date === localDateKey(y)) return "أمس";
  if (date === localDateKey(t)) return "غدًا";
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : formatDate(parsed, { weekday: "long", day: "numeric", month: "long" });
}
const isStaleOpen = (date: string, status: string) =>
  status === "OPEN" && date < localDateKey();

export default function AttendancePage() {
  const { branding } = usePlatformBranding();
  const role = useAuthStore((s) => s.user?.role);
  // Teachers create sessions for their own groups too — useCanWrite()
  // is OWNER/ADMIN-only and left teachers with an empty state and no action.
  const canWrite = useCanWriteContent();
  const isStaff = role === "OWNER" || role === "ADMIN" || role === "TEACHER";
  const [quickStartOpen, setQuickStartOpen] = useState(false);

  const [page, setPage] = useUrlState("p", "1");
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const [statusTab, setStatusTab] = useUrlState("status", "ALL");
  const [groupFilter, setGroupFilter] = useUrlState("group", "");

  const apiStatus: AttendanceSessionStatus | undefined =
    statusTab === "SCHEDULED" ||
    statusTab === "OPEN" ||
    statusTab === "CLOSED" ||
    statusTab === "CANCELLED"
      ? statusTab
      : undefined;

  const { data: groups } = useQuery({
    queryKey: ["groups"],
    queryFn: () => listGroups({ page_size: 200 }),
    enabled: isStaff,
  });

  const q = useQuery({
    queryKey: ["attendance-sessions", pageNum, statusTab, groupFilter],
    queryFn: () =>
      listAttendanceSessions({
        page: pageNum,
        page_size: PAGE_SIZE,
        status: apiStatus,
        group: groupFilter || undefined,
        ordering: "-date",
      }),
    enabled: isStaff,
  });

  if (!isStaff) {
    return (
      <PageShell
        title={branding.copy_texts.attendance_title}
        isError
        errorMessage="هذا القسم متاح فقط لفريق العمل (مالك/مسؤول/معلم)."
        isEmpty={false}
        isLoading={false}
      >
        {null}
      </PageShell>
    );
  }

  const items = q.data?.results ?? [];
  const total = q.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasActiveFilter = statusTab !== "ALL" || groupFilter !== "";

  return (
    <>
      <PageShell
        title={branding.copy_texts.attendance_title}
        description={
          total > 0 ? `${formatNumber(total)} جلسة · ${branding.copy_texts.attendance_subtitle}` : branding.copy_texts.attendance_subtitle
        }
        isLoading={q.isLoading}
        isError={q.isError}
        errorMessage="تعذّر تحميل الجلسات."
        onRetry={() => q.refetch()}
        isEmpty={items.length === 0}
        emptyIcon="📋"
        emptyTitle="لا توجد جلسات بعد"
        emptyDescription={
          role === "TEACHER"
            ? "لم تبدأ أي حصة بعد. اضغط «بدء حصة الآن» واختر إحدى مجموعاتك لتسجيل حضور طلابها فورًا، أو أنشئ جلسة مجدولة."
            : "ابدأ بإنشاء جلسة جديدة لتسجيل الحضور: «بدء حصة الآن» لفتح جلسة فورية لمجموعة، أو «جلسة مجدولة» لموعد لاحق."
        }
        emptyAction={
          canWrite && (
            <Button
              onClick={() => setQuickStartOpen(true)}
            >
              بدء حصة الآن
            </Button>
          )
        }
        actions={
          canWrite ? (
            <>
              <ButtonLink href="/attendance/scanner-setup" variant="ghost" className="text-xs">
                  اختبار الماسح
                </ButtonLink>
              <Button
                onClick={() => setQuickStartOpen(true)}
              >
                بدء حصة الآن
              </Button>
              <ButtonLink href="/attendance/new" variant="secondary">+ جلسة مجدولة</ButtonLink>
            </>
          ) : undefined
        }
        pagination={{
          page: pageNum,
          totalPages,
          totalItems: total,
          pageSize: PAGE_SIZE,
          onPageChange: (p) => setPage(String(p)),
          isLoading: q.isFetching,
        }}
      >
        {/* Tabs */}
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible" role="tablist" aria-label="تصفية بحالة الجلسة">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                setStatusTab(t.key);
                setPage("1");
              }}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                statusTab === t.key
                  ? "bg-ink text-white dark:bg-accent dark:text-[#111827]"
                  : "bg-ink-50 text-ink-700 hover:bg-ink-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={groupFilter}
            onChange={(e) => {
              setGroupFilter(e.target.value);
              setPage("1");
            }}
            className="w-full min-w-0 flex-1 rounded-lg sm:max-w-[220px] border border-line bg-paper-elevated px-3 py-2 text-sm text-ink outline-none focus:border-ink"
          >
            <option value="">كل المجموعات</option>
            {(groups?.results ?? []).map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          {hasActiveFilter && (
            <button
              onClick={() => {
                setStatusTab("ALL");
                setGroupFilter("");
                setPage("1");
              }}
              className="text-xs text-ink-400 hover:text-ink"
            >
              مسح الكل
            </button>
          )}
        </div>

        {items.some((s) => isStaleOpen(s.date, s.status)) && (
          <div className="rounded-xl border border-accent/40 bg-accent/10 p-3 text-sm text-ink-700" role="alert">
            توجد جلسة مفتوحة من يوم سابق في هذه الصفحة — افتحها لإغلاقها أو مراجعة حضورها قبل بدء جلسة جديدة لنفس المجموعة.
          </div>
        )}

        {/* Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((s) => {
            const attendancePct = Math.round(
              attendanceRate({
                present: s.present_count,
                late: s.late_count,
                total: s.total_students,
              }) ?? 0
            );

            return (
              <Link
                key={s.id}
                href={`/attendance/${s.id}`}
                className="card flex flex-col gap-3 p-4 transition-shadow hover:shadow-card-hover"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {isolateCode(s.group_name)}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-400">
                      {dateLabel(s.date)} · {formatTime(s.start_time)} - {formatTime(s.end_time)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${SESSION_STATUS_STYLE[s.status]}`}
                  >
                    {SESSION_STATUS_LABEL[s.status]}
                  </span>
                </div>

                {s.status === "OPEN" &&
                  (isStaleOpen(s.date, s.status) ? (
                    <div className="rounded-lg bg-accent/10 p-2 text-xs font-medium text-accent-dark">
                      ما زالت مفتوحة من {dateLabel(s.date)} — أغلقها أو راجعها
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg bg-success/5 p-2 text-xs text-success">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
                      الحضور مفتوح الآن
                    </div>
                  ))}
                {s.status === "SCHEDULED" && (
                  <div className="rounded-lg bg-ink-50 p-2 text-xs text-ink-600">
                    مجدولة {dateLabel(s.date)} — لم تُفتح بعد
                  </div>
                )}

                {s.status === "CLOSED" && (
                  <>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-success/10 px-2 py-0.5 text-success">
                        حاضر: {formatNumber(s.present_count)}
                      </span>
                      <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent-dark">
                        متأخر: {formatNumber(s.late_count)}
                      </span>
                      <span className="rounded-full bg-danger/10 px-2 py-0.5 text-danger">
                        غائب: {formatNumber(s.absent_count)}
                      </span>
                    </div>
                    {s.total_students > 0 && (
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[10px] text-ink-400">
                          <span>نسبة الحضور</span>
                          <span>{formatPercent(attendancePct)}</span>
                        </div>
                        <div className="h-1 overflow-hidden rounded-full bg-ink-100">
                          <div
                            className={`h-full rounded-full transition-all ${
                              attendancePct >= 80
                                ? "bg-success"
                                : attendancePct >= 50
                                ? "bg-accent"
                                : "bg-danger"
                            }`}
                            style={{ width: `${attendancePct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </Link>
            );
          })}
        </div>
      </PageShell>

      <QuickStartSessionModal
        open={quickStartOpen}
        onClose={() => setQuickStartOpen(false)}
      />
    </>
  );
}