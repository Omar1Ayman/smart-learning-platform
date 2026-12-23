"use client";
import { isolateCode, formatNumber, formatDateTime } from "@/lib/utils/numbers";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormHint } from "@/components/ui/FormHint";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { PageShell } from "@/components/ui/PageShell";
import {
  apiMessage, deleteAnnouncement, getThread, listAnnouncements, listContacts, listThreads,
  markAnnouncementRead, replyThread, sendAnnouncement, startThread,
  type Announcement, type AnnouncementAudience, type Contact,
} from "@/lib/api/campus";
import { listGroups } from "@/lib/api/groups";
import { useAuthStore } from "@/lib/auth/store";
import { toastError, toastSuccess } from "@/lib/utils/toast";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { usePlatformBranding } from "@/lib/api/platformBranding";

const ROLE_LABEL: Record<string, string> = {
  OWNER: "مالك المدرسة", ADMIN: "إدارة المدرسة", TEACHER: "معلم",
  PARENT: "ولي أمر", STUDENT: "طالب",
};
const AUDIENCE_LABEL: Record<string, string> = {
  SCHOOL: "كل المدرسة", STUDENTS: "كل الطلاب", PARENTS: "كل أولياء الأمور",
  TEACHERS: "كل المعلمين", GROUP: "طلاب مجموعة",
  GROUP_PARENTS: "أولياء أمور مجموعة", GROUP_ALL: "طلاب وأولياء أمور مجموعة",
};

