"use client";
import { formatPercent, formatDate, formatNumber } from "@/lib/utils/numbers";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormHint } from "@/components/ui/FormHint";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PageShell } from "@/components/ui/PageShell";
import {
  apiMessage, cancelCharge, createCharge, feeSummary, listCharges, myFees, recordPayment, reminderDrafts, type FeeRow,
} from "@/lib/api/campus";
import { listGroups } from "@/lib/api/groups";
import { createInstallments, getInvoice } from "@/lib/api/phase2";
import { listMyChildren } from "@/lib/api/parent";
import { listUsers } from "@/lib/api/users";
import { useAuthStore } from "@/lib/auth/store";
import { toastSuccess, toastError } from "@/lib/utils/toast";
import { userDisplayName } from "@/lib/utils/identity";
import { currencyLabel, formatMoney } from "@/lib/utils/currency";
import { usePlatformBranding } from "@/lib/api/platformBranding";

const LABEL: Record<string, [string, string]> = {
  PAID: ["مدفوع", "bg-success/10 text-success"],
  PARTIAL: ["مدفوع جزئيًا", "bg-info/10 text-info"],
  UNPAID: ["غير مدفوع", "bg-ink-50 text-ink-700"],
  OVERDUE: ["متأخر", "bg-danger/10 text-danger"],
  CANCELLED: ["ملغاة", "bg-ink-100 text-ink-500 line-through"],
};

// Every amount carries the institution currency from the API
// (owner/admin change it in institution settings). Arabic-Indic digits
// + bidi isolation in formatMoney keep «٤٬٥٠٠ ج.م.» from reversing.
const money = (v: string | number, currency: string) => formatMoney(v, currency);
const METHOD_LABEL: Record<string, string> = {
  CASH: "نقدًا", BANK: "تحويل بنكي", OTHER: "أخرى",
};
const methodLabel = (m: string) => METHOD_LABEL[m] ?? "طريقة دفع أخرى";
const PAGE_SIZE = 20;

function Badge({ s }: { s: string }) {
  const [t, c] = LABEL[s] ?? ["حالة غير معروفة", "bg-ink-50 text-ink-700"];
  return <span className={`rounded-full px-2 py-0.5 text-xs ${c}`}>{t}</span>;
}

