"use client";
import { assessmentTypeLabel } from "@/lib/utils/enumLabels";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { arabicPlural } from "@/lib/utils/arabicPlural";
import { formatFraction, formatNumber, formatPercent, formatDate, formatDateTime, formatTime } from "@/lib/utils/numbers";
import { typeEdge } from "@/lib/utils/typeColour";
import type { StudentAssessment } from "@/types";


// ---------------------------------------------------------------------------
// Time helpers
// ---------------------------------------------------------------------------



/**
 * Returns a short Arabic countdown to `targetIso`.
 *
 * Uses simple "باقي X" phrasing for all values — Arabic pluralization
 * rules for numbers ≥ 3 differ across dialects and formalization here
 * adds complexity without real value. Users understand "باقي 3 أيام"
 * perfectly well.
 */
function formatCountdown(targetIso: string | null): string | null {
  if (!targetIso) return null;
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0) return "انتهى";

  const totalSeconds = Math.floor(diff / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const days = Math.floor(hours / 24);

  // Under 1 hour — show minutes + seconds for urgency
  if (totalMinutes < 60) {
    if (totalMinutes < 1)
      return arabicPlural(totalSeconds, { zero: "ثوانٍ", one: "ثانية", two: "ثانيتان", few: "ثوانٍ", many: "ثانية" });
    return arabicPlural(totalMinutes, MINUTE_FORMS);
  }
  if (days >= 1)
    return arabicPlural(days, { zero: "أيام", one: "يوم", two: "يومان", few: "أيام", many: "يومًا" });
  return arabicPlural(hours, { zero: "ساعات", one: "ساعة", two: "ساعتان", few: "ساعات", many: "ساعة" });
}

const MINUTE_FORMS = { zero: "دقائق", one: "دقيقة", two: "دقيقتان", few: "دقائق", many: "دقيقة" };

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

interface StudentAssessmentCardProps {
  assessment: StudentAssessment;
  onStart: () => void;
  isStarting: boolean;
}

