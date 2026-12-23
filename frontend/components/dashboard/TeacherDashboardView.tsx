"use client";
import type { ReactNode } from "react";
import { statusLabelAr } from "@/lib/utils/enumLabels";
import { usePlatformBranding } from "@/lib/api/platformBranding";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ErrorState } from "@/components/ui/States";
import { getTeacherDashboard, type DashboardRange } from "@/lib/api/dashboard";
import { useUrlState } from "@/lib/hooks/useUrlState";
import { arabicPlural } from "@/lib/utils/arabicPlural";
import { formatNumber, isolateCode, formatPercent } from "@/lib/utils/numbers";
import type { PendingGradingItem } from "@/types";
import { ClassPulseCard } from "./ClassPulseCard";
import { AtRiskCard } from "./AtRiskCard";
import { AnomaliesCard } from "./AnomaliesCard";
import { ActivityChart } from "./ActivityChart";
import { DateRangeSelector } from "./DateRangeSelector";
import { MetricCard } from "./MetricCard";
import { BookOpen, ClipboardList, PenLine, Plus } from "lucide-react";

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

function parseRange(raw: string, fallback: DashboardRange = 30): DashboardRange {
  const n = parseInt(raw, 10);
  return (ALLOWED_RANGES as number[]).includes(n) ? (n as DashboardRange) : fallback;
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diffMs / 60_000);
  if (m < 1) return "الآن";
  if (m < 60) return `منذ ${formatNumber(m)} دقيقة`;
  const h = Math.floor(m / 60);
  if (h < 24) return `منذ ${formatNumber(h)} ساعة`;
  const d = Math.floor(h / 24);
  return `منذ ${formatNumber(d)} يوم`;
}

