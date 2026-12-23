"use client";
import { formatDate, formatNumber } from "@/lib/utils/numbers";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PageShell } from "@/components/ui/PageShell";
import { apiMessage } from "@/lib/api/campus";
import {
  archiveAdmission,
  convertAdmission,
  listAdmissions,
  updateAdmission,
  type AdmissionRow,
  type ConvertedAdmission,
} from "@/lib/api/phase2";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { useAuthStore } from "@/lib/auth/store";
import { toastSuccess, toastError } from "@/lib/utils/toast";
import { statusLabelAr } from "@/lib/utils/enumLabels";

const STATUS: Record<string, string> = {
  NEW: "جديد",
  UNDER_REVIEW: "قيد المراجعة",
  NEEDS_INFO: "يحتاج استكمالًا",
  ACCEPTED: "مقبول",
  REJECTED: "مرفوض",
  WAITLIST: "قائمة انتظار",
  ARCHIVED: "مؤرشف",
};
const PAGE_SIZE = 20;

function AdmissionCard({
  admission,
  onConvert,
  busy,
}: {
  admission: AdmissionRow;
  onConvert: () => void;
  busy: boolean;
}) {
  const qc = useQueryClient();
  const { requestConfirm, confirmDialog } = useConfirmDialog();
  const [notes, setNotes] = useState(admission.admin_notes ?? "");
  const [error, setError] = useState("");
  // Optimistic status: the select shows the chosen value immediately and
  // stays disabled while saving, so a slow response can never bounce it
  // back to the old status and invite a second, wrong selection.
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const statusM = useMutation({
    mutationFn: (status: string) => updateAdmission(admission.id, { status }),
    onSuccess: () => {
      setError("");
      toastSuccess("حُدّثت حالة الطلب");
      qc.invalidateQueries({ queryKey: ["admissions"], refetchType: "all" });
    },
    onError: (e) => {
      setPendingStatus(null);
      setError(apiMessage(e, "تعذّر تحديث الحالة."));
      toastError(e, "تعذّر تحديث الحالة.");
    },
    onSettled: () => {
      // Keep the optimistic value until the refetch lands with the
      // server value; clearing here would flash the old status.
      setTimeout(() => setPendingStatus(null), 600);
    },
  });
  const archiveM = useMutation({
    mutationFn: () => archiveAdmission(admission.id),
    onSuccess: () => {
      setError("");
      toastSuccess("أُرشف الطلب");
      // Remove from every cached list immediately (except the ARCHIVED
      // filter view), then refetch — invalidation alone left the card
      // visible until reload.
      qc.setQueriesData({ queryKey: ["admissions"] }, (old: unknown) => {
        if (!old || typeof old !== "object") return old;
        const data = old as { results?: AdmissionRow[]; count?: number };
        if (!Array.isArray(data.results)) return old;
        const results = data.results.filter((r) => r.id !== admission.id);
        return { ...data, results, count: Math.max((data.count ?? results.length) - (data.results.length - results.length), 0) };
      });
      qc.invalidateQueries({ queryKey: ["admissions"], refetchType: "all" });
    },
    onError: (e) => { setError(apiMessage(e, "تعذّر أرشفة الطلب.")); toastError(e, "تعذّر أرشفة الطلب."); },
  });
  const shownStatus = pendingStatus ?? admission.status;
  const saveNotes = useMutation({
    mutationFn: () => updateAdmission(admission.id, { admin_notes: notes }),
    onSuccess: () => {
      setError("");
      toastSuccess("حُفظت ملاحظات الإدارة");
      qc.invalidateQueries({ queryKey: ["admissions"] });
    },
    onError: (e) => { setError(apiMessage(e, "تعذّر حفظ الملاحظات.")); toastError(e, "تعذّر حفظ الملاحظات."); },
  });
  const converted = Boolean(admission.converted_student_id);

  return (
    <article className="rounded-xl border border-line bg-paper-elevated p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 text-sm">
          <h2 className="text-base font-bold text-ink">{admission.student_name}</h2>
          <p className="mt-1 text-ink-500">
            ولي الأمر: {admission.guardian_name} ·{" "}
            <bdi dir="ltr">{admission.guardian_phone}</bdi>
            {admission.guardian_email ? (
              <> · <bdi dir="ltr">{admission.guardian_email}</bdi></>
            ) : null}
          </p>
          <p className="mt-1 text-ink-500">
            {admission.desired_grade ? `الصف المطلوب: ${admission.desired_grade}` : "الصف المطلوب: غير محدد"}
            {admission.desired_group ? ` · المجموعة: ${admission.desired_group}` : ""}
            {" · "}رقم المتابعة{" "}
            <span dir="ltr" className="font-mono">{admission.tracking_code}</span>
            {" · "}
            {formatDate(admission.created_at)}
          </p>
          {admission.notes && (
            <p className="mt-2 whitespace-pre-wrap leading-7 text-ink-700">
              ملاحظات ولي الأمر: {admission.notes}
            </p>
          )}
          <p className="mt-2">
            الحالة: <b>{statusLabelAr(shownStatus)}</b>
            {converted ? " · حُوّل إلى سجل طالب" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Select
            label="حالة الطلب"
            value={shownStatus}
            disabled={busy || converted || statusM.isPending || admission.status === "ARCHIVED"}
            onChange={(e) => {
              setPendingStatus(e.target.value);
              statusM.mutate(e.target.value);
            }}
            options={Object.entries(STATUS)
              .filter(([value]) => value !== "ARCHIVED")
              .map(([value, label]) => ({ value, label }))}
          />
          {statusM.isPending && (
            <span className="pb-2 text-xs text-ink-500">جارٍ حفظ الحالة…</span>
          )}
          {admission.status === "REJECTED" && !converted && (
            <Button
              size="sm"
              variant="ghost"
              className="text-danger"
              disabled={busy || archiveM.isPending}
              onClick={() =>
                requestConfirm({
                  title: `أرشفة طلب ${admission.student_name} المرفوض؟`,
                  description:
                    "سيختفي من القائمة ومن متابعة ولي الأمر، ويبقى محفوظًا في السجل.",
                  confirmLabel: "أرشفة الطلب",
                  onConfirm: () => archiveM.mutate(),
                })
              }
            >
              أرشفة الطلب
            </Button>
          )}
          {admission.status === "ACCEPTED" && !converted && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                requestConfirm({
                  title: `تحويل طلب ${admission.student_name} إلى سجل طالب وربط ولي أمره؟`,
                  description: "لن يمكن تغيير حالة الطلب بعد التحويل.",
                  confirmLabel: "تحويل إلى طالب",
                  variant: "default",
                  onConfirm: onConvert,
                })
              }
            >
              تحويل إلى طالب
            </Button>
          )}
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-700">
          ملاحظات داخلية للإدارة
          <textarea
            value={notes}
            maxLength={2000}
            rows={2}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="لا تظهر هذه الملاحظات لولي الأمر."
            className="rounded-lg border border-line bg-paper px-3 py-2 leading-7"
          />
        </label>
        <Button
          size="sm"
          variant="secondary"
          disabled={saveNotes.isPending || notes === (admission.admin_notes ?? "")}
          onClick={() => saveNotes.mutate()}
        >
          حفظ الملاحظات
        </Button>
      </div>
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
      {confirmDialog}
    </article>
  );
}