export function StudentAssessmentCard({
  assessment,
  onStart,
  isStarting,
}: StudentAssessmentCardProps) {
  // Force re-render every second so the countdown ticks. Only when the
  // card is in a state that has a live countdown — a closed card doesn't
  // need to re-render every second.
  const [, setTick] = useState(0);
  const state = assessment.window?.state ?? "NO_TARGET";
  const hasLiveCountdown = state === "OPEN" || state === "NOT_YET";

  useEffect(() => {
    if (!hasLiveCountdown) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [hasLiveCountdown]);

  const attemptsUsed = assessment.attempts_used ?? assessment.my_attempts_used ?? 0;
  const isResume = assessment.has_in_progress_attempt;
  const isExhausted =
    !isResume &&
    assessment.max_attempts > 0 &&
    attemptsUsed >= assessment.max_attempts;

  const attemptsLabel =
    assessment.max_attempts > 0
      ? `${formatFraction(attemptsUsed, assessment.max_attempts)} محاولة`
      : "محاولات بدون حد";
  const latest = assessment.latest_attempt;

  // ---- Visual + state-specific content ----
  const { containerCls, icon, headline, subtext, canStartNow, buttonLabel, buttonVariant, disabledReason } =
    resolveDisplayState(assessment, isResume, isExhausted);

  return (
    <div
      className={`card flex flex-col gap-4 p-5 transition-shadow hover:shadow-card-hover ${typeEdge(assessment.assessment_type)} ${containerCls}`}
    >
      {/* Header: title + type */}
      <div>
        <h2 className="text-lg font-bold font-display text-ink">
          {assessment.title}
        </h2>
        <p className="mt-1 text-xs text-ink-400">
          {assessmentTypeLabel(assessment.assessment_type)}
        </p>
      </div>

      {/* Description */}
      {assessment.description && (
        <p className="text-sm line-clamp-2 text-ink-700">
          {assessment.description}
        </p>
      )}

      {/* Meta row */}
      <div className="flex flex-wrap gap-3 text-xs text-ink-400">
        {assessment.duration_minutes ? (
          <span>⏱ {arabicPlural(assessment.duration_minutes, MINUTE_FORMS)}</span>
        ) : (assessment.starts_at || assessment.ends_at || assessment.window?.opens_at || assessment.window?.closes_at) ? (
          <span>
            فترة الإتاحة:{" "}
            {(assessment.starts_at || assessment.window?.opens_at) &&
              `من ${formatDateTime(assessment.starts_at || assessment.window?.opens_at)} `}
            {(assessment.ends_at || assessment.window?.closes_at) &&
              `حتى ${formatDateTime(assessment.ends_at || assessment.window?.closes_at)}`}
          </span>
        ) : null}
        <span className={isExhausted ? "font-medium text-danger" : ""}>
          {attemptsLabel}
        </span>
        {assessment.passing_score && (
          <span>درجة النجاح {formatPercent(assessment.passing_score)}</span>
        )}
        {latest && (
          <span className="font-medium text-ink">
            نتيجتك {formatPercent(latest.percentage)}
            {latest.status === "SUBMITTED" ? " (قد تتغير بعد التصحيح اليدوي)" : ""}
          </span>
        )}
      </div>

      {/* Window status block */}
      <div
        className={`flex items-start gap-2 rounded-lg border p-3 ${statusBgCls(state)}`}
      >
        <span className="text-xl leading-none">{icon}</span>
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-medium ${statusTextCls(state)}`}>
            {headline}
          </p>
          {subtext && <p className="mt-0.5 text-xs text-ink-700">{subtext}</p>}
        </div>
      </div>

      {/* Action */}
      <div className="flex flex-col gap-2">
        {canStartNow ? (
          <Button
            onClick={onStart}
            disabled={isStarting}
            variant={buttonVariant}
            className="w-full"
            title={isStarting ? "جارٍ بدء المحاولة…" : undefined}
          >
            {isStarting ? "جارٍ..." : buttonLabel}
          </Button>
        ) : latest && !isExhausted ? null : (
          <>
            <Button
              disabled
              variant="secondary"
              className="w-full"
              title={disabledReason}
            >
              {buttonLabel}
            </Button>
            {disabledReason && (
              <p className="text-center text-xs text-ink-400">{disabledReason}</p>
            )}
          </>
        )}
        {latest && !isResume && (
          <ButtonLink
            href={`/results/${latest.id}`}
            variant={canStartNow ? "secondary" : "primary"}
            className="w-full"
          >
            اطّلع على النتيجة
          </ButtonLink>
        )}
        {latest && !canStartNow && disabledReason && (
          <p className="text-center text-xs text-ink-400">{disabledReason}</p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// State resolution — the single place that decides "what does this card say?"
// ---------------------------------------------------------------------------

interface DisplayState {
  containerCls: string;
  icon: string;
  headline: string;
  subtext: string;
  canStartNow: boolean;
  buttonLabel: string;
  buttonVariant: "primary" | "secondary" | "danger";
  /** Why starting is unavailable — shown under the disabled button. */
  disabledReason?: string;
}

function resolveDisplayState(
  a: StudentAssessment,
  isResume: boolean,
  isExhausted: boolean
): DisplayState {
  const window = a.window;
  const attemptsUsed = a.attempts_used ?? a.my_attempts_used ?? 0;
  const state = window?.state ?? "NO_TARGET";

  // ---- NOT_YET: يفتح قريبًا ----
  if (state === "NOT_YET") {
    const opensAt = window?.opens_at;
    const countdown = formatCountdown(opensAt);
    return {
      containerCls: "",
      icon: "⏰",
      headline: `يفتح ${opensAt ? `${formatDate(opensAt, { weekday: "long", day: "numeric", month: "short" })} ${formatTime(opensAt)}` : "قريبًا"}`,
      subtext: countdown ? `باقي ${countdown}` : "",
      canStartNow: false,
      buttonLabel: "لم يبدأ بعد",
      disabledReason: "سيُفعَّل زر البدء عند فتح الامتحان في الموعد المحدد.",
      buttonVariant: "secondary",
    };
  }

  // ---- CLOSED ----
  if (state === "CLOSED" || state === "NO_TARGET") {
    // If the student has attempts, this is "finished"
    if (attemptsUsed > 0) {
      return {
        containerCls: "",
        icon: "✅",
        headline: "أكملت هذا الامتحان",
        subtext: `استخدمت ${formatNumber(attemptsUsed)} من ${formatNumber(a.max_attempts)} محاولة`,
        canStartNow: false,
        buttonLabel: "انتهى الامتحان",
        disabledReason: a.latest_attempt
          ? "أُغلق الامتحان، ويمكنك الاطّلاع على نتيجتك من الزر بالأسفل."
          : "أُغلق الامتحان. لا توجد نتيجة مسجلة لهذه المحاولة بعد؛ تواصل مع المعلم إذا كنت قد سلّمتها.",
        buttonVariant: "secondary",
      };
    }
    return {
      containerCls: "",
      icon: "🔴",
      headline: window?.reason || "انتهى وقت الامتحان",
      subtext:
        window?.closes_at
          ? `أُغلق في ${formatDate(window.closes_at, { weekday: "long", day: "numeric", month: "short" })} ${formatTime(window.closes_at)}`
          : "",
      canStartNow: false,
      buttonLabel: "غير متاح",
      disabledReason: window?.reason || "انتهت فترة إتاحة هذا الامتحان.",
      buttonVariant: "secondary",
    };
  }

  // ---- OPEN ----
  // Resume takes priority (student has an active attempt — can't start a new one)
  if (isResume) {
    const latest = formatCountdown(window?.latest_entry_at ?? null);
    return {
      containerCls: "ring-2 ring-info/20",
      icon: "🔄",
      headline: "لديك محاولة قيد التنفيذ",
      subtext: latest
        ? `باقي ${latest} لاستئنافها`
        : "يمكنك الاستئناف من حيث توقفت",
      canStartNow: true,
      buttonLabel: "استئناف المحاولة",
      buttonVariant: "primary",
    };
  }

  // Exhausted (all attempts used, no in-progress)
  if (isExhausted) {
    return {
      containerCls: "",
      icon: "🚫",
      headline: "استخدمت كل محاولاتك",
      subtext: `استخدمت ${formatNumber(attemptsUsed)} من ${formatNumber(a.max_attempts)} محاولة`,
      canStartNow: false,
      buttonLabel: "استخدمت كل محاولاتك",
      disabledReason: "استخدمت كل محاولاتك المسموحة، ويمكنك الاطّلاع على نتيجتك من الزر بالأسفل.",
      buttonVariant: "secondary",
    };
  }

  // Fresh start — this is the happy path
  const latest = formatCountdown(window?.latest_entry_at ?? null);
  // Duration ONLY from duration_minutes; never derive minutes from the
  // availability window (that produced absurd «معاك ١٠٠٨٠ دقيقة»).
  const durationHint = a.duration_minutes
    ? arabicPlural(a.duration_minutes, MINUTE_FORMS)
    : "";

  return {
    containerCls: "ring-2 ring-success/20",
    icon: "🟢",
    headline: "مفتوح الآن — يمكنك البدء",
    subtext: [
      latest ? `باقي ${latest} للدخول` : null,
      durationHint ? `معاك ${durationHint}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    canStartNow: true,
    buttonLabel: `ابدأ الامتحان${
      attemptsUsed > 0
        ? ` (محاولة ${formatNumber(attemptsUsed + 1)})`
        : ""
    }`,
    buttonVariant: "primary",
  };
}

// ---------------------------------------------------------------------------
// Tailwind helpers
// ---------------------------------------------------------------------------

function statusBgCls(state: string): string {
  if (state === "OPEN") return "border-success/30 bg-success/5";
  if (state === "NOT_YET") return "border-info/30 bg-info/5";
  if (state === "CLOSED" || state === "NO_TARGET")
    return "border-ink-200 bg-ink-50";
  return "border-line bg-paper-muted/20";
}

function statusTextCls(state: string): string {
  if (state === "OPEN") return "text-success";
  if (state === "NOT_YET") return "text-info";
  if (state === "CLOSED" || state === "NO_TARGET") return "text-ink-400";
  return "text-ink-700";
}