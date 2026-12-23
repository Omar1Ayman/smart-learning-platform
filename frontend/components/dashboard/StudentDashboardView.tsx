"use client";

import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ErrorState } from "@/components/ui/States";
import { startAssessment } from "@/lib/api/assessments";
import {
  getStudentDashboard,
  type DashboardRange,
} from "@/lib/api/dashboard";
import { useUrlState } from "@/lib/hooks/useUrlState";
import { AlarmClock, Bell, PlayCircle, RotateCcw } from "lucide-react";
import { toastError } from "@/lib/utils/toast";
import { arabicPlural } from "@/lib/utils/arabicPlural";
import { formatFraction, formatNumber, formatPercent, isolateCode, formatDate, formatDateTime, formatTime } from "@/lib/utils/numbers";
import { attendanceRate, formatAttendanceRate } from "@/lib/utils/attendanceRate";
import type { UpcomingAssessment } from "@/types";
import { ActivityChart } from "./ActivityChart";
import { DateRangeSelector } from "./DateRangeSelector";
import { MetricCard } from "./MetricCard";
import { WeakAreasCard } from "./WeakAreasCard";

const ALLOWED_RANGES: DashboardRange[] = [7, 14, 30, 90];

function parseRange(raw: string, fallback: DashboardRange = 30): DashboardRange {
  const n = parseInt(raw, 10);
  return (ALLOWED_RANGES as number[]).includes(n) ? (n as DashboardRange) : fallback;
}

// ---------------------------------------------------------------------------
// Priority resolution
// ---------------------------------------------------------------------------

type PriorityKind = "resume" | "open" | "soon";

interface Priority {
  kind: PriorityKind;
  exam: UpcomingAssessment;
}

/**
 * Picks the highest-urgency upcoming exam from the list.
 *
 * Order of preference:
 *   1. has_in_progress_attempt — the student is mid-exam. Highest priority;
 *      forgetting it wastes their timer.
 *   2. window.state === "OPEN" — an exam is open right now. Second highest;
 *      the student might be running out of time to enter.
 *   3. window.state === "NOT_YET" — scheduled ahead. Shown with countdown.
 *
 * If none match, returns null and the dashboard renders without a hero.
 */
function attemptsUsed(a: UpcomingAssessment): number {
  return a.attempts_used ?? a.my_attempts_used ?? 0;
}

function isExhausted(a: UpcomingAssessment): boolean {
  return (
    !a.has_in_progress_attempt &&
    a.max_attempts > 0 &&
    attemptsUsed(a) >= a.max_attempts
  );
}

