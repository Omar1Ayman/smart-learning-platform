"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, Spinner } from "@/components/ui/States";
import {
  demoStatusLabel,
  listDemoRequests,
  updateDemoRequestStatus,
} from "@/lib/api/platformAdmin";
import { toastError, toastSuccess } from "@/lib/utils/toast";
import type { DemoRequest, DemoRequestStatus } from "@/types";

const FILTERS: { key: "ALL" | DemoRequestStatus; label: string }[] = [
  { key: "NEW", label: "جديدة" },
  { key: "CONTACTED", label: "تم التواصل" },
  { key: "CONVERTED", label: "تم التحويل" },
  { key: "DECLINED", label: "مرفوضة" },
  { key: "ALL", label: "الكل" },
];

function planSummary(d: DemoRequest): string | null {
  if (!d.desired_plan_name) return null;
  const yearly = d.billing_cycle === "YEARLY";
  const price = yearly ? d.desired_price_yearly : d.desired_price_monthly;
  const priceText =
    price !== null && Number(price) > 0
      ? ` — ${Number(price).toLocaleString("ar-EG")} ${d.desired_currency}/${yearly ? "سنة" : "شهر"}`
      : price !== null
        ? " — مجانًا"
        : "";
  return `الباقة المطلوبة: ${d.desired_plan_name}${priceText}`;
}

export default function DemoRequestsPage() {
  const [filter, setFilter] = useState<"ALL" | DemoRequestStatus>("NEW");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const queryClient = useQueryClient();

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

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink">طلبات العرض</h1>
        <p className="mt-1 text-sm text-ink-400">
          الطلبات الواردة من صفحة /request-demo
          {data ? ` · ${data.count} طلب` : ""}
        </p>
      </div>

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
        <EmptyState title="لا توجد طلبات" description="لا توجد طلبات مطابقة." />
      )}

      {!isLoading && !isError && data && data.results.length > 0 && (
        <div className="flex flex-col gap-3">
          {data.results.map((d) => {
            const plan = planSummary(d);
            const convertible = d.status === "NEW" || d.status === "CONTACTED";
            return (
              <div key={d.id} className="card p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-bold text-ink">
                      {d.school_name}
                    </p>
                    <p className="mt-1 text-xs text-ink-400">
                      {d.contact_name} · {d.email} · {d.phone}
                      {d.num_students ? ` · ${d.num_students} طالب` : ""}
                      {` · ${new Date(d.created_at).toLocaleDateString("ar-EG")}`}
                    </p>
                    {plan && (
                      <p className="mt-1 text-sm font-medium text-ink-700">{plan}</p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full bg-ink-50 px-2.5 py-1 text-xs font-medium text-ink-700">
                    {demoStatusLabel(d.status)}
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
                    <Link href={`/platform/tenants/new?demo=${d.id}`}>
                      <Button>اعتماد وتحويل إلى مؤسسة</Button>
                    </Link>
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
                  {d.status === "CONVERTED" && d.converted_tenant_id && (
                    <Link href={`/platform/tenants/${d.converted_tenant_id}`}>
                      <Button variant="secondary">عرض المؤسسة</Button>
                    </Link>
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
                      سبب الرفض (اختياري)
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
                        disabled={statusMutation.isPending}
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
    </div>
  );
}