function AnnouncementsSection() {
  const { branding } = usePlatformBranding();
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const userId = useAuthStore((s) => s.user?.id);
  const canSend = role === "OWNER" || role === "ADMIN" || role === "TEACHER";
  const [showForm, setShowForm] = useState(false);
  const [err, setErr] = useState("");
  const [form, setForm] = useState<{ title: string; body: string; audience: AnnouncementAudience; group_id: string }>({
    title: "", body: "", audience: role === "TEACHER" ? "GROUP_ALL" : "SCHOOL", group_id: "",
  });
  const highlight = typeof window === "undefined" ? null
    : new URLSearchParams(window.location.search).get("announcement");
  const list = useQuery({ queryKey: ["announcements", userId], queryFn: listAnnouncements, refetchInterval: 15000, refetchOnWindowFocus: true });
  const needsGroup = form.audience.startsWith("GROUP");
  const groups = useQuery({
    queryKey: ["announcement-groups"],
    queryFn: () => listGroups({ page_size: 200 }),
    enabled: canSend && showForm && needsGroup,
  });
  const send = useMutation({
    mutationFn: () => sendAnnouncement({
      title: form.title.trim(), body: form.body.trim(), audience: form.audience,
      ...(needsGroup ? { group_id: form.group_id } : {}),
    }),
    onSuccess: (a) => {
      setErr(""); setShowForm(false);
      setForm({ ...form, title: "", body: "" });
      toastSuccess(`أُرسل الإعلان إلى ${formatNumber(a.recipient_count)} مستلم`);
      qc.invalidateQueries({ queryKey: ["announcements"] });
    },
    onError: (e) => {
      setErr(apiMessage(e, "تعذّر إرسال الإعلان"));
      toastError(e, "تعذّر إرسال الإعلان");
    },
  });
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => deleteAnnouncement(id),
    onSuccess: () => {
      setDeleteTarget(null);
      toastSuccess("تم حذف الإعلان");
      qc.invalidateQueries({ queryKey: ["announcements"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) => toastError(e, "تعذّر حذف الإعلان."),
  });
  const read = useMutation({
    mutationFn: markAnnouncementRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["announcements"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
  // Arriving from a notification (?announcement=<id>): bring it on screen.
  useEffect(() => {
    if (!highlight || !list.data) return;
    document.getElementById(`announcement-${highlight}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlight, list.data]);
  const audienceOptions = (role === "TEACHER"
    ? ["GROUP_ALL", "GROUP", "GROUP_PARENTS"]
    : ["SCHOOL", "STUDENTS", "PARENTS", "TEACHERS", "GROUP_ALL", "GROUP", "GROUP_PARENTS"]
  ).map((v) => ({ value: v, label: AUDIENCE_LABEL[v] }));

  return (
    <section className="mb-6 rounded-xl border border-line bg-paper-elevated p-4" aria-label="الإعلانات">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-base font-bold text-ink">الإعلانات</h2>
        {canSend && (
          <Button size="sm" variant={showForm ? "secondary" : "primary"} onClick={() => setShowForm((v) => !v)}>
            {showForm ? "إلغاء" : "+ إعلان جديد"}
          </Button>
        )}
      </div>
      {canSend && showForm && (
        <form
          className="mb-4 grid gap-3 rounded-lg border border-line bg-paper-muted/40 p-3 sm:grid-cols-2"
          onSubmit={(e) => { e.preventDefault(); send.mutate(); }}
        >
            <FormHint className="sm:col-span-full">{branding.copy_texts.messages_announcement_hint}</FormHint>
          <Input label="عنوان الإعلان" required maxLength={200} value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Select label="الجمهور المستهدف" required value={form.audience}
            onChange={(e) => setForm({ ...form, audience: e.target.value as AnnouncementAudience, group_id: "" })}
            options={audienceOptions} />
          {needsGroup && (
            <Select label="المجموعة" required placeholder={groups.isLoading ? "جارٍ التحميل..." : "اختر المجموعة"}
              value={form.group_id} onChange={(e) => setForm({ ...form, group_id: e.target.value })}
              options={(groups.data?.results ?? []).map((g) => ({ value: g.id, label: g.name }))} />
          )}
          <div className="sm:col-span-2">
            <Textarea label="نص الإعلان" required maxLength={4000} value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          {err && <p className="text-sm text-danger sm:col-span-2" role="alert">{err}</p>}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={send.isPending || !form.title.trim() || !form.body.trim() || (needsGroup && !form.group_id)}>
              {send.isPending ? "جارٍ الإرسال..." : "إرسال الإعلان"}
            </Button>
            <span className="ms-2 text-xs text-ink-500">سيصل المستلمين إشعار داخل المنصة.</span>
          </div>
        </form>
      )}
      {list.isLoading && <p className="text-sm text-ink-500">جارٍ تحميل الإعلانات...</p>}
      {list.isError && <p className="text-sm text-danger">تعذّر تحميل الإعلانات.</p>}
      <ul className="space-y-2">
        {(list.data ?? []).map((a: Announcement) => {
          const unread = a.is_recipient && !a.read_at;
          return (
            <li key={a.id} id={`announcement-${a.id}`}
              className={`scroll-mt-24 rounded-lg border p-3 ${a.id === highlight ? "border-accent bg-accent/10 ring-2 ring-accent/40" : unread ? "border-accent bg-accent/5" : "border-line"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink">{a.title}</span>
                {unread && <span className="rounded-full bg-danger px-2 py-0.5 text-[10px] text-white">جديد</span>}
                {(a.mine || role === "OWNER" || role === "ADMIN") ? (
                  <span className="rounded-full bg-paper-muted px-2 py-0.5 text-[10px] text-ink-600">
                    الجمهور: {AUDIENCE_LABEL[a.audience] ?? "جمهور محدد"}{a.group_name ? ` — ${isolateCode(a.group_name)}` : ""}
                  </span>
                ) : a.group_name ? (
                  <span className="rounded-full bg-paper-muted px-2 py-0.5 text-[10px] text-ink-600">
                    مجموعة {isolateCode(a.group_name)}
                  </span>
                ) : null}
                {a.mine && <span className="text-[10px] text-ink-500">أرسلته إلى {formatNumber(a.recipient_count)} مستلم</span>}
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-700">{a.body}</p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-500">
                <span>{a.sender}{ROLE_LABEL[a.sender_role] ? ` (${ROLE_LABEL[a.sender_role]})` : ""} · {formatDateTime(a.created_at)}</span>
                <span className="flex gap-1">
                  {unread && (
                    <Button size="sm" variant="ghost" disabled={read.isPending} onClick={() => read.mutate(a.id)}>
                      تعليم كمقروء
                    </Button>
                  )}
                  {(a.mine || role === "OWNER" || role === "ADMIN") && (
                    <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDeleteTarget(a)}>
                      حذف الإعلان
                    </Button>
                  )}
                </span>
              </div>
            </li>
          );
        })}
        {list.data && list.data.length === 0 && (
          <li className="text-sm text-ink-500">لا توجد إعلانات بعد.</li>
        )}
      </ul>
      <ConfirmDialog
        open={!!deleteTarget}
        title="حذف الإعلان"
        description={deleteTarget ? `سيُحذف الإعلان "${deleteTarget.title}" نهائيًا ولن يظهر للمستلمين بعد الآن.` : ""}
        confirmLabel={remove.isPending ? "جارٍ الحذف..." : "حذف الإعلان"}
        cancelLabel="إلغاء"
        variant="danger"
        onConfirm={() => { if (deleteTarget) remove.mutate(deleteTarget.id); }}
        onCancel={() => setDeleteTarget(null)}
        isPending={remove.isPending}
      />
    </section>
  );
}

export default function MessagesPage() {
  const { branding } = usePlatformBranding();
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const userId = useAuthStore((s) => s.user?.id);
  const isStudent = role === "STUDENT";
  const isOversight = role === "OWNER" || role === "ADMIN";
  const canStart = role === "TEACHER" || role === "PARENT";
  const [open, setOpen] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("thread")
  );
  const [text, setText] = useState("");
  const [contact, setContact] = useState("");
  const [err, setErr] = useState("");
  const threads = useQuery({ queryKey: ["threads", userId], queryFn: listThreads, refetchInterval: 30000, enabled: !!role && !isStudent });
  const contacts = useQuery({ queryKey: ["contacts", userId], queryFn: listContacts, enabled: canStart });
  const detail = useQuery({
    queryKey: ["thread", open],
    queryFn: () => getThread(open as string),
    enabled: !!open && !isStudent,
    refetchInterval: 15000,
  });
  const key = (c: Contact) => `${c.user_id}|${c.student_id}`;
  // Opening a thread marks its messages read server-side; refresh the list
  // unread badges (and the bell) so counts do not go stale.
  const openDetailId = detail.data?.id;
  useEffect(() => {
    if (!openDetailId) return;
    qc.invalidateQueries({ queryKey: ["threads"] });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }, [openDetailId, qc]);
  const send = useMutation({
    mutationFn: async () => {
      if (open) return replyThread(open, text);
      const c = (contacts.data ?? []).find((x) => key(x) === contact);
      if (!c) throw new Error("no contact");
      const r = await startThread(c, text);
      setOpen(r.thread_id);
    },
    onSuccess: () => {
      setText(""); setErr("");
      qc.invalidateQueries({ queryKey: ["threads"] });
      qc.invalidateQueries({ queryKey: ["thread"] });
    },
    onError: (e) => {
      setErr(apiMessage(e, "تعذّر الإرسال"));
      toastError(e, "تعذّر إرسال الرسالة");
    },
  });

  return (
    <PageShell
      title={branding.copy_texts.messages_title}
      description={isStudent
        ? branding.copy_texts.messages_student_subtitle
        : branding.copy_texts.messages_staff_subtitle}
      isLoading={!isStudent && threads.isLoading}
      isError={!isStudent && threads.isError}
      onRetry={() => threads.refetch()}
    >
      <AnnouncementsSection />
      {!isStudent && isOversight && (
        <div className="mb-4 rounded-xl border border-accent/40 bg-accent/10 p-3 text-sm">
          <b>إشراف الإدارة:</b> المحادثات التالية بين المعلم وولي الأمر بخصوص طالب محدد،
          وأنت تطلع عليها بصفتك إدارة المدرسة للإشراف والمتابعة. أي رد تكتبه داخل محادثة
          يصل إلى المعلم وولي الأمر معًا، ولإرسال رسالة عامة استخدم الإعلانات بالأعلى.
        </div>
      )}
      {!isStudent && (
        <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
          <aside className="space-y-2">
            {canStart && (
              <Button variant="secondary" block onClick={() => { setOpen(null); setText(""); }}>
                + رسالة جديدة
              </Button>
            )}
            <ul className="space-y-1">
              {(threads.data ?? []).map((t) => (
                <li key={t.id}>
                  <button
                    className={`w-full rounded-lg border p-2 text-start text-sm ${open === t.id ? "border-accent bg-accent/10" : "border-line bg-paper-elevated"}`}
                    onClick={() => setOpen(t.id)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {isOversight && t.teacher && t.parent
                          ? `المعلم: ${t.teacher} · ولي الأمر: ${t.parent}`
                          : t.other}
                      </span>
                      {t.unread > 0 && <span className="rounded-full bg-danger px-2 text-xs text-white">{formatNumber(t.unread)}</span>}
                    </div>
                    <div className="text-xs text-ink-500">
                      بخصوص الطالب: {t.student}
                      {isOversight && <span className="ms-2 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-ink-700">إشراف الإدارة</span>}
                    </div>
                  </button>
                </li>
              ))}
              {(threads.data ?? []).length === 0 && (
                <li className="text-sm text-ink-500">
                  {isOversight
                    ? "لا توجد محادثات بين المعلمين وأولياء الأمور بعد. ستظهر هنا تلقائيًا عند بدء أول محادثة، ويمكنك إرسال إعلان عام من الأعلى."
                    : "لا توجد محادثات بعد."}
                </li>
              )}
            </ul>
          </aside>
          <section className="rounded-xl border border-line bg-paper-elevated p-3">
            {open && detail.data ? (
              <>
                <h2 className="mb-1 text-sm font-semibold">
                  {isOversight && detail.data.teacher && detail.data.parent
                    ? `المعلم: ${detail.data.teacher} · ولي الأمر: ${detail.data.parent}`
                    : detail.data.other}
                  {" "}· بخصوص الطالب: {detail.data.student}
                </h2>
                <p className="mb-2 text-xs text-ink-500">
                  {isOversight
                    ? "أنت تطلع على هذه المحادثة بصفتك إدارة المدرسة (إشراف)، وردّك يصل إلى المعلم وولي الأمر معًا."
                    : "إدارة المدرسة يمكنها الاطلاع على هذه المحادثة للإشراف والمتابعة."}
                </p>
                <ul className="mb-3 max-h-[50vh] space-y-2 overflow-y-auto">
                  {detail.data.messages.map((m) => (
                    <li key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.mine ? "me-auto bg-accent/15" : "ms-auto bg-paper-muted"}`}>
                      <div className="whitespace-pre-wrap break-words">{m.body}</div>
                      <div className="mt-1 text-[10px] text-ink-500" dir="ltr">{formatDateTime(m.at)}</div>
                    </li>
                  ))}
                </ul>
              </>
            ) : canStart ? (
              <Select
                label="إلى"
                placeholder="اختر الشخص والطالب"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                options={(contacts.data ?? []).map((c) => ({ value: key(c), label: `${c.name} (بخصوص ${c.student})` }))}
              />
            ) : (
              <p className="text-sm text-ink-500">
                {isOversight
                  ? "اختر محادثة من القائمة للاطلاع عليها بصفتك إدارة المدرسة أو الرد فيها (يصل ردك للمعلم وولي الأمر معًا)، أو أرسل إعلانًا عامًا من الأعلى. لا يمكن للإدارة بدء محادثة جديدة — المحادثات تبدأ بين المعلم وولي الأمر."
                  : "اختر محادثة من القائمة للاطلاع عليها أو الرد فيها، أو أرسل إعلانًا عامًا من الأعلى."}
              </p>
            )}
            {(open || canStart) && (
              <>
                <Textarea label="الرسالة" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
                {err && <p className="text-sm text-danger" role="alert">{err}</p>}
                <Button className="mt-2" disabled={send.isPending || !text.trim() || (!open && !contact)} onClick={() => send.mutate()}>
                  {isOversight && open ? "إرسال بصفتك الإدارة (للمعلم وولي الأمر)" : "إرسال"}
                </Button>
              </>
            )}
          </section>
        </div>
      )}
    </PageShell>
  );
}
