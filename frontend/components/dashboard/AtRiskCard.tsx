"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth/store";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { getAtRiskStudents, getParentDraft, type ParentDraft } from "@/lib/api/dashboard";
import { formatNumber, isolateCode, localizeNumbersInText } from "@/lib/utils/numbers";

/**
 * Early-warning list: students whose attendance and exam results suggest they
 * need attention. Rule-based, so every row shows its reasons.
 */
export function AtRiskCard() {
  const userId = useAuthStore((s) => s.user?.id);
  const { data } = useQuery({
    queryKey: ["dashboard", userId, "at-risk-students", 30],
    queryFn: () => getAtRiskStudents(30),
  });
  const [draft, setDraft] = useState<ParentDraft | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  if (!data) return null;

  async function openDraft(id: string) {
    setBusyId(id);
    setError(false);
    try {
      setDraft(await getParentDraft(id));
    } catch {
      setError(true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card p-5" aria-labelledby="at-risk-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="at-risk-title" className="font-display text-base font-bold text-ink">
          طلاب يحتاجون متابعة
        </h2>
        <span className="text-xs text-ink-400">
          آخر {formatNumber(30)} يومًا · من أصل {formatNumber(data.total_students)} طالب
        </span>
      </div>

      {data.students.length === 0 ? (
        <p className="mt-3 rounded-lg bg-paper-muted p-3 text-sm text-ink-500">
          لا يوجد طلاب في دائرة الخطر حاليًا.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {data.students.slice(0, 8).map((s) => (
            <li key={s.student_id} className="flex flex-col gap-1 py-3">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href={`/students/${s.student_id}`}
                  className="font-medium text-ink hover:underline"
                >
                  {s.name}
                  {s.group_name ? (
                    <span className="text-xs text-ink-400"> · {isolateCode(s.group_name)}</span>
                  ) : null}
                </Link>
                <span
                  className={
                    s.level === "HIGH"
                      ? "rounded-full bg-danger/15 px-2 py-0.5 text-xs font-bold text-danger"
                      : "rounded-full bg-warning/15 px-2 py-0.5 text-xs font-bold text-warning"
                  }
                >
                  {s.level === "HIGH" ? "خطر مرتفع" : "يحتاج انتباه"}
                </span>
              </div>
              <p className="text-xs text-ink-500">{localizeNumbersInText(s.reasons.join(" · "))}</p>
              <div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyId === s.student_id}
                  onClick={() => openDraft(s.student_id)}
                >
                  مسودة رسالة لولي الأمر
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="mt-3 text-sm text-danger" role="alert">
          تعذّر تجهيز المسودة.
        </p>
      )}
      <Modal open={draft !== null} onClose={() => setDraft(null)} title="مسودة رسالة (لم تُرسل)">
        {draft && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-ink-500">
              هذه مسودة فقط ولا يُرسل شيء تلقائيًا. راجعها ثم انسخها وأرسلها بنفسك.
            </p>
            <p className="text-sm text-ink-700">
              إلى:{" "}
              {draft.recipients.length > 0
                ? draft.recipients.map((r) => r.phone || r.email || r.name).join("، ")
                : "لا يوجد ولي أمر مرتبط بهذا الطالب"}
            </p>
            <textarea
              readOnly
              rows={10}
              className="w-full rounded-lg border border-line p-3 text-sm"
              value={`${draft.subject}\n\n${draft.body}`}
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => navigator.clipboard?.writeText(`${draft.subject}\n\n${draft.body}`)}
              >
                نسخ
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                إغلاق
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
