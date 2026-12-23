"use client";
import { formatDateTime, formatFraction, formatNumber, localizeDigits, toLatinDigits } from "@/lib/utils/numbers";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormHint } from "@/components/ui/FormHint";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import Link from "next/link";
import { PageShell } from "@/components/ui/PageShell";
import { EmptyState } from "@/components/ui/States";
import { apiMessage } from "@/lib/api/campus";
import { listGroups } from "@/lib/api/groups";
import {
  createHomework, deleteHomework, getHomework, gradeHomework, listHomework,
  setHomeworkStatus, submitHomework, type HomeworkRow,
} from "@/lib/api/phase2";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAuthStore } from "@/lib/auth/store";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { toastError, toastSuccess } from "@/lib/utils/toast";

const SUB_LABEL: Record<string, string> = {
  SUBMITTED: "تم التسليم", LATE: "سُلّم متأخرًا", GRADED: "تم التصحيح", RETURNED: "أُعيد",
};
const HW_STATUS_LABEL: Record<string, string> = {
  PUBLISHED: "منشور", CLOSED: "مغلق التسليم", DRAFT: "مسودة", ARCHIVED: "مؤرشف",
};
const subLabel = (s: string) => SUB_LABEL[s] ?? "حالة تسليم غير معروفة";

