"use client";
import { formatDate } from "@/lib/utils/numbers";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { use, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState, Spinner } from "@/components/ui/States";
import {
  getPlatformTenant,
  platformStatusLabel,
  platformStatusStyle,
  resetOwnerPassword,
  updateTenantStatus,
} from "@/lib/api/platformAdmin";
import { toastError, toastSuccess } from "@/lib/utils/toast";
import { userContactLabel } from "@/lib/utils/identity";
import type { PlatformTenantStatus } from "@/types";

const STATUS_OPTIONS: PlatformTenantStatus[] = [
  "PENDING",
  "SUSPENDED",
  "CHURNED",
];
const ROLE_LABELS: Record<string, string> = {
  OWNER: "مالك المؤسسة",
  ADMIN: "مسؤول",
  TEACHER: "معلم",
  STUDENT: "طالب",
  PARENT: "ولي أمر",
};

export default function TenantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const [newStatus, setNewStatus] = useState<PlatformTenantStatus | "">("");
  const [notesDraft, setNotesDraft] = useState<{ tenantId: string; value: string } | null>(null);
  const [newPassword, setNewPassword] = useState<string>("");
  const { requestConfirm, confirmDialog } = useConfirmDialog();

  const { data: tenant, isLoading, isError } = useQuery({
    queryKey: ["platform-tenant", id],
    queryFn: () => getPlatformTenant(id),
  });

  const internalNotes =
    notesDraft?.tenantId === id ? notesDraft.value : tenant?.internal_notes ?? "";
  const setInternalNotes = (value: string) =>
    setNotesDraft({ tenantId: id, value });

  const statusMutation = useMutation({
    mutationFn: (s: PlatformTenantStatus) =>
      updateTenantStatus(id, s, internalNotes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-tenant", id] });
      queryClient.invalidateQueries({ queryKey: ["platform-tenants"] });
      queryClient.invalidateQueries({ queryKey: ["platform-metrics"] });
      toastSuccess("تم تحديث الحالة");
      setNewStatus("");
    },
    onError: (err) => toastError(err, "تعذّر تحديث الحالة."),
  });

  const passwordMutation = useMutation({
    mutationFn: () => resetOwnerPassword(id, newPassword),
    onSuccess: () => {
      toastSuccess("تمت إعادة تعيين كلمة المرور وإلغاء جلسات المالك السابقة");
      setNewPassword("");
    },
    onError: (err) => toastError(err, "تعذّرت إعادة التعيين."),
  });

  if (isLoading) return <Spinner />;
  if (isError || !tenant) return <ErrorState message="تعذّر تحميل المؤسسة." />;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/platform/tenants"
            className="text-sm text-ink-400 hover:text-ink"
          >
            → المؤسسات
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink">
            {tenant.name}
          </h1>
          <div className="mt-2 flex items-center gap-3 text-xs text-ink-400">
            <span className="font-mono">{tenant.slug}</span>
            <span
              className={`rounded-full px-2 py-0.5 font-medium ${platformStatusStyle(tenant.status)}`}
            >
              {platformStatusLabel(tenant.status)}
            </span>
          </div>
        </div>
      </div>

      {/* Info card */}
      <div className="card p-5">
        <h2 className="mb-3 font-display text-base font-bold text-ink">
          معلومات المؤسسة
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-400">تاريخ الإنشاء</dt>
            <dd className="mt-0.5 text-sm text-ink">
              {formatDate(tenant.created_at, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Riyadh" })}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-400">عدد المستخدمين</dt>
            <dd className="mt-0.5 text-sm text-ink">{tenant.users_total ?? tenant.users.length}</dd>
          </div>
          {tenant.trial_ends_at && (
            <div>
              <dt className="text-xs text-ink-400">انتهاء الفترة التجريبية</dt>
              <dd className="mt-0.5 text-sm text-ink">
                {formatDate(tenant.trial_ends_at, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Riyadh" })}
              </dd>
            </div>
          )}
          {tenant.contact_email && (
            <div>
              <dt className="text-xs text-ink-400">بريد التواصل</dt>
              <dd className="mt-0.5 text-sm text-ink">{tenant.contact_email}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Status management */}
      <div className="card p-5">
        <h2 className="mb-3 font-display text-base font-bold text-ink">
          إدارة الحالة
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-ink-400">الحالة الجديدة</label>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as PlatformTenantStatus)}
              className="min-w-[150px] rounded-lg border border-line bg-paper-elevated px-3 py-2 text-sm"
            >
              <option value="">اختر...</option>
              {STATUS_OPTIONS.filter((s) => s !== tenant.status).map((s) => (
                <option key={s} value={s}>
                  {platformStatusLabel(s)}
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="secondary"
            disabled={!newStatus || statusMutation.isPending}
            onClick={() => {
              if (!newStatus) return;
              const targetStatus = newStatus;
              requestConfirm({
                title: `تأكيد تغيير حالة المؤسسة إلى «${platformStatusLabel(targetStatus)}»؟`,
                confirmLabel: "تحديث الحالة",
                onConfirm: () => statusMutation.mutate(targetStatus),
              });
            }}
          >
            {statusMutation.isPending ? "..." : "تحديث الحالة"}
          </Button>
        </div>
        <p className="mt-3 text-xs leading-6 text-ink-400">
          التفعيل وبدء الفترة التجريبية يتم من <Link href="/platform/billing" className="font-bold text-brand-violet hover:underline">صفحة الباقات والاشتراكات</Link> حتى تتزامن الباقة والمدة مع الحالة. من هنا يمكنك الإيقاف أو الإلغاء أو إعادة المؤسسة إلى الانتظار.
        </p>

        <div className="mt-4 flex flex-col gap-1.5">
          <label className="text-xs text-ink-400">ملاحظات داخلية</label>
          <textarea
            rows={3}
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
            placeholder="ملاحظات للمراجعة الداخلية"
            className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink"
          />
        </div>
      </div>

      {/* Owner password reset */}
      <div className="card p-5">
        <h2 className="mb-3 font-display text-base font-bold text-ink">
          إعادة تعيين كلمة مرور المالك
        </h2>
        <p className="mb-3 text-xs text-ink-400">
          استخدم هذا فقط عند طلب المالك الدعم. سيتم إلغاء كل جلساته السابقة فورًا، ولن يتم إبلاغه تلقائيًا.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-1 flex-col gap-1.5">
            <label className="text-xs text-ink-400">كلمة المرور الجديدة</label>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="10 أحرف على الأقل"
              className="w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink"
            />
          </div>
          <Button
            variant="secondary"
            disabled={newPassword.length < 10 || passwordMutation.isPending}
            onClick={() =>
              requestConfirm({
                title: "تأكيد إعادة تعيين كلمة مرور مالك المؤسسة؟",
                description: "ستُلغى جلساته السابقة وسيحتاج إلى تسجيل الدخول بكلمة المرور الجديدة.",
                confirmLabel: "إعادة تعيين",
                onConfirm: () => passwordMutation.mutate(),
              })
            }
          >
            {passwordMutation.isPending ? "..." : "إعادة تعيين"}
          </Button>
        </div>
      </div>

      {/* Users list */}
      <div className="card p-5">
        <h2 className="mb-3 font-display text-base font-bold text-ink">
          المستخدمون ({tenant.users_total ?? tenant.users.length})
        </h2>
        {tenant.users_truncated && (
          <p className="mb-3 rounded-xl bg-accent/10 px-3 py-2 text-xs text-ink-700">
            تُعرض أول 100 حساب فقط من أصل {tenant.users_total}. استخدم صفحة مستخدمي المنصة للبحث في كل الحسابات.
          </p>
        )}
        <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="border-b border-line bg-ink-50 text-start text-ink-700">
            <tr>
              <th className="px-3 py-2 text-start font-medium">الجوال / الكود / البريد</th>
              <th className="px-3 py-2 text-start font-medium">الدور</th>
              <th className="px-3 py-2 text-start font-medium">الاسم</th>
              <th className="px-3 py-2 text-start font-medium">نشط</th>
            </tr>
          </thead>
          <tbody>
            {tenant.users.map((u) => (
              <tr key={u.id} className="border-b border-line last:border-0">
                <td className="px-3 py-2 text-ink" dir="ltr">{userContactLabel(u)}</td>
                <td className="px-3 py-2 text-ink-400">{ROLE_LABELS[u.role] ?? u.role}</td>
                <td className="px-3 py-2 text-ink-400">
                  {[u.first_name, u.last_name].filter(Boolean).join(" ") || "—"}
                </td>
                <td className="px-3 py-2">
                  {u.is_active ? (
                    <span className="text-success">نشط</span>
                  ) : (
                    <span className="text-ink-400">موقوف</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}