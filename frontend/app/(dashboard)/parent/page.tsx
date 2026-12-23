"use client";
import { isolateCode, formatPercent, formatNumber, formatDate, localizeNumbersInText } from "@/lib/utils/numbers";
import { attendanceRate } from "@/lib/utils/attendanceRate";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { WeeklyDigestCard } from "@/components/dashboard/WeeklyDigestCard";
import { RoleOnboarding } from "@/components/dashboard/RoleOnboarding";
import { PageShell } from "@/components/ui/PageShell";
import { listMyChildren, RELATIONSHIP_LABEL } from "@/lib/api/parent";
import { listNotifications } from "@/lib/api/notifications";
import { AlertTriangle, Bell, Users } from "lucide-react";
import { useAuthStore } from "@/lib/auth/store";
import type { Notification, ParentChildSummary } from "@/types";
import { userDisplayName, userInitial } from "@/lib/utils/identity";
import { arabicPlural } from "@/lib/utils/arabicPlural";
import { usePlatformBranding } from "@/lib/api/platformBranding";

export default function ParentHomePage() {
  const parentName = useAuthStore((s) => s.user?.first_name);
  const userId = useAuthStore((s) => s.user?.id);
  const { branding } = usePlatformBranding();

  const childrenQ = useQuery({
    queryKey: ["parent", userId, "children"],
    queryFn: listMyChildren,
  });

  const notificationsQ = useQuery({
    queryKey: ["parent", userId, "notifications", "recent"],
    queryFn: () => listNotifications({ page: 1 }),
  });

  const children = childrenQ.data ?? [];
  const recentNotifications = (notificationsQ.data?.results ?? []).slice(0, 3);

  return (
    <div className="flex flex-col gap-6">
      <PageShell
        title={`${branding.copy_texts.dashboard_greeting}${parentName ? `، ${parentName}` : ""}`}
        description={
          children.length > 0
            ? `${arabicPlural(children.length, { zero: "لا أبناء", one: "ابن/ابنة", two: "ابنان/ابنتان", few: "أبناء", many: "ابنًا/ابنةً" })} · المؤشرات إجمالية من السجلات المتاحة`
            : branding.copy_texts.dashboard_parent_subtitle
        }
        isLoading={childrenQ.isLoading}
        isError={childrenQ.isError}
        errorMessage="تعذّر تحميل بيانات الأبناء."
        onRetry={() => childrenQ.refetch()}
        loadingVariant="cards"
        isEmpty={children.length === 0}
        emptyIcon={<Users size={28} aria-hidden="true" />}
        emptyTitle={branding.copy_texts.dashboard_parent_empty_title}
        emptyDescription={branding.copy_texts.dashboard_parent_empty_text}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {children.map((c) => (
            <ChildCard key={c.id} child={c} />
          ))}
        </div>
      </PageShell>

      <RoleOnboarding />
      <WeeklyDigestCard />

      {/* Recent notifications */}
      {recentNotifications.length > 0 && (
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line bg-gradient-to-l from-info/10 to-transparent px-5 py-3">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <Bell size={18} aria-hidden="true" /> {branding.copy_texts.dashboard_parent_notifications_title}
            </h2>
            <ButtonLink href="/notifications" variant="ghost" size="sm">
              الكل
            </ButtonLink>
          </div>
          <ul className="divide-y divide-line">
            {recentNotifications.map((n) => (
              <NotificationRow key={n.id} notification={n} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function ChildCard({ child }: { child: ParentChildSummary }) {
  const fullName = userDisplayName(child);

  const attendancePct = attendanceRate({ attended: child.attendance_attended, total: child.attendance_total_sessions, percentage: child.attendance_pct });
  const avgPct = child.avg_percentage;
  const attendanceNeedsFollowUp =
    child.attendance_total_sessions >= 3 &&
    attendancePct !== null &&
    attendancePct < 75;
  const resultsNeedFollowUp =
    child.total_attempts >= 2 && avgPct !== null && avgPct < 60;

  return (
    <Link
      href={`/parent/children/${child.id}`}
      aria-label={`عرض تفاصيل ${fullName}`}
      className="card flex min-w-0 flex-col gap-4 p-5 transition-shadow hover:shadow-card-hover sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-lg font-bold text-paper">
          {userInitial(child)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-base font-bold text-ink">
            {fullName}
          </p>
          <p className="mt-0.5 text-xs text-ink-400">
            {RELATIONSHIP_LABEL[child.relationship] ?? child.relationship}
            {child.is_primary && " · جهة اتصال أساسية"}
          </p>
        </div>
      </div>

      {(attendanceNeedsFollowUp || resultsNeedFollowUp) && (
        <div className="flex flex-wrap gap-1.5" aria-label="مؤشرات تحتاج متابعة">
          {attendanceNeedsFollowUp && (
            <span className="rounded-full bg-danger/10 px-2.5 py-1 text-[10px] font-medium text-danger">
              متابعة الحضور
            </span>
          )}
          {resultsNeedFollowUp && (
            <span className="rounded-full bg-accent/10 px-2.5 py-1 text-[10px] font-medium text-accent-dark">
              متابعة النتائج
            </span>
          )}
        </div>
      )}

      {child.group_name ? (
        <div className="rounded-lg bg-paper-muted/30 px-3 py-2 text-xs text-ink-700">
          <p>
            <span className="text-ink-400">الصف: </span>
            {child.grade_name}
          </p>
          <p className="mt-0.5">
            <span className="text-ink-400">المجموعة: </span>
            {isolateCode(child.group_name)}
          </p>
          <p className="mt-0.5">
            <span className="text-ink-400">السنة: </span>
            {child.academic_year_name}
          </p>
        </div>
      ) : (
        <p className="rounded-lg bg-accent/5 px-3 py-2 text-xs text-ink-700">
          لا يوجد تسجيل نشط حاليًا
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-line p-2.5 text-center">
          <p className="text-[10px] text-ink-400">نسبة الحضور</p>
          <p
            className={`mt-1 font-display text-lg font-bold ${
              attendancePct === null
                ? "text-ink-400"
              : attendancePct >= 90
                ? "text-success"
              : attendancePct >= 75
                ? "text-accent-dark"
                : "text-danger"
            }`}
          >
            {attendancePct !== null ? `${formatPercent(attendancePct)}` : "—"}
          </p>
          <p className="mt-1 text-[10px] text-ink-400">
            {child.attendance_total_sessions > 0
              ? `من أصل ${formatNumber(child.attendance_total_sessions)} حصة`
              : "لا توجد حصص مكتملة"}
          </p>
        </div>
        <div className="rounded-lg border border-line p-2.5 text-center">
          <p className="text-[10px] text-ink-400">متوسط الامتحانات</p>
          <p
            className={`mt-1 font-display text-lg font-bold ${
              avgPct === null
                ? "text-ink-400"
                : avgPct >= 70
                ? "text-success"
              : avgPct >= 60
                ? "text-accent-dark"
                : "text-danger"
            }`}
          >
            {avgPct !== null ? `${formatPercent(avgPct)}` : "—"}
          </p>
          <p className="mt-1 text-[10px] text-ink-400">
            {child.total_attempts > 0
              ? `من ${formatNumber(child.total_attempts)} امتحان مصحح`
              : "لا توجد نتائج مصححة"}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-line pt-3">
        <span className="text-[10px] text-ink-400">
          {formatNumber(child.total_attempts)} نتيجة مصححة
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-accent-dark">
          عرض التفاصيل <span aria-hidden="true">←</span>
        </span>
      </div>
    </Link>
  );
}

function NotificationRow({ notification }: { notification: Notification }) {
  const isAbsence = notification.type === "ABSENCE_ALERT";
  const Icon = isAbsence ? AlertTriangle : Bell;
  const bg = isAbsence ? "bg-danger/10" : "bg-ink-50";

  return (
    <li>
      <Link
        href={notification.link || "/notifications"}
        className={`flex items-start gap-3 px-5 py-3 transition-colors hover:bg-ink-50/50 ${
          !notification.is_read ? "bg-accent/5" : ""
        }`}
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base ${bg}`}
        >
          <Icon size={17} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={`truncate text-sm ${
              !notification.is_read
                ? "font-semibold text-ink"
                : "text-ink-700"
            }`}
          >
            {notification.title}
          </p>
          <p className="mt-0.5 truncate text-xs text-ink-400">
            {localizeNumbersInText(notification.message)}
          </p>
        </div>
        <span className="shrink-0 text-[10px] text-ink-400">
          {formatDate(notification.created_at, {
            day: "numeric",
            month: "short",
          })}
        </span>
      </Link>
    </li>
  );
}