export default function HomeworkPage() {
  const user = useAuthStore((s) => s.user);
  const { branding } = usePlatformBranding();
  const role = user?.role;
  const isStaff = role === "OWNER" || role === "ADMIN" || role === "TEACHER";
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [openId, setOpenId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<HomeworkRow | null>(null);
  const [f, setF] = useState({ title: "", description: "", group_id: "", max_score: "10", due_at: "", allow_late: true });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [grades, setGrades] = useState<Record<string, { score: string; feedback: string }>>({});

  const rows = useQuery({ queryKey: ["homework"], queryFn: listHomework, enabled: !!user });
  const groups = useQuery({
    queryKey: ["hw-groups"], queryFn: () => listGroups({ page_size: 200 }),
    enabled: !!user && isStaff,
  });
  const detail = useQuery({
    queryKey: ["homework", openId], queryFn: () => getHomework(openId),
    enabled: !!openId && isStaff,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["homework"] });
  const onErr = (e: unknown) => {
    setErr(apiMessage(e, "حدث خطأ، حاول مرة أخرى."));
    toastError(e, "حدث خطأ، حاول مرة أخرى.");
  };

  const create = useMutation({
    mutationFn: () => createHomework({
      title: f.title.trim(), description: f.description, group_id: f.group_id,
      due_at: new Date(f.due_at).toISOString(), max_score: f.max_score,
      allow_late: f.allow_late,
    }),
    onSuccess: () => {
      setErr(""); toastSuccess("أُنشئ الواجب وأُشعر الطلاب وأولياء الأمور");
      setF({ title: "", description: "", group_id: f.group_id, max_score: "10", due_at: "", allow_late: true });
      refresh();
    },
    onError: onErr,
  });
  const submit = useMutation({
    mutationFn: (h: HomeworkRow) => submitHomework(h.id, answers[h.id] ?? "", ""),
    onSuccess: () => { setErr(""); toastSuccess("تم تسليم الواجب"); refresh(); },
    onError: onErr,
  });
  const grade = useMutation({
    mutationFn: (v: { hw: string; sub: string }) =>
      gradeHomework(v.hw, v.sub, grades[v.sub]?.score ?? "", grades[v.sub]?.feedback ?? ""),
    onSuccess: () => { setErr(""); toastSuccess("تم التصحيح وإشعار الطالب وولي الأمر"); refresh(); },
    onError: onErr,
  });
  const remove = useMutation({
    mutationFn: (h: HomeworkRow) => deleteHomework(h.id),
    onSuccess: (result) => {
      setErr(""); setDeleteTarget(null);
      if (openId === deleteTarget?.id) setOpenId("");
      toastSuccess(
        result.archived
          ? result.detail || "أُرشف الواجب لأنه توجد تسليمات مسجّلة، ولم يعد ظاهرًا في القوائم"
          : "تم حذف الواجب"
      );
      refresh();
    },
    onError: onErr,
  });
  const close = useMutation({
    mutationFn: (h: HomeworkRow) => setHomeworkStatus(h.id, h.status === "CLOSED" ? "PUBLISHED" : "CLOSED"),
    onSuccess: refresh, onError: onErr,
  });

  const scrollToCreate = () => {
    document.getElementById("homework-create")?.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("homework-title")?.focus({ preventScroll: true });
  };
  const noGroups = isStaff && !groups.isLoading && (groups.data?.results ?? []).length === 0;
  const publishMissing = [
    !f.title.trim() && "عنوان الواجب",
    !f.group_id && "المجموعة",
    !f.due_at && "الموعد النهائي",
  ].filter(Boolean) as string[];
  const publishBlockedReason = create.isPending
    ? "جارٍ نشر الواجب…"
    : publishMissing.length > 0
      ? `لإتاحة النشر أكمل: ${publishMissing.join("، ")}.`
      : "";

  return (
    <PageShell
      title={branding.copy_texts.homework_title}
      description={isStaff ? branding.copy_texts.homework_staff_subtitle : role === "PARENT" ? branding.copy_texts.homework_parent_subtitle : branding.copy_texts.homework_student_subtitle}
      isLoading={rows.isLoading} isError={rows.isError} onRetry={() => rows.refetch()}
      actions={isStaff ? <Button onClick={scrollToCreate}>+ واجب جديد</Button> : undefined}
    >
      {err && <div className="mb-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{err}</div>}
      {isStaff && (
        <form id="homework-create" className="mb-4 grid scroll-mt-24 gap-3 rounded-xl border border-line bg-paper-elevated p-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
            <FormHint className="sm:col-span-full">{branding.copy_texts.homework_create_hint}</FormHint>
          <h2 className="font-bold sm:col-span-2 lg:col-span-3">إنشاء واجب جديد</h2>
          {noGroups && (
            <p className="rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm sm:col-span-2 lg:col-span-3">
              لا توجد مجموعات متاحة لك بعد، والواجب يُنشر لمجموعة.{" "}
              <Link href="/groups" className="font-semibold underline">إنشاء أو مراجعة المجموعات</Link>
              {" "}ثم ارجع هنا لإنشاء الواجب.
            </p>
          )}
          <Input id="homework-title" label="عنوان الواجب" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <Select label="المجموعة" required placeholder={groups.isLoading ? "جارٍ تحميل المجموعات..." : "اختر المجموعة"} value={f.group_id}
            onChange={(e) => setF({ ...f, group_id: e.target.value })}
            options={(groups.data?.results ?? []).map((g) => ({ value: g.id, label: g.name }))} />
          <Input label="الموعد النهائي" required type="datetime-local" value={f.due_at}
            onChange={(e) => setF({ ...f, due_at: e.target.value })} />
          <Input label="الدرجة الكاملة" required type="text" inputMode="decimal" value={localizeDigits(f.max_score)}
            onChange={(e) => setF({ ...f, max_score: toLatinDigits(e.target.value) })} />
          <Input label="التعليمات" value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })} />
          <div className="flex items-end gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={f.allow_late}
                onChange={(e) => setF({ ...f, allow_late: e.target.checked })} />
              قبول التسليم المتأخر
            </label>
            <Button
              type="submit"
              disabled={create.isPending || !f.title.trim() || !f.group_id || !f.due_at}
              title={publishBlockedReason || undefined}
            >
              + نشر الواجب
            </Button>
          </div>
          {publishBlockedReason && (
            <p className="text-xs text-ink-400 sm:col-span-2 lg:col-span-3" role="status">
              {publishBlockedReason}
            </p>
          )}
        </form>
      )}

      {(rows.data ?? []).length === 0 && (
        <EmptyState
          icon="📚"
          title="لا واجبات بعد"
          description={isStaff
            ? "لم تنشر أي واجب بعد. أنشئ أول واجب من النموذج بالأعلى وسيصل إشعار للطلاب وأولياء الأمور."
            : "ستظهر الواجبات هنا بعد نشرها لمجموعتك."}
          action={isStaff ? <Button onClick={scrollToCreate}>+ إنشاء أول واجب</Button> : undefined}
        />
      )}
      <div className="space-y-3">
        {(rows.data ?? []).map((h) => (
          <div key={h.id} className="rounded-xl border border-line bg-paper-elevated p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold">{h.title}</div>
                <div className="text-sm text-ink-500">
                  {h.group}{h.subject ? ` · ${h.subject}` : ""} · الموعد النهائي{" "}
                  {formatDateTime(h.due_at)} · الدرجة من {formatNumber(h.max_score)}
                  {HW_STATUS_LABEL[h.status] ? ` · ${HW_STATUS_LABEL[h.status]}` : ""}
                </div>
                {h.description && <p className="mt-1 text-sm">{h.description}</p>}
              </div>
              {isStaff && h.submission_counts && (
                <div className="text-sm text-ink-500">
                  سلّم {formatFraction(h.submission_counts.submitted, h.submission_counts.enrolled)} ·
                  صُحّح {formatNumber(h.submission_counts.graded)} · لم يسلّم {formatNumber(h.submission_counts.missing)}
                </div>
              )}
            </div>

            {role === "STUDENT" && (
              <div className="mt-3">
                {h.my_submission ? (
                  <div className="text-sm">
                    حالتك: <b>{subLabel(h.my_submission.status)}</b>
                    {h.my_submission.score !== null && <> · درجتك {formatFraction(h.my_submission.score, h.max_score)}</>}
                    {h.my_submission.feedback && <> · تعليق المعلم: {h.my_submission.feedback}</>}
                  </div>
                ) : <div className="text-sm text-ink-500">لم تسلّم بعد.</div>}
                {h.status === "PUBLISHED" && h.my_submission?.status !== "GRADED" && (
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <textarea className="min-h-20 flex-1 rounded-lg border border-line bg-paper p-2 text-sm"
                      placeholder="اكتب إجابتك هنا…"
                      value={answers[h.id] ?? h.my_submission?.text ?? ""}
                      onChange={(e) => setAnswers({ ...answers, [h.id]: e.target.value })} />
                    <Button onClick={() => submit.mutate(h)} disabled={submit.isPending || !(answers[h.id] ?? h.my_submission?.text ?? "").trim()}>
                      {h.my_submission ? "تحديث التسليم" : "تسليم"}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {role === "PARENT" && (
              <div className="mt-2 text-sm">
                {(h.children ?? []).filter((c) => !c.submitted).map((c) => (
                  <div key={c.student_id}>{c.student}: <b>لم يسلّم بعد</b></div>
                ))}
                {(h.children_submissions ?? []).map((s) => (
                    <div key={s.id}>
                      {s.student}: <b>{subLabel(s.status)}</b>
                      {s.score !== null && <> · الدرجة {formatFraction(s.score, h.max_score)}</>}
                      {s.feedback && <> · تعليق المعلم: {s.feedback}</>}
                    </div>
                  ))}
              </div>
            )}

            {isStaff && (
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setOpenId(openId === h.id ? "" : h.id)}>
                  {openId === h.id ? "إخفاء التسليمات" : "التسليمات والتصحيح"}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => close.mutate(h)}>
                  {h.status === "CLOSED" ? "إعادة فتح" : "إغلاق التسليم"}
                </Button>
                <Button size="sm" variant="danger" onClick={() => setDeleteTarget(h)}>
                  حذف الواجب
                </Button>
              </div>
            )}
            {isStaff && openId === h.id && detail.data && (
              <div className="mt-3 space-y-2">
                {(detail.data.students ?? []).map((row) => (
                  <div key={row.student_id} className="rounded-lg border border-line p-3 text-sm">
                    <b>{row.student}</b>{" "}
                    {row.submission ? (
                      <>
                        <span className="text-ink-500">
                          {subLabel(row.submission.status)} · {formatDateTime(row.submission.submitted_at)}
                        </span>
                        <p className="mt-1 whitespace-pre-wrap">{row.submission.text}</p>
                        {row.submission.attachment_url && (
                          <a className="mt-1 inline-block font-semibold underline" href={row.submission.attachment_url} target="_blank" rel="noreferrer">فتح رابط المرفق</a>
                        )}
                        <div className="mt-2 flex flex-wrap items-end gap-2">
                          <Input label={`الدرجة (من ${formatNumber(h.max_score)})`} type="text" inputMode="decimal"
                            value={localizeDigits(grades[row.submission.id]?.score ?? row.submission.score ?? "")}
                            onChange={(e) => setGrades({ ...grades, [row.submission!.id]: { score: toLatinDigits(e.target.value), feedback: grades[row.submission!.id]?.feedback ?? row.submission!.feedback } })} />
                          <Input label="تعليق" value={grades[row.submission.id]?.feedback ?? row.submission.feedback}
                            onChange={(e) => setGrades({ ...grades, [row.submission!.id]: { score: grades[row.submission!.id]?.score ?? row.submission!.score ?? "", feedback: e.target.value } })} />
                          <Button size="sm" disabled={grade.isPending}
                            onClick={() => grade.mutate({ hw: h.id, sub: row.submission!.id })}>
                            تصحيح
                          </Button>
                        </div>
                      </>
                    ) : <span className="text-danger">لم يسلّم</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={!!deleteTarget}
        title="حذف الواجب"
        description={
          deleteTarget
            ? (deleteTarget.submission_counts?.submitted ?? 0) > 0
              ? `الواجب "${deleteTarget.title}" له تسليمات مسجّلة (${formatNumber(deleteTarget.submission_counts?.submitted ?? 0)} تسليم)، لذا سيُؤرشف بدل الحذف النهائي حفاظًا على درجات الطلاب، وسيختفي من قوائم الطلاب وأولياء الأمور والمعلمين.`
              : `سيُحذف الواجب "${deleteTarget.title}" نهائيًا. إن وُجدت تسليمات مسجّلة سيُؤرشف بدلًا من ذلك حفاظًا على الدرجات.`
            : ""
        }
        confirmLabel={remove.isPending ? "جارٍ الحذف..." : "حذف / أرشفة"}
        cancelLabel="إلغاء"
        variant="danger"
        onConfirm={() => { if (deleteTarget) remove.mutate(deleteTarget); }}
        onCancel={() => setDeleteTarget(null)}
        isPending={remove.isPending}
      />
    </PageShell>
  );
}
