"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormHint } from "@/components/ui/FormHint";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { PageShell } from "@/components/ui/PageShell";
import { apiMessage, listExcuses, reviewExcuse, submitExcuse } from "@/lib/api/campus";
import { listMyChildren } from "@/lib/api/parent";
import { useAuthStore } from "@/lib/auth/store";
import { toastSuccess, toastError } from "@/lib/utils/toast";
import { userDisplayName } from "@/lib/utils/identity";

const STATUS: Record<string, [string, string]> = {
  PENDING: ["قيد المراجعة", "bg-accent/10 text-accent-dark"],
  APPROVED: ["مقبول", "bg-success/10 text-success"],
  REJECTED: ["مرفوض", "bg-danger/10 text-danger"],
};
const today = () => new Date().toISOString().slice(0, 10);

export default function AbsenceExcusesPage() {
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const isParent = role === "PARENT";
  const [err, setErr] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ student_id: "", date_from: today(), date_to: today(), reason: "" });

  const children = useQuery({ queryKey: ["parent", "children"], queryFn: listMyChildren, enabled: isParent });
  const excuses = useQuery({ queryKey: ["excuses"], queryFn: () => listExcuses() });

  // Preselect the only child; with several, the parent picks explicitly.
  useEffect(() => {
    if (isParent && children.data?.length === 1 && !form.student_id) {
      setForm((f) => ({ ...f, student_id: children.data![0].id }));
    }
  }, [isParent, children.data, form.student_id]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["excuses"] });
  const submit = useMutation({
    mutationFn: () => submitExcuse(form),
    onSuccess: () => {
      setErr(""); setForm({ ...form, reason: "" });
      toastSuccess("أُرسل عذر الغياب إلى الإدارة والمعلمين");
      refresh();
    },
    onError: (e) => { setErr(apiMessage(e, "تعذّر إرسال العذر")); toastError(e, "تعذّر إرسال العذر"); },
  });
  const review = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "APPROVED" | "REJECTED" }) =>
      reviewExcuse(id, status, notes[id] ?? ""),
    onSuccess: (_d, v) => {
      setErr("");
      toastSuccess(v.status === "APPROVED" ? "قُبل العذر وحُدّثت سجلات الغياب" : "رُفض العذر");
      refresh();
    },
    onError: (e) => { setErr(apiMessage(e, "تعذّرت المراجعة")); toastError(e, "تعذّرت المراجعة"); },
  });

  const excuseMissing = [
    !form.student_id && "اختيار الابن/الابنة",
    !form.reason.trim() && "سبب الغياب",
  ].filter(Boolean) as string[];
  const excuseBlockedReason = submit.isPending
    ? "جارٍ إرسال العذر…"
    : excuseMissing.length > 0
      ? `لإتاحة الإرسال أكمل: ${excuseMissing.join("، ")}.`
      : "";

  return (
    <PageShell
      title="أعذار الغياب"
      description={isParent
        ? "قدّم عذرًا عن غياب ابنك وتابع قرار الإدارة."
        : "أعذار مقدمة من أولياء الأمور؛ قبول العذر يحوّل الغياب في فترته إلى غياب بعذر."}
      isLoading={excuses.isLoading}
      isError={excuses.isError}
      onRetry={() => excuses.refetch()}
    >
      {isParent && (
        <form
          className="mb-5 grid gap-3 rounded-xl border border-line bg-paper-elevated p-4 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}
        >
            <FormHint className="sm:col-span-full">بعد إرسال العذر يصل إلى إدارة المدرسة لمراجعته، وستظهر حالة القبول أو الرفض هنا في صفحة أعذار الغياب.</FormHint>
          <Select
            label="الابن/الابنة" required placeholder="اختر الطالب"
            value={form.student_id}
            onChange={(e) => setForm({ ...form, student_id: e.target.value })}
            options={(children.data ?? []).map((c) => ({
              value: c.id,
              label: userDisplayName(c),
            }))}
          />
          <Input label="من تاريخ" type="date" required value={form.date_from}
            onChange={(e) => setForm({ ...form, date_from: e.target.value, date_to: form.date_to < e.target.value ? e.target.value : form.date_to })} />
          <Input label="إلى تاريخ" type="date" required min={form.date_from} value={form.date_to}
            onChange={(e) => setForm({ ...form, date_to: e.target.value })} />
          <div className="sm:col-span-2 lg:col-span-4">
            <Textarea label="سبب الغياب" required maxLength={1000} value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
            <Button
              type="submit"
              disabled={submit.isPending || !form.student_id || !form.reason.trim()}
              title={excuseBlockedReason || undefined}
            >
              {submit.isPending ? "جارٍ الإرسال..." : "إرسال العذر"}
            </Button>
            {excuseBlockedReason && (
              <p className="text-xs text-ink-400" role="status">{excuseBlockedReason}</p>
            )}
          </div>
          {children.data?.length === 0 && (
            <p className="text-sm text-ink-500 sm:col-span-2 lg:col-span-4">
              لم يتم ربط أي طالب بحسابك بعد؛ تواصل مع إدارة المدرسة أولًا.
            </p>
          )}
        </form>
      )}
      {err && <p className="mb-2 text-sm text-danger" role="alert">{err}</p>}
      <ul className="space-y-3">
        {(excuses.data ?? []).map((e) => {
          const [label, cls] = STATUS[e.status] ?? [e.status, ""];
          return (
            <li key={e.id} className="rounded-xl border border-line bg-paper-elevated p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-ink">{e.student}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{label}</span>
              </div>
              <p className="mt-1 text-xs text-ink-500">
                ولي الأمر: {e.parent} · <span dir="ltr">{e.date_from} ← {e.date_to}</span>
              </p>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink-700">{e.reason}</p>
              {e.review_note && <p className="mt-1 text-xs text-ink-500">ملاحظة المراجعة: {e.review_note}</p>}
              {!isParent && e.status === "PENDING" && (
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div className="min-w-48 flex-1">
                    <Input label="ملاحظة (اختياري)" maxLength={500} value={notes[e.id] ?? ""}
                      onChange={(ev) => setNotes({ ...notes, [e.id]: ev.target.value })} />
                  </div>
                  <Button size="sm" disabled={review.isPending}
                    onClick={() => review.mutate({ id: e.id, status: "APPROVED" })}>قبول العذر</Button>
                  <Button size="sm" variant="secondary" disabled={review.isPending}
                    onClick={() => review.mutate({ id: e.id, status: "REJECTED" })}>رفض</Button>
                </div>
              )}
            </li>
          );
        })}
        {excuses.data && excuses.data.length === 0 && (
          <li className="rounded-xl border border-line bg-paper-elevated p-6 text-center text-sm text-ink-500">
            {isParent ? "لم تقدم أي عذر غياب بعد." : "لا توجد أعذار غياب مقدمة."}
          </li>
        )}
      </ul>
    </PageShell>
  );
}
