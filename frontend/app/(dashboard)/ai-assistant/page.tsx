"use client";
import { formatNumber, formatDateTime } from "@/lib/utils/numbers";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormHint } from "@/components/ui/FormHint";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PageShell } from "@/components/ui/PageShell";
import { apiMessage } from "@/lib/api/campus";
import { aiEditDrafts, aiGenerate, aiHome, aiReview, type AIJob, type DraftQuestion } from "@/lib/api/phase2";
import { listQuestionBanks } from "@/lib/api/questions";
import { useAuthStore } from "@/lib/auth/store";
import { toastSuccess, toastWarning, toastError } from "@/lib/utils/toast";

const JOB_STATUS: Record<string, string> = {
  PENDING_REVIEW: "بانتظار مراجعتك", APPROVED: "أُرسل لبنك الأسئلة", REJECTED: "مرفوض",
};
const QTYPE_LABEL: Record<string, string> = {
  MCQ: "اختيار من متعدد", TRUE_FALSE: "صح / خطأ", SHORT_ANSWER: "إجابة قصيرة",
  ESSAY: "سؤال مقالي", FILL_BLANK: "إكمال الفراغ", MATCHING: "مطابقة",
};
const DIFFICULTY_LABEL: Record<string, string> = {
  EASY: "سهل", MEDIUM: "متوسط", HARD: "صعب",
};

