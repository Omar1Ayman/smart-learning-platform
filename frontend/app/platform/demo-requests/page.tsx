"use client";
import { formatNumber, formatDate } from "@/lib/utils/numbers";

import { usePlatformBranding } from "@/lib/api/platformBranding";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney } from "@/lib/utils/currency";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState, ErrorState, Spinner } from "@/components/ui/States";
import {
  archiveDemoRequest,
  demoStatusLabel,
  listDemoRequests,
  updateDemoRequestStatus,
} from "@/lib/api/platformAdmin";
import { toastError, toastSuccess } from "@/lib/utils/toast";
import { useNewDemoRequestsCount } from "@/components/platform/useNewDemoRequests";
import type { DemoRequest, DemoRequestStatus } from "@/types";

const FILTERS: { key: "ALL" | DemoRequestStatus; label: string }[] = [
  { key: "NEW", label: "جديدة" },
  { key: "CONTACTED", label: "تم التواصل" },
  { key: "CONVERTED", label: "تم التحويل" },
  { key: "DECLINED", label: "مرفوضة" },
  { key: "ARCHIVED", label: "مؤرشفة" },
  { key: "ALL", label: "الكل" },
];

function planSummary(d: DemoRequest): string | null {
  if (!d.desired_plan_name) return null;
  const yearly = d.billing_cycle === "YEARLY";
  const price = yearly ? d.desired_price_yearly : d.desired_price_monthly;
  const priceText =
    price !== null && Number(price) > 0
      ? ` — ${formatMoney(price, d.desired_currency)}/${yearly ? "سنة" : "شهر"}`
      : price !== null
        ? ""
        : "";
  return `الباقة المطلوبة: ${d.desired_plan_name}${priceText}`;
}

