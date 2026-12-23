"use client";
import { formatNumber, formatPercent } from "@/lib/utils/numbers";
import { attendanceRate } from "@/lib/utils/attendanceRate";

import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";

interface CloseSessionDialogProps {
  open: boolean;
  totalStudents: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  unmarkedCount?: number;
  onConfirm: () => void;
  onCancel: () => void;
  isPending: boolean;
  /** Backend 400 payload: students still unmarked. When present the
   *  confirm resends with confirm_absent and lists who will be absent. */
  unmarked?: { count: number; students: string[]; detail?: string } | null;
}

/**
 * Smart close confirmation — shows the actual attendance breakdown
 * BEFORE closing, so the teacher can spot "5 absent" and reconsider.
 *
 * Replaces the generic ConfirmDialog for session close, where seeing
 * the counts is the whole point of confirming. Uses a wide modal so
 * the four counts sit side-by-side on desktop.
 */
export function CloseSessionDialog({
  open,
  totalStudents,
  presentCount,
  lateCount,
  absentCount,
  unmarkedCount = 0,
  onConfirm,
  onCancel,
  isPending,
  unmarked,
}: CloseSessionDialogProps) {
  if (!open || typeof document === "undefined") return null;

  const presentPct = Math.round(
    attendanceRate({ present: presentCount, late: lateCount, total: totalStudents }) ?? 0
  );

  const isHighAbsence = totalStudents > 0 && absentCount / totalStudents >= 0.3;
  const isUnmarked = unmarkedCount > 0;

  const tone = isHighAbsence
    ? {
        bg: "bg-danger/5",
        border: "border-danger/30",
        text: "text-danger",
        title: "نسبة غياب عالية",
        body: `غياب ${formatNumber(absentCount)} من ${formatNumber(totalStudents)} طالب. هل تريد الإغلاق على أي حال؟`,
      }
    : isUnmarked
    ? {
        bg: "bg-accent/5",
        border: "border-accent/30",
        text: "text-accent-dark",
        title: "⏳ لا يزال هناك طلاب لم يسجلوا",
        body: `${formatNumber(unmarkedCount)} طالب غير مسجل بعد. عند الإغلاق سيُحتسبون غائبين.`,
      }
    : {
        bg: "bg-success/5",
        border: "border-success/30",
        text: "text-success",
        title: "الحضور مكتمل تقريبًا",
        body: "كل الطلاب تقريبًا سجلوا. يمكنك الإغلاق بأمان.",
      };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-session-title"
        className="w-full max-w-md overflow-hidden rounded-card-lg border border-line bg-paper-elevated shadow-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-line px-5 py-4">
          <h2
            id="close-session-title"
            className="font-display text-lg font-bold text-ink"
          >
            إغلاق الجلسة
          </h2>
          <p className="mt-0.5 text-xs text-ink-400">
            بعد الإغلاق لا يمكن للطلاب تسجيل الحضور
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-3 border-b border-line px-5 py-4">
          <div className="rounded-lg bg-success/10 p-3 text-center">
            <p className="text-[10px] text-ink-400">حاضر</p>
            <p className="mt-1 font-display text-2xl font-bold text-success">
              {formatNumber(presentCount)}
            </p>
          </div>
          <div className="rounded-lg bg-accent/10 p-3 text-center">
            <p className="text-[10px] text-ink-400">متأخر</p>
            <p className="mt-1 font-display text-2xl font-bold text-accent-dark">
              {formatNumber(lateCount)}
            </p>
          </div>
          <div className="rounded-lg bg-danger/10 p-3 text-center">
            <p className="text-[10px] text-ink-400">غائب</p>
            <p className="mt-1 font-display text-2xl font-bold text-danger">
              {formatNumber(absentCount)}
            </p>
          </div>
          <div className="rounded-lg bg-ink-50 p-3 text-center">
            <p className="text-[10px] text-ink-400">غير مسجل</p>
            <p className="mt-1 font-display text-2xl font-bold text-ink-500">
              {formatNumber(unmarkedCount)}
            </p>
          </div>
        </div>

        {/* Progress bar */}
        {totalStudents > 0 && (
          <div className="px-5 pt-4">
            <div className="mb-1 flex items-center justify-between text-[11px] text-ink-400">
              <span>نسبة الحضور</span>
              <span className="font-medium text-ink">{formatPercent(presentPct)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-ink-100">
              <div
                className={`h-full rounded-full transition-all ${
                  presentPct >= 80
                    ? "bg-success"
                    : presentPct >= 50
                    ? "bg-accent"
                    : "bg-danger"
                }`}
                style={{ width: `${presentPct}%` }}
              />
            </div>
          </div>
        )}

        {unmarked && unmarked.count > 0 && (
          <div className="mx-5 mt-4 rounded-lg border border-danger/30 bg-danger/5 p-3" role="alert">
            <p className="text-sm font-medium text-danger">
              {unmarked.detail || "يوجد طلاب لم يُسجَّل حضورهم بعد."}
            </p>
            <p className="mt-1 text-xs text-ink-700">
              {formatNumber(unmarked.count)} طالب بلا تسجيل — عند التأكيد سيُحتسبون غائبين وتُغلق الجلسة:
            </p>
            {unmarked.students.length > 0 && (
              <ul className="mt-1 max-h-32 list-inside list-disc overflow-y-auto text-xs text-ink-700">
                {unmarked.students.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Tone message */}
        <div className={`mx-5 mt-4 rounded-lg border ${tone.border} ${tone.bg} p-3`}>
          <p className={`text-sm font-medium ${tone.text}`}>{tone.title}</p>
          <p className="mt-0.5 text-xs text-ink-700">{tone.body}</p>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-4">
          <Button variant="ghost" onClick={onCancel} disabled={isPending}>
            إلغاء
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={isPending}>
            {isPending ? "جارٍ الإغلاق..." : unmarked && unmarked.count > 0 ? "تأكيد: احتسابهم غائبين وإغلاق" : "إغلاق الجلسة"}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}