export default function AIAssistantPage() {
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [f, setF] = useState({ source_title: "", source_text: "", count: "5", difficulty: "MEDIUM" });
  const [bankId, setBankId] = useState("");
  const [lastRun, setLastRun] = useState<{ requested: number; got: number } | null>(null);
  const [edits, setEdits] = useState<Record<string, DraftQuestion[]>>({});

  const home = useQuery({ queryKey: ["ai-assistant"], queryFn: aiHome, enabled: !!user });
  const banks = useQuery({
    queryKey: ["ai-banks"], queryFn: () => listQuestionBanks({ page_size: 100 }), enabled: !!user,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["ai-assistant"] });
  const onErr = (e: unknown) => { setErr(apiMessage(e, "حدث خطأ.")); toastError(e, "حدث خطأ."); };

  const generate = useMutation({
    mutationFn: () => aiGenerate({
      source_title: f.source_title, source_text: f.source_text,
      count: Number(f.count) || 5, difficulty: f.difficulty,
    }),
    onSuccess: (job) => {
      setErr("");
      const requested = Number(f.count) || 5;
      const got = job.draft_questions?.length ?? 0;
      setLastRun({ requested, got });
      if (got < requested) {
        toastWarning(`طلبت ${requested} أسئلة ووُلّد ${got} فقط — أضف جملًا كاملة من الدرس ثم ولّد المزيد.`);
      } else {
        toastSuccess(`وُلّدت ${got} مسودات أسئلة كما طلبت — راجعها قبل الاعتماد`);
      }
      refresh();
    },
    onError: onErr,
  });
  const saveEdits = useMutation({
    mutationFn: (job: AIJob) => aiEditDrafts(job.id, edits[job.id] ?? job.draft_questions),
    onSuccess: () => { setErr(""); toastSuccess("حُفظت تعديلاتك"); refresh(); },
    onError: onErr,
  });
  const review = useMutation({
    mutationFn: (v: { job: AIJob; action: "approve" | "reject" }) =>
      aiReview(v.job.id, v.action, bankId || undefined),
    onSuccess: (d) => {
      setErr("");
      toastSuccess(d.detail ?? "تمت المراجعة");
      refresh();
    },
    onError: onErr,
  });

  const draftsOf = (job: AIJob) => edits[job.id] ?? job.draft_questions;
  const setDraftText = (job: AIJob, idx: number, text: string) => {
    const next = draftsOf(job).map((d, i) => (i === idx ? { ...d, text } : d));
    setEdits({ ...edits, [job.id]: next });
  };
  const removeDraft = (job: AIJob, idx: number) =>
    setEdits({ ...edits, [job.id]: draftsOf(job).filter((_, i) => i !== idx) });

  return (
    <PageShell
      title="مساعد المعلم الذكي"
      description="ولّد مسودات أسئلة من نص درس تختاره، راجعها وعدّلها، ثم اعتمدها لبنك الأسئلة. لا يُنشر أي سؤال تلقائيًا."
      isLoading={home.isLoading} isError={home.isError} onRetry={() => home.refetch()}
    >
      {err && <div className="mb-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{err}</div>}
      {home.data && (
        <div className="mb-4 rounded-xl border border-accent/40 bg-accent/10 p-3 text-sm">
          {home.data.mode_label} · استخدمت المدرسة {home.data.used_this_month} من{" "}
          {home.data.monthly_limit} توليدة هذا الشهر.
        </div>
      )}
      <form className="mb-4 grid gap-3 rounded-xl border border-line bg-paper-elevated p-4 sm:grid-cols-2"
        onSubmit={(e) => { e.preventDefault(); generate.mutate(); }}>
            <FormHint className="sm:col-span-full">بعد التوليد ستظهر مسودات الأسئلة هنا لمراجعتها وتعديلها، ولن تصل إلى بنك الأسئلة إلا بعد اعتمادك، ولن تُنشر للطلاب تلقائيًا أبدًا.</FormHint>
        <Input label="عنوان الدرس" value={f.source_title}
          onChange={(e) => setF({ ...f, source_title: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="عدد الأسئلة" value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })}
            options={["3", "5", "8", "10"].map((v) => ({ value: v, label: v }))} />
          <Select label="الصعوبة" value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value })}
            options={[{ value: "EASY", label: "سهل" }, { value: "MEDIUM", label: "متوسط" }, { value: "HARD", label: "صعب" }]} />
        </div>
        <label className="text-sm sm:col-span-2">
          نص الدرس (الصقه هنا — لا تلصق بيانات شخصية لطلاب)
          <textarea className="mt-1 min-h-36 w-full rounded-lg border border-line bg-paper p-2 text-sm"
            value={f.source_text} onChange={(e) => setF({ ...f, source_text: e.target.value })}
            placeholder="الصق نص الدرس بجمل كاملة…" />
          <span className="mt-1 block text-xs text-ink-500">
            {formatNumber(f.source_text.trim().length)} / {formatNumber(120)} حرفًا كحد أدنى — كلما زادت الجمل الكاملة في النص، اقترب عدد الأسئلة المولّدة من العدد المطلوب.
          </span>
        </label>
        <div>
          <Button type="submit" disabled={generate.isPending || f.source_text.trim().length < 120}>
            {generate.isPending ? "جارٍ توليد المسودات..." : `توليد ${formatNumber(f.count)} مسودات أسئلة`}
          </Button>
        </div>
      </form>

      {lastRun && (
        <div className={`mb-4 rounded-xl border p-3 text-sm ${lastRun.got < lastRun.requested
          ? "border-accent/50 bg-accent/10" : "border-success/40 bg-success/10"}`} role="status">
          {lastRun.got < lastRun.requested ? (
            <>
              <b>طلبت {lastRun.requested} أسئلة ووُلّد {lastRun.got} فقط.</b>{" "}
              يحدث هذا عندما لا تكفي الجمل الكاملة في نص الدرس لاستخراج العدد المطلوب.
              راجع المسودات بالأسفل، وأضف فقرات أخرى من الدرس ثم ولّد دفعة جديدة لإكمال العدد —
              لن يُنشر أي سؤال دون مراجعتك واعتمادك.
            </>
          ) : (
            <><b>وُلّدت {lastRun.got} مسودات كما طلبت ({lastRun.requested}).</b> راجعها بالأسفل وعدّلها قبل الاعتماد.</>
          )}
        </div>
      )}
      <div className="mb-4 max-w-md">
        <Select label="بنك الأسئلة الذي تُرسل إليه الأسئلة المعتمدة" placeholder="اختر البنك"
          value={bankId} onChange={(e) => setBankId(e.target.value)}
          options={(banks.data?.results ?? []).map((b) => ({ value: b.id, label: b.name }))} />
      </div>

      <div className="space-y-4">
        {home.data && home.data.jobs.length === 0 && (
          <p className="rounded-xl border border-dashed border-line p-4 text-sm text-ink-500">
            لا توجد مسودات بعد. الصق نص درس بالأعلى وولّد أول دفعة أسئلة لمراجعتها.
          </p>
        )}
        {(home.data?.jobs ?? []).map((job) => (
          <div key={job.id} className="rounded-xl border border-line bg-paper-elevated p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <b>{job.source_title || "درس بدون عنوان"}</b>
              <span className="text-sm text-ink-500">
                {JOB_STATUS[job.status] ?? "حالة غير معروفة"} · عدد المسودات: {formatNumber(draftsOf(job).length)} · {formatDateTime(job.created_at)}
              </span>
            </div>
            <div className="mt-3 space-y-3">
              {draftsOf(job).map((d, i) => (
                <div key={i} className="rounded-lg border border-line p-3 text-sm">
                  <div className="mb-1 text-xs text-ink-500">
                    {QTYPE_LABEL[d.question_type] ?? "سؤال"} · الصعوبة: {DIFFICULTY_LABEL[d.difficulty] ?? "متوسط"}
                    {d.accepted_answers.length > 0 && <> · إجابات مقبولة: {d.accepted_answers.join("، ")}</>}
                  </div>
                  {job.status === "PENDING_REVIEW" ? (
                    <textarea className="min-h-16 w-full rounded-lg border border-line bg-paper p-2"
                      value={d.text} onChange={(e) => setDraftText(job, i, e.target.value)} />
                  ) : <p>{d.text}</p>}
                  {d.explanation && (
                    <p className="mt-1 text-xs text-ink-500">الشرح: {d.explanation}</p>
                  )}
                  {d.options.length > 0 && (
                    <ul className="mt-1 list-inside list-disc">
                      {d.options.map((o, j) => (
                        <li key={j} className={o.is_correct ? "font-bold text-success" : ""}>
                          {o.text}{o.is_correct ? " ✓" : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                  {job.status === "PENDING_REVIEW" && (
                    <Button size="sm" variant="secondary" onClick={() => removeDraft(job, i)}>
                      حذف هذا السؤال
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {job.status === "PENDING_REVIEW" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" disabled={saveEdits.isPending}
                  onClick={() => saveEdits.mutate(job)}>حفظ التعديلات</Button>
                <Button size="sm" disabled={review.isPending || !bankId}
                  onClick={() => review.mutate({ job, action: "approve" })}>
                  اعتماد وإرسال لبنك الأسئلة (بانتظار مراجعة الإدارة)
                </Button>
                <Button size="sm" variant="secondary" disabled={review.isPending}
                  onClick={() => review.mutate({ job, action: "reject" })}>رفض المسودة</Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </PageShell>
  );
}
