"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PageShell } from "@/components/ui/PageShell";
import {
  apiMessage, createCharge, feeSummary, listCharges, myFees, recordPayment, reminderDrafts, type FeeRow,
} from "@/lib/api/campus";
import { listGroups } from "@/lib/api/groups";
import { createInstallments, getInvoice } from "@/lib/api/phase2";
import { listMyChildren } from "@/lib/api/parent";
import { listUsers } from "@/lib/api/users";
import { useAuthStore } from "@/lib/auth/store";
import { toastSuccess } from "@/lib/utils/toast";
import { userDisplayName } from "@/lib/utils/identity";

const LABEL: Record<string, [string, string]> = {
  PAID: ["مدفوع", "bg-success/10 text-success"],
  PARTIAL: ["مدفوع جزئيًا", "bg-info/10 text-info"],
  UNPAID: ["غير مدفوع", "bg-ink-50 text-ink-700"],
  OVERDUE: ["متأخر", "bg-danger/10 text-danger"],
};

const money = (v: string | number) => Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Badge({ s }: { s: string }) {
  const [t, c] = LABEL[s] ?? [s, ""];
  return <span className={`rounded-full px-2 py-0.5 text-xs ${c}`}>{t}</span>;
}

export default function FeesPage() {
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
  const [invoiceId, setInvoiceId] = useState("");
  const [inst, setInst] = useState({ count: "3", interval_days: "30" });
  const invoice = useQuery({ queryKey: ["invoice", invoiceId], queryFn: () => getInvoice(invoiceId), enabled: !!invoiceId });
  const instM = useMutation({
    mutationFn: () => createInstallments(invoiceId, Number(inst.count) || 3,
      new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), Number(inst.interval_days) || 30),
    onSuccess: () => { setErr(""); toastSuccess("أُنشئ جدول التقسيط"); invoice.refetch(); },
    onError: (e) => setErr(apiMessage(e, "تعذّر إنشاء التقسيط")),
  });
  const rows = useQuery({
    queryKey: ["fees", readOnly, filter, child],
    queryFn: () => (readOnly ? myFees(child || undefined) : listCharges(filter || undefined)),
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
    onSuccess: (d) => { setErr(""); toastSuccess(`أُنشئت ${d.created} رسوم`); refresh(); },
    onError: (e) => setErr(apiMessage(e, "تعذّر الإنشاء")),
  });
  const payM = useMutation({
    mutationFn: (r: FeeRow) => recordPayment(r.id, pay[r.id], "CASH"),
    onSuccess: () => { setErr(""); toastSuccess("سُجّلت الدفعة"); setPay({}); refresh(); },
    onError: (e) => setErr(apiMessage(e, "تعذّر تسجيل الدفعة")),
  });

  return (
    <PageShell
      title={isStudent ? "رسومي" : "الرسوم الدراسية"}
      description={isStudent ? "رسومك الدراسية وحالتها." : isParent ? "رسوم أبنائك وحالتها." : "تسجيل الرسوم والمدفوعات ومتابعة المتأخرات. لا يوجد دفع إلكتروني، السجلات فقط."}
      isLoading={rows.isLoading}
      isError={rows.isError}
      onRetry={() => rows.refetch()}
    >
      {sum.data && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[["المطلوب", money(sum.data.billed)], ["المحصّل", money(sum.data.collected)], ["المتبقي", money(sum.data.outstanding)],
            ["نسبة التحصيل", sum.data.collection_rate === null ? "-" : `${sum.data.collection_rate}%`]].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line bg-paper-elevated p-3">
              <div className="text-xs text-ink-500">{k}</div>
              <div className="text-lg font-bold" dir="ltr">{v}</div>
            </div>
          ))}
        </div>
      )}
      {!readOnly && (
        <form
          className="mb-4 grid gap-3 rounded-xl border border-line bg-paper-elevated p-4 sm:grid-cols-2 lg:grid-cols-6"
          onSubmit={(e) => { e.preventDefault(); add.mutate(); }}
        >
          <Input label="البند" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <Input label="المبلغ" type="number" min="0.01" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <Input label="خصم (اختياري)" type="number" min="0" step="0.01" value={f.discount_amount} onChange={(e) => setF({ ...f, discount_amount: e.target.value })} />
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
          <Select label="عرض رسوم" value={child} onChange={(e) => setChild(e.target.value)}
            options={[{ value: "", label: "كل الأبناء" },
              ...(children.data ?? []).map((c) => ({ value: c.id, label: userDisplayName(c) }))]} />
        </div>
      )}
      {err && <p className="mb-2 text-sm text-danger" role="alert">{err}</p>}
      {!readOnly && (
        <div className="mb-2 flex flex-wrap gap-2">
          {[["", "الكل"], ["OVERDUE", "متأخر"], ["PARTIAL", "جزئي"], ["UNPAID", "غير مدفوع"], ["PAID", "مدفوع"]].map(([v, l]) => (
            <Button key={v} size="sm" variant={filter === v ? "primary" : "secondary"} onClick={() => setFilter(v)}>{l}</Button>
          ))}
        </div>
      )}
      <ul className="space-y-3 md:hidden">
        {(rows.data ?? []).map((r) => (
          <li key={r.id} className="notebook-card rounded-xl border border-line bg-paper-elevated p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-ink">{r.title}</p>
                <p className="text-sm text-ink-500">{r.student}{r.invoice_number ? ` · ${r.invoice_number}` : ""}</p>
                <Button size="sm" variant="secondary" onClick={() => setInvoiceId(r.id)}>الفاتورة والأقساط</Button>
              </div>
              <Badge s={r.status} />
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-paper-muted p-2"><dt className="text-ink-500">المبلغ</dt><dd className="mt-1 font-bold text-ink" dir="ltr">{money(r.amount)}</dd></div>
              <div className="rounded-lg bg-paper-muted p-2"><dt className="text-ink-500">المدفوع</dt><dd className="mt-1 font-bold text-ink" dir="ltr">{money(r.paid)}</dd></div>
              <div className="rounded-lg bg-paper-muted p-2"><dt className="text-ink-500">الاستحقاق</dt><dd className="mt-1 font-bold text-ink" dir="ltr">{r.due_date}</dd></div>
            </dl>
            {!readOnly && r.status !== "PAID" && (
              <div className="mt-3 flex gap-2">
                <input aria-label="مبلغ الدفعة" className="min-w-0 flex-1 rounded border border-line bg-transparent p-2" type="number" min="0.01" step="0.01"
                  value={pay[r.id] ?? ""} onChange={(e) => setPay({ ...pay, [r.id]: e.target.value })} />
                <Button size="sm" disabled={!pay[r.id] || payM.isPending} onClick={() => payM.mutate(r)}>تسجيل</Button>
              </div>
            )}
          </li>
        ))}
        {(rows.data ?? []).length === 0 && <li className="p-4 text-ink-500">لا توجد رسوم.</li>}
      </ul>
      <div className="hidden overflow-x-auto rounded-xl border border-line md:block">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-paper-muted text-ink-600">
            <tr>
              <th className="p-2 text-start">الطالب</th><th className="p-2 text-start">البند</th>
              <th className="p-2 text-start">المبلغ</th><th className="p-2 text-start">المدفوع</th>
              <th className="p-2 text-start">الاستحقاق</th><th className="p-2 text-start">الحالة</th>
              {!readOnly && <th className="p-2 text-start">دفعة</th>}
            </tr>
          </thead>
          <tbody>
            {(rows.data ?? []).map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="p-2">{r.student}</td>
                <td className="p-2">{r.title}{r.invoice_number ? <span className="block text-xs text-ink-500" dir="ltr">{r.invoice_number}</span> : null}
                  <Button size="sm" variant="ghost" onClick={() => setInvoiceId(r.id)}>الفاتورة</Button></td>
                <td className="p-2" dir="ltr">{money(r.amount)}</td><td className="p-2" dir="ltr">{money(r.paid)}</td>
                <td className="p-2" dir="ltr">{r.due_date}</td><td className="p-2"><Badge s={r.status} /></td>
                {!readOnly && (
                  <td className="p-2">
                    {r.status !== "PAID" && (
                      <div className="flex gap-1">
                        <input aria-label="مبلغ الدفعة" className="w-24 rounded border border-line bg-transparent p-1" type="number" min="0.01" step="0.01"
                          value={pay[r.id] ?? ""} onChange={(e) => setPay({ ...pay, [r.id]: e.target.value })} />
                        <Button size="sm" disabled={!pay[r.id] || payM.isPending} onClick={() => payM.mutate(r)}>تسجيل</Button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {(rows.data ?? []).length === 0 && <p className="p-4 text-ink-500">لا توجد رسوم.</p>}
      </div>
      {invoiceId && invoice.data && (
        <section className="mt-4 rounded-xl border border-line bg-paper-elevated p-4" id="invoice-panel">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-bold">فاتورة {invoice.data.invoice_number} — {invoice.data.school}</h2>
              <p className="text-sm text-ink-500">
                {invoice.data.student} · {invoice.data.title} · الاستحقاق {invoice.data.due_date}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => window.print()}>طباعة / حفظ PDF</Button>
              <Button size="sm" variant="ghost" onClick={() => setInvoiceId("")}>إغلاق</Button>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
            {[["المبلغ", invoice.data.amount], ["الخصم", invoice.data.discount_amount],
              ["المستحق", invoice.data.net_amount], ["المدفوع", invoice.data.paid],
              ["المتبقي", invoice.data.remaining]].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-paper-muted p-2">
                <dt className="text-ink-500">{k}</dt><dd className="font-bold" dir="ltr">{money(v)}</dd>
              </div>
            ))}
          </dl>
          {invoice.data.discount_reason && <p className="mt-2 text-sm">سبب الخصم: {invoice.data.discount_reason}</p>}
          {invoice.data.payments.length > 0 && (
            <div className="mt-3 text-sm">
              <b>إيصالات الدفع:</b>
              {invoice.data.payments.map((payRow) => (
                <div key={payRow.id} dir="rtl">
                  {payRow.receipt_number} · {money(payRow.amount)} · {payRow.paid_on} · {payRow.method}
                </div>
              ))}
            </div>
          )}
          {invoice.data.installments.length > 0 ? (
            <div className="mt-3 text-sm">
              <b>جدول التقسيط:</b>
              {invoice.data.installments.map((i) => (
                <div key={i.id}>
                  القسط {i.sequence}: {money(i.amount)} — استحقاق {i.due_date} — {LABEL[i.status]?.[0] ?? i.status}
                  {Number(i.remaining) > 0 ? ` (متبقي ${money(i.remaining)})` : ""}
                </div>
              ))}
            </div>
          ) : !readOnly && Number(invoice.data.paid) === 0 && (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <Input label="عدد الأقساط" type="number" min="2" max="24" value={inst.count}
                onChange={(e) => setInst({ ...inst, count: e.target.value })} />
              <Input label="كل كم يوم" type="number" min="1" value={inst.interval_days}
                onChange={(e) => setInst({ ...inst, interval_days: e.target.value })} />
              <Button size="sm" disabled={instM.isPending} onClick={() => instM.mutate()}>
                تقسيط المستحق
              </Button>
            </div>
          )}
        </section>
      )}
    </PageShell>
  );
}