export function TeacherDashboardView({ name, userId, headerExtras }: { name?: string; userId: string; headerExtras?: ReactNode }) {
  const { branding } = usePlatformBranding();
  const [rangeRaw, setRangeRaw] = useUrlState("range", "30");
  const days = parseRange(rangeRaw, 30);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard", userId, "teacher", days],
    queryFn: () => getTeacherDashboard(days),
    // Refresh every 30s so pending grading updates as students submit.
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  if (isLoading) return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="school-hero">
        <h1 className="text-2xl font-bold font-display text-white">{branding.copy_texts.dashboard_greeting}{name ? `، ${name}` : ""}</h1>
        <p className="mt-1 text-sm text-white/75">{branding.copy_texts.dashboard_teacher_subtitle} — جارٍ التحميل…</p>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0,1,2,3].map((i)=>(<div key={i} className="card h-28 animate-pulse bg-ink-100 border-line-strong" />))}
      </div>
      <div className="card h-48 animate-pulse bg-ink-100 border-line-strong" />
    </div>
  );
  if (isError || !data) return <ErrorState message="تعذّر تحميل اللوحة — قد يكون الخادم يستيقظ. حاول مرة أخرى." onRetry={() => void refetch()} />;

  const hasPending = data.metrics.pending_grading > 0;
  const firstPending = data.pending_grading_items[0];

  return (
    <div className="flex flex-col gap-6">
      {/* ============ Greeting ============ */}
      <div className="school-hero flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold font-display text-white">
            {branding.copy_texts.dashboard_greeting}{name ? `، ${name}` : ""}
          </h1>
          <p className="mt-1 text-sm text-white/75">{branding.copy_texts.dashboard_teacher_subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-col items-end gap-1">
            <span className="text-[11px] font-semibold text-white/80">فترة المحاولات والنتائج</span>
            <DateRangeSelector value={days} onChange={(v) => setRangeRaw(String(v))} />
          </div>
        </div>
      </div>

      {headerExtras}

      {/* ============ Priority hero: pending grading ============ */}
      {hasPending && (
        <div className="p-5 border-2 card border-accent/40 bg-accent/5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1 min-w-0">
              <PenLine size={32} className="text-accent-dark" aria-hidden="true" />
              <h2 className="mt-2 text-xl font-bold font-display text-ink">
                لديك {formatNumber(data.metrics.pending_grading)} محاولة بانتظار التصحيح
              </h2>
              <p className="mt-1 text-sm text-ink-700">
                الطلاب بانتظار نتيجتهم — ابدأ التصحيح لتحرير النتائج.
              </p>
            </div>
            <div className="shrink-0">
              <ButtonLink
                href={
                  firstPending
                    ? `/assessments/${firstPending.assessment_id}/results/${firstPending.attempt_id}/grade`
                    : "/assessments"
                }
                className="w-full sm:w-auto sm:min-w-[180px]"
              >
                ابدأ بأقدم محاولة ←
              </ButtonLink>
            </div>
          </div>
        </div>
      )}

      {/* ============ Quick actions ============ */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link
          href="/assessments/new"
          className="flex items-center gap-3 p-4 transition-colors card hover:border-ink/30 hover:bg-ink-50/30"
        >
          <span className="flex items-center justify-center w-10 h-10 text-lg rounded-lg shrink-0 bg-ink-50">
            <ClipboardList size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">إنشاء امتحان جديد</p>
            <p className="mt-0.5 text-xs text-ink-400">ينتقل إلى إنشاء امتحان لفصولك</p>
          </div>
        </Link>
        <Link
          href="/questions"
          className="flex items-center gap-3 p-4 transition-colors card hover:border-ink/30 hover:bg-ink-50/30"
        >
          <span className="flex items-center justify-center w-10 h-10 text-lg rounded-lg shrink-0 bg-ink-50">
            <Plus size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">إضافة سؤال</p>
            <p className="mt-0.5 text-xs text-ink-400">ينتقل إلى بنك الأسئلة لإضافة سؤال</p>
          </div>
        </Link>
        <Link
          href="/content"
          className="flex items-center gap-3 p-4 transition-colors card hover:border-ink/30 hover:bg-ink-50/30"
        >
          <span className="flex items-center justify-center w-10 h-10 text-lg rounded-lg shrink-0 bg-ink-50">
            <BookOpen size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">رفع محتوى</p>
            <p className="mt-0.5 text-xs text-ink-400">ينتقل إلى المحتوى لإضافة مذكرة أو ملخص</p>
          </div>
        </Link>
      </div>

      {/* ============ Metrics ============ */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard label="طلابي" value={data.metrics.my_students} />
        <MetricCard
          label="امتحاناتي النشطة"
          value={data.metrics.my_active_assessments}
          accent="success"
        />
        <MetricCard
          label="بانتظار التصحيح"
          value={data.metrics.pending_grading}
          accent={hasPending ? "warning" : "default"}
        />
        <MetricCard
          label="متوسط الأداء"
          value={
            data.metrics.avg_percentage !== null
              ? `${formatPercent(data.metrics.avg_percentage)}`
              : "—"
          }
          hint={`${arabicPlural(data.metrics.attempts_in_range, ATTEMPT_FORMS)} في آخر ${arabicPlural(days, DAY_FORMS)}`}
        />
      </div>

      {/* Attendance actions are limited to this teacher's assigned sessions. */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="p-5 card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-ink">
                {branding.copy_texts.dashboard_teacher_open_sessions_title}
              </h2>
              <p className="mt-1 text-xs text-ink-400">
                افتح الجلسة لمتابعة تسجيل حضور الطلاب.
              </p>
            </div>
            <span className="rounded-full bg-success/10 px-2.5 py-1 text-sm font-bold text-success">
              {formatNumber(data.attendance.open_sessions_count)}
            </span>
          </div>
          {data.attendance.open_sessions.length > 0 ? (
            <ul className="mt-3 divide-y divide-line">
              {data.attendance.open_sessions.map((session) => (
                <li key={session.session_id}>
                  <Link
                    href={`/attendance/${session.session_id}`}
                    className="flex items-center justify-between gap-3 py-3 hover:text-accent-dark"
                  >
                    <span className="truncate text-sm font-medium">
                      {isolateCode(session.group_name)}
                    </span>
                    <span className="shrink-0 text-xs text-ink-400">
                      {session.start_time} · مفتوحة ←
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink-400">لا توجد حصة مفتوحة حاليًا.</p>
          )}
        </section>

        <section className="p-5 card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-ink">
                {branding.copy_texts.dashboard_teacher_absences_title}
              </h2>
              <p className="mt-1 text-xs text-ink-400">
                تُعرض الغيابات بعد إغلاق الحصة حتى لا تظهر حالة غير نهائية.
              </p>
            </div>
            <span className="rounded-full bg-danger/10 px-2.5 py-1 text-sm font-bold text-danger">
              {formatNumber(data.attendance.absent_students_count)}
            </span>
          </div>
          {data.attendance.recent_absences.length > 0 ? (
            <ul className="mt-3 divide-y divide-line">
              {data.attendance.recent_absences.map((absence, index) => (
                <li key={`${absence.session_id}-${index}`}>
                  <Link
                    href={`/attendance/${absence.session_id}`}
                    className="flex items-center justify-between gap-3 py-3 hover:text-accent-dark"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {absence.student_name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-ink-400">
                        {isolateCode(absence.group_name)} · {absence.start_time}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-danger/10 px-2.5 py-1 text-xs font-medium text-danger">
                      غائب
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink-400">
              لا توجد غيابات مسجلة في حصصك المغلقة اليوم.
            </p>
          )}
        </section>
      </div>

      <section className="p-5 card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold font-display text-ink">
              طلاب لديهم غياب متكرر
            </h2>
            <p className="mt-1 text-xs text-ink-400">
              غيابان أو أكثر في حصص مغلقة خلال آخر {formatNumber(days)} يومًا.
            </p>
          </div>
          <span className="rounded-full bg-accent/10 px-2.5 py-1 text-sm font-bold text-accent-dark">
            {formatNumber(data.attendance.repeated_absences.length)}
          </span>
        </div>
        {data.attendance.repeated_absences.length > 0 ? (
          <ul className="mt-3 divide-y divide-line">
            {data.attendance.repeated_absences.map((student) => (
              <li key={`${student.student_id}-${student.group_id}`}>
                <Link
                  href={`/attendance?group=${student.group_id}`}
                  className="flex items-center justify-between gap-3 py-3 hover:text-accent-dark"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {student.student_name}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-400">
                      {isolateCode(student.group_name)}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-danger/10 px-2.5 py-1 text-xs font-medium text-danger">
                    {formatNumber(student.absence_count)} غياب
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-ink-400">
            لا توجد حالات غياب متكرر ضمن مجموعاتك في هذه الفترة.
          </p>
        )}
      </section>

      {/* ============ Pending grading list ============ */}
      {data.pending_grading_items.length > 0 && (
        <div className="p-5 card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold font-display text-ink">
              {branding.copy_texts.dashboard_teacher_pending_title}
            </h2>
            <ButtonLink href="/assessments" variant="ghost" size="sm">
              عرض الكل
            </ButtonLink>
          </div>
          <ul className="divide-y divide-line">
            {data.pending_grading_items.map((item) => (
              <PendingGradingRow key={item.attempt_id} item={item} />
            ))}
          </ul>
        </div>
      )}

      {/* ============ Chart ============ */}
      <ClassPulseCard />

      <AtRiskCard />
      <AnomaliesCard />

      <ActivityChart data={data.chart} />

      {/* ============ Recent assessments ============ */}
      <div className="p-5 card">
        <h2 className="mb-3 text-base font-bold font-display text-ink">
          {branding.copy_texts.dashboard_teacher_recent_exams_title}
        </h2>
        {data.recent_assessments.length === 0 ? (
          <p className="text-sm text-ink-400">لم تُنشئ أي امتحان بعد.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.recent_assessments.map((a) => (
              <li key={a.id} className="flex items-center justify-between py-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate text-ink">{a.title}</p>
                  <p className="mt-0.5 text-xs text-ink-400">
                    {formatNumber(a.attempts_count)} محاولة · {statusLabelAr(a.status)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <ButtonLink
                    href={`/assessments/${a.id}/results`}
                    variant="ghost"
                    size="sm"
                  >
                    النتائج
                  </ButtonLink>
                  {a.status === "DRAFT" && (
                    <ButtonLink
                      href={`/assessments/${a.id}/edit`}
                      variant="secondary"
                      size="sm"
                    >
                      تحرير
                    </ButtonLink>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function PendingGradingRow({ item }: { item: PendingGradingItem }) {
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate text-ink">
          {item.student_name}
        </p>
        <p className="mt-0.5 truncate text-xs text-ink-400">
          {item.assessment_title} · {item.pending_essays}{" "}
          {item.pending_essays === 1 ? "مقال" : "مقالات"} بانتظار التصحيح
        </p>
        <p className="mt-0.5 text-[11px] text-ink-400">
          سلّم {relativeTime(item.submitted_at)}
        </p>
      </div>
      <div className="shrink-0">
        <ButtonLink
          href={`/assessments/${item.assessment_id}/results/${item.attempt_id}/grade`}
          variant="secondary"
          size="sm"
        >
          صحّح
        </ButtonLink>
      </div>
    </li>
  );
}