export default function FeesPage() {
  const { branding } = usePlatformBranding();
  const user = useAuthStore((s) => s.user);
  const isParent = user?.role === "PARENT";
  const isStudent = user?.role === "STUDENT";
  const readOnly = isParent || isStudent;
  const [child, setChild] = useState("");
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const [err, setErr] = useState("");
  const [f, setF] = useState(() => ({
    title: "", amount: "", discount_amount: "", discount_reason: "",
    group_id: "", student_id: "", target: "group",
    due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  }));
  const [pay, setPay] = useState<Record<string, string>>({});
  const [payMethod, setPayMethod] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [invoiceId, setInvoiceId] = useState("");
  const [inst, setInst] = useState(() => ({ count: "3", interval_days: "30", first_due: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) }));
  const invoice = useQuery({ queryKey: ["invoice", invoiceId], queryFn: () => getInvoice(invoiceId), enabled: !!invoiceId });
  const instM = useMutation({
    mutationFn: () => createInstallments(
      invoiceId, Number(inst.count), inst.first_due, Number(inst.interval_days),
    ),
    onSuccess: () => { setErr(""); toastSuccess("أُنشئ جدول التقسيط"); invoice.refetch(); },
    onError: (e) => { setErr(apiMessage(e, "تعذّر إنشاء التقسيط")); toastError(e, "تعذّر إنشاء التقسيط"); },
  });
  const rows = useQuery({
    queryKey: ["fees", user?.id, readOnly, filter, child, search.trim(), page],
    queryFn: () => {
      const params = {
        status: filter || undefined,
        q: search.trim() || undefined,
        page,
        page_size: PAGE_SIZE,
        student: child || undefined,
      };
      return readOnly ? myFees(params) : listCharges(params);
    },
    enabled: !!user,
  });
  const sum = useQuery({ queryKey: ["fee-sum"], queryFn: feeSummary, enabled: !!user && !readOnly });
  const [showDrafts, setShowDrafts] = useState(false);
  const drafts = useQuery({ queryKey: ["fee-drafts"], queryFn: reminderDrafts, enabled: !!user && !readOnly && showDrafts });
  const groups = useQuery({ queryKey: ["fee-groups"], queryFn: () => listGroups({ page_size: 200 }), enabled: !!user && !readOnly });
  const students = useQuery({ queryKey: ["fee-students"], queryFn: () => listUsers("STUDENT", { page_size: 200 }), enabled: !!user && !readOnly && f.target === "student" });
  const children = useQuery({ queryKey: ["parent", "children"], queryFn: listMyChildren, enabled: isParent });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["fees"] }); qc.invalidateQueries({ queryKey: ["fee-sum"] }); };
  const add = useMutation({
    mutationFn: () => createCharge({
      title: f.title.trim(), amount: f.amount, due_date: f.due_date,
      ...(f.discount_amount ? { discount_amount: f.discount_amount, discount_reason: f.discount_reason } : {}),
      ...(f.target === "student" ? { student_id: f.student_id } : { group_id: f.group_id }),
    }),
    onSuccess: (d) => { setErr(""); toastSuccess(d.created === 1 ? "سُجّلت المطالبة" : `سُجّلت ${d.created} مطالبة`); setF((v) => ({ ...v, title: "", amount: "", discount_amount: "", discount_reason: "" })); refresh(); },
    onError: (e) => { setErr(apiMessage(e, "تعذّر الإنشاء")); toastError(e, "تعذّر الإنشاء"); },
  });
  const payM = useMutation({
    mutationFn: (r: FeeRow) => recordPayment(r.id, pay[r.id], payMethod[r.id] ?? "CASH"),
    onSuccess: () => { setErr(""); toastSuccess("سُجّلت الدفعة"); setPay({}); refresh(); },
    onError: (e) => { setErr(apiMessage(e, "تعذّر تسجيل الدفعة")); toastError(e, "تعذّر تسجيل الدفعة"); },
  });
  const [cancelTarget, setCancelTarget] = useState<FeeRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [confirmPaidVoid, setConfirmPaidVoid] = useState(false);
  const cancelM = useMutation({
    mutationFn: () => cancelCharge(cancelTarget!.id, cancelReason.trim(), confirmPaidVoid),
    onSuccess: () => {
      setErr(""); toastSuccess("أُلغيت الفاتورة");
      setCancelTarget(null); setCancelReason(""); setConfirmPaidVoid(false);
      refresh(); qc.invalidateQueries({ queryKey: ["invoice"] });
    },
    onError: (e) => { setErr(apiMessage(e, "تعذّر إلغاء الفاتورة")); toastError(e, "تعذّر إلغاء الفاتورة"); },
  });
  // App-level Arabic validation: native browser messages (Latin digits,
  // browser language) must never be the first feedback on money fields.
  const validateCharge = (): string => {
    const amount = Number(f.amount);
    if (!f.amount || Number.isNaN(amount) || amount <= 0)
      return `المبلغ يجب أن يكون أكبر من ${formatNumber(0)}.`;
    const discount = f.discount_amount ? Number(f.discount_amount) : 0;
    if (Number.isNaN(discount) || discount < 0)
      return `الخصم لا يمكن أن يكون أقل من ${formatNumber(0)}.`;
    if (discount > amount) return "الخصم أكبر من مبلغ الرسوم.";
    if (discount > 0 && !f.discount_reason.trim()) return "اذكر سبب الخصم.";
    return "";
  };
  const submitPayment = (r: FeeRow) => {
    const amount = Number(pay[r.id]);
    if (!pay[r.id] || Number.isNaN(amount) || amount <= 0) {
      setErr(`مبلغ الدفعة يجب أن يكون أكبر من ${formatNumber(0)}.`); return;
    }
    if (amount > Number(r.remaining)) {
      setErr(`المبلغ أكبر من المتبقي (${money(r.remaining, r.currency)}).`); return;
    }
    setErr(""); payM.mutate(r);
  };

  const pageRows = useMemo(() => rows.data?.results ?? [], [rows.data]);
  const totalRows = rows.data?.count ?? 0;
  const totalPages = Math.max(1, rows.data?.pages ?? 1);
  const safePage = Math.min(page, totalPages);
  const pageCurrency = rows.data?.currency ?? sum.data?.currency ?? "";
  const contactEmail = user?.tenant?.contact_email ?? "";
  // Escape closes the invoice drawer.
  useEffect(() => {
    if (!invoiceId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setInvoiceId(""); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [invoiceId]);

  return (
    <PageShell
      title={isStudent ? branding.copy_texts.fees_student_title : branding.copy_texts.fees_title}
      description={isStudent ? branding.copy_texts.fees_student_subtitle : isParent ? branding.copy_texts.fees_parent_subtitle : branding.copy_texts.fees_admin_subtitle}
      isLoading={rows.isLoading}
      isError={rows.isError}
      onRetry={() => rows.refetch()}
    >
      {sum.data && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[["المطلوب", money(sum.data.billed, sum.data.currency)], ["المحصّل", money(sum.data.collected, sum.data.currency)], ["المتبقي", money(sum.data.outstanding, sum.data.currency)],
            ["نسبة التحصيل", sum.data.collection_rate === null ? "-" : `${formatPercent(sum.data.collection_rate)}`]].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line bg-paper-elevated p-3">
              <div className="text-xs text-ink-500">{k}</div>
              <div className="text-lg font-bold">{v}</div>
            </div>
          ))}
        </div>
      )}
      {sum.data && (sum.data.cancelled_count ?? 0) > 0 && (
        <p className="mb-3 text-xs text-ink-500">
          فواتير ملغاة (لا تدخل في الإجماليات): {formatNumber(sum.data.cancelled_count ?? 0)}
          {" · "}{money(sum.data.cancelled_amount ?? "0", sum.data.currency)}
        </p>
      )}
      {!readOnly && (
        <form
          noValidate
          className="mb-4 grid gap-3 rounded-xl border border-line bg-paper-elevated p-4 sm:grid-cols-2 lg:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault();
            const problem = validateCharge();
            if (problem) { setErr(problem); return; }
            setErr(""); add.mutate();
          }}
        >
            <FormHint className="sm:col-span-full">{branding.copy_texts.fees_create_hint}</FormHint>
          <Input label="البند" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <Input label={pageCurrency ? `المبلغ (${currencyLabel(pageCurrency)})` : "المبلغ"} type="number" min="0.01" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <Input label={pageCurrency ? `الخصم (${currencyLabel(pageCurrency)})` : "الخصم (اختياري)"} type="number" min="0" step="0.01" value={f.discount_amount} onChange={(e) => setF({ ...f, discount_amount: e.target.value })} />
          <Input label="سبب الخصم" value={f.discount_reason} onChange={(e) => setF({ ...f, discount_reason: e.target.value })} />
          <Input label="الاستحقاق" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
          <Select label="تُفرض على" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value, group_id: "", student_id: "" })}
            options={[{ value: "group", label: "كل طلاب مجموعة" }, { value: "student", label: "طالب واحد" }]} />
          {f.target === "group" ? (
            <Select label="المجموعة" required placeholder="اختر المجموعة" value={f.group_id} onChange={(e) => setF({ ...f, group_id: e.target.value })}
              options={(groups.data?.results ?? []).map((g) => ({ value: g.id, label: g.name }))} />
          ) : (
            <Select label="الطالب" required placeholder={students.isLoading ? "جارٍ التحميل..." : "اختر الطالب"} value={f.student_id} onChange={(e) => setF({ ...f, student_id: e.target.value })}
              options={(students.data?.results ?? []).map((st) => ({ value: st.id, label: userDisplayName(st) }))} />
          )}
          <div className="flex items-end">
            <Button type="submit" disabled={add.isPending || !f.title.trim() || !f.amount || !f.due_date || (f.target === "group" ? !f.group_id : !f.student_id)}>+ إنشاء</Button>
          </div>
        </form>
      )}
      {!readOnly && (
        <div className="mb-4">
          <Button variant="secondary" size="sm" onClick={() => setShowDrafts((v) => !v)}>
            {showDrafts ? "إخفاء مسودات التذكير" : "مسودات تذكير المتأخرات"}
          </Button>
          {showDrafts && drafts.data && (
            <div className="mt-2 space-y-2">
              <p className="text-xs text-ink-500">مسودات للنسخ فقط، لا يرسل النظام شيئًا.{drafts.data.students_without_parent > 0 && ` ${drafts.data.students_without_parent} طالب متأخر بلا ولي أمر مرتبط.`}</p>
              {drafts.data.drafts.length === 0 && <p className="text-sm text-ink-500">لا متأخرات.</p>}
              {drafts.data.drafts.map((d) => (
                <div key={d.parent_id} className="rounded-lg border border-line bg-paper-elevated p-3">
                  <div className="mb-1 flex items-center justify-between text-sm font-semibold">
                    <span>{d.parent}</span>
                    <Button size="sm" variant="ghost" onClick={() => navigator.clipboard?.writeText(d.message)}>نسخ</Button>
                  </div>
                  <pre className="whitespace-pre-wrap text-xs text-ink-700">{d.message}</pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {isParent && (children.data?.length ?? 0) > 1 && (
        <div className="mb-3 max-w-sm">
          <Select label="عرض رسوم" value={child} onChange={(e) => { setChild(e.target.value); setPage(1); }}
            options={[{ value: "", label: "كل الأبناء" },
              ...(children.data ?? []).map((c) => ({ value: c.id, label: userDisplayName(c) }))]} />
        </div>
      )}
      {err && <p className="mb-2 text-sm text-danger" role="alert">{err}</p>}
      {(
        <div className="mb-2 flex flex-wrap gap-2">
          {[["", "الكل"], ["OVERDUE", "متأخر"], ["PARTIAL", "جزئي"], ["UNPAID", "غير مدفوع"], ["PAID", "مدفوع"],
            ...(!readOnly ? [["CANCELLED", "ملغاة"]] : [])].map(([v, l]) => (
            <Button key={v} size="sm" variant={filter === v ? "primary" : "secondary"} onClick={() => { setFilter(v); setPage(1); }}>{l}</Button>
          ))}
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 sm:max-w-sm">
          <Input label="بحث" placeholder="ابحث باسم الطالب أو البند أو رقم الفاتورة..."
            value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <p className="pb-2 text-sm text-ink-500">
          عرض {formatNumber(pageRows.length)} من {formatNumber(totalRows)} مطالبة
        </p>
      </div>
      <ul className="space-y-3 md:hidden">
        {pageRows.map((r) => (
          <li key={r.id} className="notebook-card rounded-xl border border-line bg-paper-elevated p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-ink">{r.title}</p>
                <p className="text-sm text-ink-500">{r.student}{r.invoice_number ? ` · ${r.invoice_number}` : ""}</p>
                <Button size="sm" variant="secondary" onClick={() => setInvoiceId(r.id)}>
                  {readOnly ? "عرض الفاتورة وطريقة السداد" : "الفاتورة والأقساط"}
                </Button>
              </div>
              <Badge s={r.status} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
              <div className="rounded-lg bg-paper-muted p-2"><dt className="text-ink-500">المبلغ</dt><dd className="mt-1 font-bold text-ink">{money(r.net_amount ?? r.amount, r.currency)}</dd></div>
              <div className="rounded-lg bg-paper-muted p-2"><dt className="text-ink-500">المدفوع</dt><dd className="mt-1 font-bold text-ink">{money(r.paid, r.currency)}</dd></div>
              <div className="rounded-lg bg-paper-muted p-2"><dt className="text-ink-500">المتبقي</dt><dd className="mt-1 font-bold text-ink">{money(r.remaining, r.currency)}</dd></div>
              <div className="rounded-lg bg-paper-muted p-2"><dt className="text-ink-500">الاستحقاق</dt><dd className="mt-1 font-bold text-ink">{formatDate(r.due_date)}</dd></div>
            </dl>
            {!readOnly && r.status !== "PAID" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <input aria-label="مبلغ الدفعة" placeholder="مبلغ الدفعة" className="min-w-0 flex-1 rounded border border-line bg-transparent p-2" type="number" min="0.01" step="0.01"
                  value={pay[r.id] ?? ""} onChange={(e) => setPay({ ...pay, [r.id]: e.target.value })} />
                <select aria-label="طريقة الدفع" className="rounded border border-line bg-transparent p-2 text-sm"
                  value={payMethod[r.id] ?? "CASH"}
                  onChange={(e) => setPayMethod({ ...payMethod, [r.id]: e.target.value })}>
                  {Object.entries(METHOD_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <Button size="sm" disabled={!pay[r.id] || payM.isPending} onClick={() => submitPayment(r)}>تسجيل الدفعة</Button>
              </div>
            )}
            {!readOnly && r.status !== "CANCELLED" && (
              <Button size="sm" variant="ghost" className="mt-2 text-danger"
                onClick={() => { setCancelTarget(r); setCancelReason(""); setConfirmPaidVoid(false); }}>
                إلغاء الفاتورة
              </Button>
            )}
            {r.status === "CANCELLED" && r.cancel_reason && (
              <p className="mt-2 text-xs text-ink-500">سبب الإلغاء: {r.cancel_reason}</p>
            )}
          </li>
        ))}
        {totalRows === 0 && (
          <li className="p-4 text-ink-500">
            {search.trim() ? "لا توجد رسوم مطابقة لبحثك. جرّب كلمة أخرى أو امسح البحث." : "لا توجد رسوم."}
          </li>
        )}
      </ul>
      <div className="hidden overflow-x-auto rounded-xl border border-line md:block">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-paper-muted text-ink-600">
            <tr>
              <th className="p-2 text-start">الطالب</th><th className="p-2 text-start">البند</th>
              <th className="p-2 text-start">المبلغ المستحق</th><th className="p-2 text-start">المدفوع</th>
              <th className="p-2 text-start">المتبقي</th>
              <th className="p-2 text-start">الاستحقاق</th><th className="p-2 text-start">الحالة</th>
              {!readOnly && <th className="p-2 text-start">دفعة</th>}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="p-2">{r.student}</td>
                <td className="p-2">{r.title}{r.invoice_number ? <span className="block text-xs text-ink-500" dir="ltr">{r.invoice_number}</span> : null}
                  <Button size="sm" variant="ghost" onClick={() => setInvoiceId(r.id)}>
                    {readOnly ? "عرض الفاتورة وطريقة السداد" : "الفاتورة"}
                  </Button></td>
                <td className="p-2">{money(r.net_amount ?? r.amount, r.currency)}</td><td className="p-2">{money(r.paid, r.currency)}</td>
                <td className="p-2 font-semibold">{money(r.remaining, r.currency)}</td>
                <td className="p-2">{formatDate(r.due_date)}</td><td className="p-2"><Badge s={r.status} /></td>
                {!readOnly && (
                  <td className="p-2">
                    {r.status === "CANCELLED" ? (
                      <span className="text-xs text-ink-500">{r.cancel_reason || "ملغاة"}</span>
                    ) : (
                      <Button size="sm" variant="ghost" className="text-danger"
                        onClick={() => { setCancelTarget(r); setCancelReason(""); setConfirmPaidVoid(false); }}>
                        إلغاء
                      </Button>
                    )}
                    {r.status !== "PAID" && r.status !== "CANCELLED" && (
                      <div className="flex flex-wrap gap-1">
                        <input aria-label="مبلغ الدفعة" placeholder="المبلغ" className="w-24 rounded border border-line bg-transparent p-1" type="number" min="0.01" step="0.01"
                          value={pay[r.id] ?? ""} onChange={(e) => setPay({ ...pay, [r.id]: e.target.value })} />
                        <select aria-label="طريقة الدفع" className="rounded border border-line bg-transparent p-1 text-sm"
                          value={payMethod[r.id] ?? "CASH"}
                          onChange={(e) => setPayMethod({ ...payMethod, [r.id]: e.target.value })}>
                          {Object.entries(METHOD_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                        <Button size="sm" disabled={!pay[r.id] || payM.isPending} onClick={() => submitPayment(r)}>تسجيل</Button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {totalRows === 0 && (
          <p className="p-4 text-ink-500">
            {search.trim() ? "لا توجد رسوم مطابقة لبحثك. جرّب كلمة أخرى أو امسح البحث." : "لا توجد رسوم."}
          </p>
        )}
      </div>
      {totalPages > 1 && (
        <nav className="mt-4 flex flex-wrap items-center justify-center gap-3" aria-label="صفحات الرسوم">
          <Button size="sm" variant="secondary" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
            السابق
          </Button>
          <span className="text-sm text-ink-500">صفحة {formatNumber(safePage)} من {formatNumber(totalPages)} · {formatNumber(totalRows)} مطالبة</span>
          <Button size="sm" variant="secondary" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>
            التالي
          </Button>
        </nav>
      )}
      {invoiceId && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="فاتورة الرسوم">
          <style>{`@media print {
            body * { visibility: hidden !important; }
            #invoice-panel, #invoice-panel * { visibility: visible !important; }
            #invoice-panel { position: absolute !important; inset: 0 auto auto 0 !important;
              width: 100% !important; max-width: none !important; height: auto !important;
              overflow: visible !important; box-shadow: none !important; }
            .invoice-no-print { display: none !important; }
          }`}</style>
          <button aria-label="إغلاق الفاتورة" className="invoice-no-print absolute inset-0 h-full w-full bg-ink/50"
            onClick={() => setInvoiceId("")} />
          <section id="invoice-panel"
            className="absolute inset-y-0 end-0 flex h-full w-full max-w-lg flex-col overflow-y-auto bg-paper-elevated p-4 shadow-xl sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-bold">
                  {invoice.data ? `فاتورة ${invoice.data.invoice_number} — ${invoice.data.school}` : "الفاتورة"}
                </h2>
                {invoice.data && (
                  <p className="text-sm text-ink-500">
                    {invoice.data.student} · {invoice.data.title} · الاستحقاق{" "}
                    {formatDate(invoice.data.due_date)} ·{" "}
                    <Badge s={invoice.data.status} />
                  </p>
                )}
              </div>
              <div className="invoice-no-print flex gap-2">
                {invoice.data && (
                  <Button size="sm" variant="secondary" onClick={() => window.print()}>طباعة / حفظ PDF</Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setInvoiceId("")}>إغلاق ✕</Button>
              </div>
            </div>

            {invoice.isLoading && <p className="mt-6 text-sm text-ink-500">جارٍ تحميل الفاتورة...</p>}
            {invoice.isError && (
              <div className="mt-6 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
                تعذّر تحميل الفاتورة.
                <Button size="sm" variant="secondary" className="ms-2" onClick={() => invoice.refetch()}>
                  إعادة المحاولة
                </Button>
              </div>
            )}

            {invoice.data && (
              <>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                  {[["المبلغ", invoice.data.amount], ["الخصم", invoice.data.discount_amount],
                    ["المستحق", invoice.data.net_amount], ["المدفوع", invoice.data.paid],
                    ["المتبقي", invoice.data.remaining]].map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-paper-muted p-2">
                      <dt className="text-ink-500">{k}</dt><dd className="font-bold">{money(v, invoice.data.currency)}</dd>
                    </div>
                  ))}
                </dl>
                {invoice.data.status === "CANCELLED" && (
                  <p className="mt-3 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm">
                    هذه الفاتورة ملغاة ولا تستحق السداد.
                    {invoice.data.cancel_reason ? ` سبب الإلغاء: ${invoice.data.cancel_reason}` : ""}
                    {invoice.data.payments.length > 0
                      ? " الدفعات المسجلة عليها محفوظة في السجل لترتيب الرد أو احتسابها رصيدًا."
                      : ""}
                  </p>
                )}
                {invoice.data.discount_reason && (
                  <p className="mt-2 text-sm">سبب الخصم: {invoice.data.discount_reason}</p>
                )}
                {invoice.data.note && <p className="mt-2 text-sm">ملحوظة: {invoice.data.note}</p>}

                {readOnly && (
                  invoice.data.status === "CANCELLED" ? null : Number(invoice.data.remaining) > 0 ? (
                    <div className="invoice-no-print mt-4 rounded-xl border border-accent/50 bg-accent/10 p-3 text-sm">
                      <b>طريقة السداد:</b> {branding.copy_texts.fees_payment_hint}
                      <span className="mt-1 block">المبلغ المتبقي: <b>{money(invoice.data.remaining, invoice.data.currency)}</b> · رقم الفاتورة: <b dir="ltr">{invoice.data.invoice_number}</b></span>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link href="/messages"
                          className="inline-flex items-center rounded-lg bg-brand-violet px-3 py-2 text-sm font-medium text-white">
                          مراسلة المدرسة عبر المنصة
                        </Link>
                        {contactEmail && (
                          <a href={`mailto:${contactEmail}?subject=${encodeURIComponent(`استفسار عن فاتورة ${invoice.data.invoice_number}`)}`}
                            className="inline-flex items-center rounded-lg border border-line bg-paper-elevated px-3 py-2 text-sm font-medium text-ink">
                            مراسلة إدارة المدرسة بالبريد
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-4 rounded-xl border border-success/40 bg-success/10 p-3 text-sm">
                      هذه الفاتورة مدفوعة بالكامل. شكرًا لكم.
                    </p>
                  )
                )}

                {invoice.data.payments.length > 0 && (
                  <div className="mt-4 text-sm">
                    <b>إيصالات الدفع:</b>
                    <ul className="mt-1 space-y-1">
                      {invoice.data.payments.map((payRow) => (
                        <li key={payRow.id} className="rounded-lg bg-paper-muted p-2">
                          إيصال <span dir="ltr">{payRow.receipt_number}</span> · {money(payRow.amount, invoice.data.currency)} ·{" "}
                          {formatDate(payRow.paid_on)} · {methodLabel(payRow.method)}
                          {payRow.reference ? ` · مرجع: ${payRow.reference}` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {invoice.data.installments.length > 0 ? (
                  <div className="mt-4 text-sm">
                    <b>جدول التقسيط:</b>
                    <ul className="mt-1 space-y-1">
                      {invoice.data.installments.map((i) => (
                        <li key={i.id} className="rounded-lg bg-paper-muted p-2">
                          القسط {i.sequence}: {money(i.amount, invoice.data.currency)} — استحقاق{" "}
                          {formatDate(i.due_date)} — {LABEL[i.status]?.[0] ?? "غير معروف"}
                          {Number(i.remaining) > 0 ? ` (متبقي ${money(i.remaining, invoice.data.currency)})` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {!readOnly && invoice.data.status !== "CANCELLED" && Number(invoice.data.paid) === 0 && (
                  <div className="invoice-no-print mt-4 flex flex-wrap items-end gap-2">
                    <Input label="عدد الأقساط" type="number" min="2" max="24" value={inst.count}
                      onChange={(e) => setInst({ ...inst, count: e.target.value })} />
                    <Input label="كل كم يوم" type="number" min="1" max="366" value={inst.interval_days}
                      onChange={(e) => setInst({ ...inst, interval_days: e.target.value })} />
                    <Input label="استحقاق القسط الأول" type="date" value={inst.first_due}
                      onChange={(e) => setInst({ ...inst, first_due: e.target.value })} />
                    <Button size="sm" disabled={instM.isPending || !inst.first_due || Number(inst.count) < 2 || Number(inst.count) > 24 || Number(inst.interval_days) < 1 || Number(inst.interval_days) > 366} onClick={() => instM.mutate()}>
                      {invoice.data.installments.length ? "استبدال جدول التقسيط" : "تقسيط المستحق"}
                    </Button>
                    <p className="w-full text-xs text-ink-500">يُقسَّم المبلغ المستحق بالتساوي، ويُضاف فرق التقريب إلى القسط الأخير. لا يمكن تغيير الجدول بعد تسجيل أي دفعة.</p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="إلغاء فاتورة">
          <button aria-label="إغلاق" className="absolute inset-0 h-full w-full bg-ink/50"
            onClick={() => setCancelTarget(null)} />
          <section className="relative w-full max-w-md rounded-2xl bg-paper-elevated p-5 shadow-xl">
            <h2 className="font-bold">إلغاء فاتورة {cancelTarget.invoice_number}</h2>
            <p className="mt-2 text-sm leading-7 text-ink-600">
              {cancelTarget.student} · {cancelTarget.title} · المستحق{" "}
              {money(cancelTarget.net_amount ?? cancelTarget.amount, cancelTarget.currency)}
              {" · "}المدفوع {money(cancelTarget.paid, cancelTarget.currency)}.
              الإلغاء لا يحذف الفاتورة ولا دفعاتها من السجل، لكنها تخرج من
              المبالغ المستحقة ولا تظهر لولي الأمر.
            </p>
            {Number(cancelTarget.paid) > 0 && (
              <label className="mt-3 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm leading-7">
                <input type="checkbox" className="mt-1.5" checked={confirmPaidVoid}
                  onChange={(e) => setConfirmPaidVoid(e.target.checked)} />
                <span>
                  تنبيه: على هذه الفاتورة دفعات مسجلة بمبلغ{" "}
                  {money(cancelTarget.paid, cancelTarget.currency)}. إلغاؤها يعني
                  ردّ المبلغ لولي الأمر أو احتسابه رصيدًا للطالب خارج النظام،
                  وأؤكد أنني سأرتب ذلك.
                </span>
              </label>
            )}
            <div className="mt-3">
              <Input label="سبب الإلغاء" required value={cancelReason}
                placeholder="مثال: أُنشئت بالخطأ / بند مكرر"
                onChange={(e) => setCancelReason(e.target.value)} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="danger" disabled={
                cancelM.isPending || cancelReason.trim().length < 3
                || (Number(cancelTarget.paid) > 0 && !confirmPaidVoid)
              } onClick={() => cancelM.mutate()}>
                تأكيد إلغاء الفاتورة
              </Button>
              <Button variant="secondary" onClick={() => setCancelTarget(null)}>تراجع</Button>
            </div>
          </section>
        </div>
      )}
    </PageShell>
  );
}
