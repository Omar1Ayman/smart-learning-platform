"use client";
import { statusLabelAr } from "@/lib/utils/enumLabels";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { PageShell } from "@/components/ui/PageShell";
import { apiMessage } from "@/lib/api/campus";
import { convertAdmission, listAdmissions, updateAdmission } from "@/lib/api/phase2";
import { useAuthStore } from "@/lib/auth/store";
import { toastSuccess } from "@/lib/utils/toast";

const STATUS: Record<string, string> = {
  NEW: "جديد", UNDER_REVIEW: "قيد المراجعة", NEEDS_INFO: "يحتاج استكمالًا",
  ACCEPTED: "مقبول", REJECTED: "مرفوض", WAITLIST: "قائمة انتظار",
};

export default function AdmissionsPage() {
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("");
  const rows = useQuery({
    queryKey: ["admissions", filter], queryFn: () => listAdmissions(filter || undefined),
    enabled: !!user,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admissions"] });
  const onErr = (e: unknown) => setErr(apiMessage(e, "حدث خطأ."));
  const setStatus = useMutation({
    mutationFn: (v: { id: string; status: string }) => updateAdmission(v.id, { status: v.status }),
    onSuccess: () => { setErr(""); refresh(); }, onError: onErr,
  });
  const convert = useMutation({
    mutationFn: (id: string) => convertAdmission(id),
    onSuccess: (d) => {
      setErr("");
      toastSuccess(`حُوّل لطالب — كود الطالب ${d.student_code}${d.enrolled ? " وسُجّل في مجموعته" : ""}`);
      refresh();
    },
    onError: onErr,
  });
  const slug = user?.tenant?.slug;

  return (
    <PageShell
      title="طلبات الالتحاق"
      description="طلبات القبول الإلكتروني الواردة من صفحة مدرستك العامة. اقبل الطلب ثم حوّله لسجل طالب دون إعادة إدخال."
      isLoading={rows.isLoading} isError={rows.isError} onRetry={() => rows.refetch()}
      isEmpty={(rows.data ?? []).length === 0}
      emptyTitle="لا طلبات بعد"
      emptyDescription={slug ? `شارك رابط التقديم: /apply/${slug}` : "ستظهر الطلبات هنا."}
    >
      {err && <div className="mb-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{err}</div>}
      {slug && (
        <div className="mb-4 rounded-xl border border-line bg-paper-elevated p-3 text-sm">
          رابط التقديم العام لمدرستك:{" "}
          <span dir="ltr" className="font-mono">/apply/{slug}</span>
        </div>
      )}
      <div className="mb-4 max-w-xs">
        <Select label="تصفية بالحالة" value={filter} onChange={(e) => setFilter(e.target.value)}
          options={[{ value: "", label: "كل الحالات" },
            ...Object.entries(STATUS).map(([value, label]) => ({ value, label }))]} />
      </div>
      <div className="space-y-3">
        {(rows.data ?? []).map((a) => (
          <div key={a.id} className="rounded-xl border border-line bg-paper-elevated p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="text-sm">
                <div className="text-base font-bold">{a.student_name}</div>
                <div className="text-ink-500">
                  ولي الأمر: {a.guardian_name} · <span dir="ltr">{a.guardian_phone}</span>
                  {a.guardian_email ? ` · ${a.guardian_email}` : ""}
                </div>
                <div className="text-ink-500">
                  {a.desired_grade ? `الصف: ${a.desired_grade} ` : ""}
                  {a.desired_group ? `· المجموعة: ${a.desired_group} ` : ""}
                  · رقم المتابعة <span dir="ltr" className="font-mono">{a.tracking_code}</span>
                  {" "}· {new Date(a.created_at).toLocaleDateString("ar-EG")}
                </div>
                {a.notes && <p className="mt-1">{a.notes}</p>}
                <div className="mt-1">الحالة: <b>{statusLabelAr(a.status)}</b>
                  {a.converted_student_id ? " · حُوّل لطالب ✓" : ""}</div>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <Select label="الحالة" value={a.status}
                  onChange={(e) => setStatus.mutate({ id: a.id, status: e.target.value })}
                  options={Object.entries(STATUS).map(([value, label]) => ({ value, label }))} />
                {a.status === "ACCEPTED" && !a.converted_student_id && (
                  <Button size="sm" disabled={convert.isPending} onClick={() => convert.mutate(a.id)}>
                    تحويل لطالب
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </PageShell>
  );
}