function pickPriority(upcoming: UpcomingAssessment[]): Priority | null {
  // Same availability logic as the assessments list: an exam whose
  // attempts are used up is never "start now", and a submitted attempt
  // is never "resume" — has_in_progress_attempt is only true for a
  // genuinely IN_PROGRESS attempt.
  const inProgress = upcoming.find((a) => a.has_in_progress_attempt);
  if (inProgress) return { kind: "resume", exam: inProgress };

  const openNow = upcoming.find(
    (a) => a.window?.state === "OPEN" && !isExhausted(a)
  );
  if (openNow) return { kind: "open", exam: openNow };

  const soon = [...upcoming]
    .filter(
      (a) => a.window?.state === "NOT_YET" && a.starts_at && !isExhausted(a)
    )
    .sort(
      (a, b) =>
        new Date(a.starts_at!).getTime() - new Date(b.starts_at!).getTime()
    )[0];
  if (soon) return { kind: "soon", exam: soon };

  return null;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

export function StudentDashboardView({ name, userId, headerExtras }: { name?: string; userId: string; headerExtras?: ReactNode }) {
  const { branding } = usePlatformBranding();
  const [rangeRaw, setRangeRaw] = useUrlState("range", "30");
  const days = parseRange(rangeRaw, 30);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard", userId, "student", days],
    queryFn: () => getStudentDashboard(days),
    // F-20: refresh every 60s so "opens in 30 seconds" becomes "open now"
    // without the student having to manually reload the page.
    refetchInterval: 60_000,
  });

  const priority = useMemo(
    () => (data ? pickPriority(data.upcoming) : null),
    [data]
  );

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

  const remaining = priority
    ? data.upcoming.filter((a) => a.id !== priority.exam.id)
    : data.upcoming;
  const studentAttendanceRate = attendanceRate({
    present: data.attendance.present,
    late: data.attendance.late,
    total: data.attendance.total_sessions,
    percentage: data.attendance.attendance_pct,
  });
  const needsAttendanceFollowUp =
    data.attendance.total_sessions >= 3 &&
    studentAttendanceRate !== null &&
    studentAttendanceRate < 75;
  const lowestRecentResult = data.recent_results
    .filter((result) => result.status === "GRADED" && result.percentage < 60)
    .sort((a, b) => a.percentage - b.percentage)[0];

  return (
    <div className="flex flex-col gap-6">
      {/* Greeting */}
      <div className="school-hero flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold font-display text-white">
            {branding.copy_texts.dashboard_greeting}{name ? `، ${name}` : ""}
          </h1>
          <p className="mt-1 text-sm text-white/75">
            {branding.copy_texts.dashboard_student_subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.unread_notifications_count > 0 && (
            <Link
              href="/notifications"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/60 bg-white px-3 py-1.5 text-xs font-bold text-ink shadow-sm transition-colors hover:bg-white/90"
            >
              <Bell size={14} aria-hidden="true" />
              <span>{arabicPlural(data.unread_notifications_count, { zero: "لا إشعارات جديدة", one: "إشعار جديد", two: "إشعاران جديدان", few: "إشعارات جديدة", many: "إشعارًا جديدًا" })}</span>
            </Link>
          )}
          <div className="flex flex-col items-end gap-1">
            <span className="text-[11px] font-semibold text-white/80">نطاق المحاولات والنتائج</span>
            <DateRangeSelector value={days} onChange={(v) => setRangeRaw(String(v))} />
          </div>
        </div>
      </div>

      {headerExtras}

      {/* Priority hero — only when there's a top-urgency exam */}
      {priority && <PriorityHeroCard priority={priority} />}

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard label="امتحانات قادمة" value={data.metrics.upcoming_assessments} />
        <MetricCard
          label={`محاولاتي خلال ${formatNumber(days)} يومًا`}
          value={data.metrics.total_attempts}
        />
        <MetricCard
          label="متوسط درجاتي"
          value={
            data.metrics.avg_percentage !== null
              ? formatPercent(data.metrics.avg_percentage)
              : "—"
          }
          accent="success"
          hint={`للمحاولات خلال آخر ${formatNumber(days)} يومًا`}
        />
        <MetricCard
          label="نسبة النجاح"
          value={data.metrics.pass_rate !== null ? formatPercent(data.metrics.pass_rate) : "—"}
          accent="warning"
          hint={`للمحاولات خلال آخر ${formatNumber(days)} يومًا`}
        />
      </div>

      {/* Personal attendance only; the API excludes other students' data. */}
      <section id="student-attendance" className="p-5 card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold font-display text-ink">
              {branding.copy_texts.dashboard_student_attendance_title}
            </h2>
            <p className="mt-1 text-xs text-ink-400">
              يشمل الحصص التي أُغلقت فقط حتى لا تُحسب الحصة أثناء تسجيل الحضور.
            </p>
          </div>
          <div className="text-left">
            <p className="text-[10px] text-ink-400">نسبة الحضور</p>
            <p className="text-xl font-bold font-display text-ink">
              {formatAttendanceRate({
                present: data.attendance.present,
                late: data.attendance.late,
                total: data.attendance.total_sessions,
                percentage: data.attendance.attendance_pct,
              })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-4 sm:grid-cols-4">
          <AttendanceCount label="حاضر" value={data.attendance.present} tone="success" />
          <AttendanceCount label="متأخر" value={data.attendance.late} tone="warning" />
          <AttendanceCount label="غائب" value={data.attendance.absent} tone="danger" />
          <AttendanceCount label="بعذر" value={data.attendance.excused} tone="info" />
        </div>

        {data.attendance.recent.length > 0 ? (
          <ul className="mt-4 divide-y divide-line">
            {data.attendance.recent.map((row, index) => (
              <li
                key={`${row.date}-${row.start_time}-${index}`}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {isolateCode(row.group_name)}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-400">
                    {formatDate(row.date)} · {formatTime(row.start_time)}
                  </p>
                </div>
                <AttendanceStatus status={row.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-lg bg-ink-50/50 px-3 py-4 text-center text-sm text-ink-400">
            لا توجد سجلات حضور مكتملة حتى الآن.
          </p>
        )}
      </section>

      {(needsAttendanceFollowUp || lowestRecentResult) && (
        <section aria-labelledby="student-follow-up-title" className="flex flex-col gap-3">
          <div>
            <h2 id="student-follow-up-title" className="text-base font-bold text-ink">
              {branding.copy_texts.dashboard_student_followup_title}
            </h2>
            <p className="mt-1 text-xs text-ink-400">
              مبنية على الحضور والنتائج المسجلة، ويمكن أن يظهر أكثر من اقتراح.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {needsAttendanceFollowUp && (
              <article className="flex flex-col items-start justify-between gap-3 rounded-xl border border-accent/30 bg-accent/5 p-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-sm font-bold text-ink">تابع نسبة حضورك</h3>
                  <p className="mt-1 text-sm text-ink-700">
                    حضورك {studentAttendanceRate !== null ? formatPercent(studentAttendanceRate) : "—"} من الحصص المكتملة. راجع السجل إذا كنت تتوقع تصحيح غياب.
                  </p>
                </div>
                <Link
                  href="#student-attendance"
                  className="inline-flex shrink-0 items-center rounded-lg border border-line bg-paper-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-paper-muted"
                >
                  عرض سجل الحضور
                </Link>
              </article>
            )}
            {lowestRecentResult && (
              <article className="flex flex-col items-start justify-between gap-3 rounded-xl border border-info/30 bg-info/5 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-ink">راجع نتيجة تحتاج إلى اهتمام</h3>
                  <p className="mt-1 truncate text-sm text-ink-700">
                    {lowestRecentResult.assessment_title} · {formatPercent(lowestRecentResult.percentage)}
                  </p>
                </div>
                <Link
                  href={`/results/${lowestRecentResult.attempt_id}`}
                  className="inline-flex shrink-0 items-center rounded-lg border border-line bg-paper-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-paper-muted"
                >
                  مراجعة النتيجة
                </Link>
              </article>
            )}
          </div>
        </section>
      )}

      {/* Remaining upcoming */}
      {remaining.length > 0 && (
        <div className="p-5 card">
          <h2 className="mb-3 text-base font-bold font-display text-ink">
            {branding.copy_texts.dashboard_student_upcoming_title} ({formatNumber(remaining.length)})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {remaining.map((a) => (
              <UpcomingCard key={a.id} exam={a} />
            ))}
          </div>
        </div>
      )}

      {/* Recent results */}
      <div className="p-5 card">
        <h2 className="mb-3 text-base font-bold font-display text-ink">
          {branding.copy_texts.dashboard_student_results_title}
        </h2>
        {data.recent_results.length === 0 ? (
          <p className="text-sm text-ink-400">لم تُكمل أي امتحان بعد.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.recent_results.map((r) => (
              <li
                key={r.attempt_id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate text-ink">
                    {r.assessment_title}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-400">
                    {formatFraction(r.score ?? "—", r.max_score)} · {formatPercent(r.percentage)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {r.is_passed === true && (
                    <span className="text-xs text-success">✓ ناجح</span>
                  )}
                  {r.is_passed === false && (
                    <span className="text-xs text-danger">✗ راسب</span>
                  )}
                  <ButtonLink
                    href={`/results/${r.attempt_id}`}
                    variant="ghost"
                    size="sm"
                  >
                    تفاصيل
                  </ButtonLink>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <WeakAreasCard />

      <ActivityChart data={data.chart} />
    </div>
  );
}

function AttendanceCount({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "warning" | "danger" | "info";
}) {
  const toneClass = {
    success: "text-success bg-success/5",
    warning: "text-accent-dark bg-accent/5",
    danger: "text-danger bg-danger/5",
    info: "text-info bg-info/5",
  }[tone];

  return (
    <div className={`rounded-lg px-3 py-2 text-center ${toneClass}`}>
      <p className="text-lg font-bold font-display">{formatNumber(value)}</p>
      <p className="text-[10px]">{label}</p>
    </div>
  );
}

function AttendanceStatus({
  status,
}: {
  status: "PRESENT" | "LATE" | "ABSENT" | "EXCUSED";
}) {
  const label = {
    PRESENT: "حاضر",
    LATE: "متأخر",
    ABSENT: "غائب",
    EXCUSED: "بعذر",
  }[status];
  const style = {
    PRESENT: "bg-success/10 text-success",
    LATE: "bg-accent/10 text-accent-dark",
    ABSENT: "bg-danger/10 text-danger",
    EXCUSED: "bg-info/10 text-info",
  }[status];

  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>
      {label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Priority hero — the big card at the top
// ---------------------------------------------------------------------------

function PriorityHeroCard({ priority }: { priority: Priority }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { exam } = priority;

  const startMutation = useMutation({
    mutationFn: () => startAssessment(exam.id),
    onSuccess: (attempt) => {
      queryClient.invalidateQueries({ queryKey: ["assessments"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push(`/exam/${attempt.id}`);
    },
    onError: (err) => toastError(err, "تعذّر بدء الامتحان."),
  });

  function handleResume() {
    if (priority.kind !== "resume" || !exam.in_progress_attempt_id) return;
    router.push(`/exam/${exam.in_progress_attempt_id}`);
  }

  // --- Visual + copy per state ---
  const { borderClass, bgClass, icon, headline, subtext, buttonLabel, buttonAction } =
    (() => {
      switch (priority.kind) {
        case "resume":
          return {
            borderClass: "border-info/40 ring-2 ring-info/20",
            bgClass: "bg-info/5",
            icon: RotateCcw,
            headline: "لديك محاولة قيد التنفيذ",
            subtext: "استأنف من حيث توقفت؛ مؤقّت المحاولة ما زال يعمل.",
            buttonLabel: "استئناف الآن",
            buttonAction: handleResume,
          };
        case "open":
          return {
            borderClass: "border-success/40 ring-2 ring-success/20",
            bgClass: "bg-success/5",
            icon: PlayCircle,
            headline: "امتحان مفتوح الآن",
            subtext: `يمكنك البدء الآن${exam.duration_minutes ? `، ومدة الامتحان ${formatNumber(exam.duration_minutes)} دقيقة` : ""}.`,
            buttonLabel: startMutation.isPending ? "جارٍ البدء..." : "ابدأ الآن",
            buttonAction: () => startMutation.mutate(),
          };
        case "soon":
          return {
            borderClass: "border-accent/40",
            bgClass: "bg-accent/5",
            icon: AlarmClock,
            headline: `يفتح ${exam.starts_at ? formatDateTime(exam.starts_at, { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "قريبًا"}`,
            subtext: "استعد قبل موعد الفتح.",
            buttonLabel: "لم يفتح بعد",
            buttonAction: () => {},
          };
      }
    })();

  return (
    <div
      className={`card overflow-hidden border-2 p-6 ${borderClass} ${bgClass}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1 min-w-0">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper-elevated px-3 py-1.5 text-xs font-bold text-ink-700">
            {(() => { const Icon = icon; return <Icon size={16} aria-hidden="true" />; })()}
            {headline}
          </span>
          <h2 className="mt-2 text-xl font-bold font-display text-ink">
            {exam.title}
          </h2>
          <p className="mt-1 text-sm text-ink-700">{subtext}</p>
        </div>
        <div className="shrink-0">
          <Button
            onClick={buttonAction}
            disabled={
              (priority.kind === "soon") ||
              (priority.kind === "open" && startMutation.isPending)
            }
            variant={priority.kind === "open" ? "primary" : "secondary"}
            className="w-full sm:w-auto sm:min-w-[160px]"
          >
            {buttonLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Compact upcoming card (used for "remaining" exams)
// ---------------------------------------------------------------------------

function UpcomingCard({ exam }: { exam: UpcomingAssessment }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [countdown, setCountdown] = useState<string>("");

  const isOpen = exam.window?.state === "OPEN";
  const isResume = exam.has_in_progress_attempt;
  const exhausted = isExhausted(exam);

  // Live countdown for NOT_YET exams.
  useEffect(() => {
    if (exam.window?.state !== "NOT_YET" || !exam.starts_at) return;
    function update() {
      const diff = new Date(exam.starts_at!).getTime() - Date.now();
      if (diff <= 0) {
        setCountdown("يُفتح الآن — أعد التحميل");
        return;
      }
      const totalMinutes = Math.floor(diff / 60_000);
      const hours = Math.floor(totalMinutes / 60);
      const days = Math.floor(hours / 24);
      if (days >= 1) setCountdown(`باقي ${formatNumber(days)} ${days === 1 ? "يوم" : "أيام"}`);
      else if (hours >= 1) setCountdown(`باقي ${formatNumber(hours)} ${hours === 1 ? "ساعة" : "ساعات"}`);
      else setCountdown(`باقي ${formatNumber(totalMinutes)} دقيقة`);
    }
    update();
    const id = setInterval(update, 30_000);
    return () => clearInterval(id);
  }, [exam.window?.state, exam.starts_at]);

  const startMutation = useMutation({
    mutationFn: () => startAssessment(exam.id),
    onSuccess: (attempt) => {
      queryClient.invalidateQueries({ queryKey: ["assessments"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push(`/exam/${attempt.id}`);
    },
    onError: (err) => toastError(err, "تعذّر بدء الامتحان."),
  });

  function handleResume() {
    if (!exam.in_progress_attempt_id) return;
    router.push(`/exam/${exam.in_progress_attempt_id}`);
  }

  return (
    <div className="p-3 border rounded-lg border-line bg-paper-muted/20">
      <p className="text-sm font-medium text-ink">{exam.title}</p>
      <p className="mt-1 text-xs text-ink-400">
        محاولات: {formatFraction(exam.attempts_used ?? exam.my_attempts_used ?? 0, exam.max_attempts)}
        {exam.duration_minutes && ` · ${formatNumber(exam.duration_minutes)} دقيقة`}
      </p>
      {countdown && (
        <p className="mt-1 text-xs font-medium text-accent-dark">{countdown}</p>
      )}
      <div className="mt-2">
        {isResume ? (
          <Button variant="secondary" className="text-xs" onClick={handleResume}>
            استئناف
          </Button>
        ) : exhausted ? (
          exam.latest_attempt ? (
            <ButtonLink
              href={`/results/${exam.latest_attempt.id}`}
              variant="secondary"
              className="text-xs"
            >
              اطّلع على النتيجة
              {exam.latest_attempt.percentage !== null &&
                ` (${formatPercent(exam.latest_attempt.percentage)})`}
            </ButtonLink>
          ) : (
            <Button variant="ghost" className="text-xs" disabled>
              استخدمت كل محاولاتك
            </Button>
          )
        ) : isOpen ? (
          <Button
            variant="secondary"
            className="text-xs"
            onClick={() => startMutation.mutate()}
            disabled={startMutation.isPending}
          >
            {startMutation.isPending ? "..." : "ابدأ"}
          </Button>
        ) : (
          <Button variant="ghost" className="text-xs" disabled>
            لم يفتح بعد
          </Button>
        )}
      </div>
    </div>
  );
}