export default function AdmissionsPage() {
  const { branding } = usePlatformBranding();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [converted, setConverted] = useState<ConvertedAdmission | null>(null);
  const rows = useQuery({
    queryKey: ["admissions", user?.id, filter, search.trim(), page],
    queryFn: () => listAdmissions({
      status: filter || undefined,
      q: search.trim() || undefined,
      page,
      page_size: PAGE_SIZE,
    }),
    enabled: !!user,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admissions"] });
  const onErr = (e: unknown) => { setErr(apiMessage(e, "حدث خطأ.")); toastError(e, "حدث خطأ."); };
  const convert = useMutation({
    mutationFn: (id: string) => convertAdmission(id),
    onSuccess: (d) => {
      setErr("");
      setConverted(d);
      toastSuccess("حُوّل الطلب إلى سجل طالب");
      refresh();
    },
    onError: onErr,
  });
  const slug = user?.tenant?.slug;
  const applyPath = slug ? `/apply/${slug}` : "";
  const applyUrl = applyPath && typeof window !== "undefined"
    ? `${window.location.origin}${applyPath}`
    : applyPath;
  const totalPages = Math.max(1, rows.data?.pages ?? 1);
  const safePage = Math.min(page, totalPages);

  return (
    <PageShell
      title={branding.copy_texts.admissions_title}
      description={branding.copy_texts.admissions_subtitle}
      isLoading={rows.isLoading}
      isError={rows.isError}
      onRetry={() => rows.refetch()}
      isEmpty={(rows.data?.count ?? 0) === 0 && !search.trim() && !filter}
      emptyTitle={branding.copy_texts.admissions_empty_title}
      emptyDescription={branding.copy_texts.admissions_empty_text}
    >
      {err && (
        <div className="mb-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger" role="alert">
          {err}
        </div>
      )}
      {converted && (
        <div className="mb-4 rounded-xl border border-success/30 bg-success/10 p-4 text-sm leading-7">
          <b>اكتمل التحويل:</b> {converted.student_name} · كود الطالب{" "}
          <span dir="ltr" className="font-mono font-bold">{converted.student_code}</span>
          {converted.enrolled ? " · سُجّل في المجموعة المختارة" : " · لم يُسجَّل في مجموعة بعد"}
          {converted.parent_link_status === "created_and_linked" &&
            " · أُنشئ حساب ولي الأمر ورُبط بالطالب"}
          {converted.parent_link_status === "linked_existing" &&
            " · رُبط حساب ولي الأمر الموجود بالطالب"}
          {converted.parent_link_status === "manual_review" &&
            " · يحتاج ربط ولي الأمر إلى مراجعة يدوية لأن بيانات التواصل مرتبطة بحساب آخر"}
          <p className="text-ink-600">
            أرسل روابط تفعيل حسابي الطالب وولي الأمر من صفحتي إدارة الطلاب وأولياء الأمور قبل تسليم بيانات الدخول.
          </p>
        </div>
      )}
      {slug && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper-elevated p-3 text-sm">
          <span>
            رابط التقديم العام لمؤسستك:{" "}
            <bdi dir="ltr" className="font-mono">{applyUrl}</bdi>
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigator.clipboard?.writeText(applyUrl)}
          >
            نسخ الرابط
          </Button>
        </div>
      )}
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-end">
        <Input
          label="بحث"
          placeholder="ابحث باسم الطالب أو ولي الأمر أو الهاتف أو رقم المتابعة…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
        <Select
          label="تصفية بالحالة"
          value={filter}
          onChange={(e) => { setFilter(e.target.value); setPage(1); }}
          options={[
            { value: "", label: "كل الحالات" },
            ...Object.entries(STATUS).map(([value, label]) => ({ value, label })),
          ]}
        />
      </div>
      <p className="mb-3 text-sm text-ink-500">
        عرض {rows.data?.results.length ?? 0} من {formatNumber(rows.data?.count ?? 0)} طلب
      </p>
      <div className="space-y-3">
        {(rows.data?.results ?? []).map((a) => (
          <AdmissionCard
            key={`${a.id}:${a.admin_notes ?? ""}`}
            admission={a}
            busy={convert.isPending}
            onConvert={() => convert.mutate(a.id)}
          />
        ))}
        {(rows.data?.count ?? 0) === 0 && (search.trim() || filter) && (
          <p className="rounded-xl border border-line bg-paper-elevated p-4 text-ink-500">
            لا توجد طلبات مطابقة للبحث أو التصفية الحالية.
          </p>
        )}
      </div>
      {totalPages > 1 && (
        <nav className="mt-4 flex flex-wrap items-center justify-center gap-3" aria-label="صفحات طلبات الالتحاق">
          <Button size="sm" variant="secondary" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
            السابق
          </Button>
          <span className="text-sm text-ink-500">
            صفحة {formatNumber(safePage)} من {formatNumber(totalPages)} · {formatNumber(rows.data?.count ?? 0)} طلب
          </span>
          <Button size="sm" variant="secondary" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>
            التالي
          </Button>
        </nav>
      )}
    </PageShell>
  );
}