export default function DemoRequestsPage() {
  const { branding } = usePlatformBranding();
  const [filter, setFilter] = useState<"ALL" | DemoRequestStatus>("NEW");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const queryClient = useQueryClient();
  const { requestConfirm, confirmDialog } = useConfirmDialog();
  const newCount = useNewDemoRequestsCount();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["platform-demo-requests", filter, search, page],
    queryFn: () =>
      listDemoRequests({
        status: filter === "ALL" ? undefined : filter,
        search: search || undefined,
        page,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
      decline_reason,
    }: {
      id: string;
      status: DemoRequestStatus;
      decline_reason?: string;
    }) => updateDemoRequestStatus(id, status, { decline_reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-demo-requests"] });
      queryClient.invalidateQueries({ queryKey: ["platform-metrics"] });
      setDecliningId(null);
      setDeclineReason("");
      toastSuccess("تم تحديث حالة الطلب");
    },
    onError: (err) => toastError(err, "تعذّر تحديث الطلب."),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => archiveDemoRequest(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-demo-requests"] });
      queryClient.invalidateQueries({ queryKey: ["platform-metrics"] });
      toastSuccess("أُرشف الطلب");
    },
    onError: (err) => toastError(err, "تعذّر أرشفة الطلب."),
  });

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-ink">
          {branding.copy_texts.platform_demo_title}
          {newCount > 0 && (
            <span className="grid h-6 min-w-6 place-items-center rounded-full bg-danger px-1.5 text-xs font-bold text-white">
              {newCount > 99 ? "99+" : newCount}
            </span>
          )}
        </h1>
        <p className="mt-1 text-sm leading-6 text-ink-400">
          كل طلب يُرسل من صفحة «اطلب عرضًا توضيحيًا» العامة يصل إلى هنا مباشرة.
          هذا صندوقك أنت كصاحب منصة فقط — مالك أي مدرسة لا يرى هذه الطلبات، ولا
          يُنشأ للطالب حساب إلا بعد اعتمادك وتحويله إلى مؤسسة.
          {data ? ` · ${formatNumber(data.count)} طلب في هذا العرض` : ""}
        </p>
      </div>

      {newCount > 0 && filter !== "NEW" && (
        <button
          type="button"
          onClick={() => {
            setFilter("NEW");
            setPage(1);
          }}
          className="flex items-center gap-3 rounded-xl border border-danger/30 bg-danger/5 p-4 text-start transition-colors hover:bg-danger/10"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-danger text-sm font-bold text-white">
            {newCount > 99 ? "99+" : newCount}
          </span>
          <span className="text-sm font-bold text-ink">
            لديك {newCount} طلب جديد لم يُراجع بعد — اضغط لعرضها أولًا
          </span>
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => {
              setFilter(f.key);
              setPage(1);
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              filter === f.key
                ? "bg-ink text-white dark:bg-accent dark:text-[#111827]"
                : "bg-ink-50 text-ink-700 hover:bg-ink-100"
            }`}
          >
            {f.label}
            {f.key === "NEW" && newCount > 0 && (
              <span className="ms-1.5 inline-grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                {newCount > 99 ? "99+" : newCount}
              </span>
            )}
          </button>
        ))}
        <input
          type="search"
          placeholder="بحث بالمؤسسة أو الاسم أو البريد أو الهاتف..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="ms-auto rounded-lg border border-line px-3 py-1.5 text-sm outline-none focus:border-ink"
        />
      </div>

      {isLoading && <Spinner />}
      {isError && <ErrorState message="تعذّر تحميل الطلبات." />}
      {!isLoading && !isError && data?.results.length === 0 && (
        <EmptyState
          title={filter === "NEW" && !search ? "لا توجد طلبات جديدة" : "لا توجد طلبات"}
          description={
            filter === "NEW" && !search
              ? "لا توجد طلبات جديدة بانتظار المراجعة. أي طلب جديد من صفحة طلب العرض العامة سيظهر هنا فورًا مع شارة تنبيه في القائمة."
              : "لا توجد طلبات مطابقة للفلتر أو البحث الحالي."
          }
        />
      )}

      {!isLoading && !isError && data && data.results.length > 0 && (
        <div className="flex flex-col gap-3">
          {data.results.map((d) => {
            const plan = planSummary(d);
            const convertible = d.status === "NEW" || d.status === "CONTACTED";
            return (
              <div
                key={d.id}
                className={`card p-5 ${d.status === "NEW" ? "border-danger/40 ring-1 ring-danger/20" : ""}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-bold text-ink">
                      {d.school_name}
                    </p>
                    <p className="mt-1 text-xs text-ink-400">
                      {d.contact_name} · {d.email} · {d.phone}
                      {d.num_students ? ` · ${formatNumber(d.num_students)} طالب` : ""}
                      {` · ${formatDate(d.created_at)}`}
                    </p>
                    {plan && (
                      <p className="mt-1 text-sm font-medium text-ink-700">{plan}</p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                      d.status === "NEW"
                        ? "bg-danger text-white"
                        : "bg-ink-50 font-medium text-ink-700"
                    }`}
                  >
                    {d.status === "NEW" ? "● جديد — لم يُراجع" : demoStatusLabel(d.status)}
                  </span>
                </div>

                {d.message && (
                  <p className="mt-3 rounded-lg bg-ink-50/50 p-3 text-sm text-ink-700">
                    {d.message}
                  </p>
                )}
                {d.status === "DECLINED" && d.decline_reason && (
                  <p className="mt-3 rounded-lg bg-danger/5 p-3 text-sm text-danger">
                    سبب الرفض: {d.decline_reason}
                  </p>
                )}
                {d.notes && (
                  <p className="mt-3 text-sm text-ink-400">ملاحظات: {d.notes}</p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {convertible && (
                    <ButtonLink href={`/platform/tenants/new?demo=${d.id}`}>اعتماد وتحويل إلى مؤسسة</ButtonLink>
                  )}
                  {d.status === "NEW" && (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        statusMutation.mutate({ id: d.id, status: "CONTACTED" })
                      }
                    >
                      تم التواصل
                    </Button>
                  )}
                  {convertible && decliningId !== d.id && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setDecliningId(d.id);
                        setDeclineReason("");
                      }}
                    >
                      رفض
                    </Button>
                  )}
                  {d.status === "DECLINED" && (
                    <Button
                      variant="ghost"
                      className="text-danger"
                      disabled={archiveMutation.isPending}
                      onClick={() =>
                        requestConfirm({
                          title: `أرشفة طلب ${d.school_name} المرفوض؟`,
                          description:
                            "سيختفي من القائمة ويبقى محفوظًا في السجل.",
                          confirmLabel: "أرشفة الطلب",
                          onConfirm: () => archiveMutation.mutate(d.id),
                        })
                      }
                    >
                      أرشفة الطلب
                    </Button>
                  )}
                  {d.status === "CONVERTED" && d.converted_tenant_id && (
                    <ButtonLink href={`/platform/tenants/${d.converted_tenant_id}`} variant="secondary">عرض المؤسسة</ButtonLink>
                  )}
                  <a
                    href={`mailto:${d.email}`}
                    className="inline-flex items-center rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-ink-50"
                  >
                    مراسلة
                  </a>
                </div>

                {decliningId === d.id && (
                  <div className="mt-3 flex flex-col gap-2 rounded-lg border border-line p-3">
                    <label className="text-sm font-medium text-ink-700">
                      سبب الرفض (مطلوب لتوثيق القرار)
                    </label>
                    <textarea
                      rows={2}
                      value={declineReason}
                      onChange={(e) => setDeclineReason(e.target.value)}
                      placeholder="مثال: خارج النطاق الحالي / لم يرد على التواصل..."
                      className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink"
                    />
                    <div className="flex gap-2">
                      <Button
                        disabled={statusMutation.isPending || !declineReason.trim()}
                        onClick={() =>
                          statusMutation.mutate({
                            id: d.id,
                            status: "DECLINED",
                            decline_reason: declineReason,
                          })
                        }
                      >
                        تأكيد الرفض
                      </Button>
                      <Button variant="ghost" onClick={() => setDecliningId(null)}>
                        إلغاء
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {data && (data.next || data.previous) && (
        <div className="flex items-center justify-between">
          <Button
            variant="secondary"
            disabled={!data.previous}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            السابق
          </Button>
          <span className="text-sm text-ink-400">صفحة {page}</span>
          <Button
            variant="secondary"
            disabled={!data.next}
            onClick={() => setPage((p) => p + 1)}
          >
            التالي
          </Button>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
