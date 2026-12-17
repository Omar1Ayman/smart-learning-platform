"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { PageShell } from "@/components/ui/PageShell";
import {
  apiMessage, getThread, listAnnouncements, listContacts, listThreads,
  markAnnouncementRead, replyThread, sendAnnouncement, startThread,
  type Announcement, type AnnouncementAudience, type Contact,
} from "@/lib/api/campus";
import { listGroups } from "@/lib/api/groups";
import { useAuthStore } from "@/lib/auth/store";
import { toastSuccess } from "@/lib/utils/toast";

const AUDIENCE_LABEL: Record<string, string> = {
  SCHOOL: "كل المدرسة", STUDENTS: "كل الطلاب", PARENTS: "كل أولياء الأمور",
  TEACHERS: "كل المعلمين", GROUP: "طلاب مجموعة",
  GROUP_PARENTS: "أولياء أمور مجموعة", GROUP_ALL: "طلاب وأولياء أمور مجموعة",
};

function AnnouncementsSection() {
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const canSend = role === "OWNER" || role === "ADMIN" || role === "TEACHER";
  const [showForm, setShowForm] = useState(false);
  const [err, setErr] = useState("");
  const [form, setForm] = useState<{ title: string; body: string; audience: AnnouncementAudience; group_id: string }>({
    title: "", body: "", audience: role === "TEACHER" ? "GROUP_ALL" : "SCHOOL", group_id: "",
  });
  const highlight = typeof window === "undefined" ? null
    : new URLSearchParams(window.location.search).get("announcement");
  const list = useQuery({ queryKey: ["announcements"], queryFn: listAnnouncements, refetchInterval: 60000 });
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
      toastSuccess(`أُرسل الإعلان إلى ${a.recipient_count} مستلم`);
      qc.invalidateQueries({ queryKey: ["announcements"] });
    },
    onError: (e) => setErr(apiMessage(e, "تعذّر إرسال الإعلان")),
  });
  const read = useMutation({
    mutationFn: markAnnouncementRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["announcements"] }),
  });
  const audienceOptions = (role === "TEACHER"
    ? ["GROUP_ALL", "GROUP", "GROUP_PARENTS"]
    : ["SCHOOL", "STUDENTS", "PARENTS", "TEACHERS", "GROUP_ALL", "GROUP", "GROUP_PARENTS"]
  ).map((v) => ({ value: v, label: AUDIENCE_LABEL[v] }));

  return (
    <section className="mb-6 rounded-xl border border-line bg-paper-elevated p-4" aria-label="الإعلانات">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-base font-bold text-ink">📣 الإعلانات</h2>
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
            <li key={a.id}
              className={`rounded-lg border p-3 ${a.id === highlight || unread ? "border-accent bg-accent/5" : "border-line"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink">{a.title}</span>
                {unread && <span className="rounded-full bg-danger px-2 py-0.5 text-[10px] text-white">جديد</span>}
                <span className="rounded-full bg-paper-muted px-2 py-0.5 text-[10px] text-ink-600">
                  {AUDIENCE_LABEL[a.audience] ?? a.audience}{a.group_name ? `: ${a.group_name}` : ""}
                </span>
                {a.mine && <span className="text-[10px] text-ink-500">أرسلته إلى {a.recipient_count} مستلم</span>}
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-700">{a.body}</p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-500">
                <span>{a.sender} · <span dir="ltr">{new Date(a.created_at).toLocaleString("ar-EG")}</span></span>
                {unread && (
                  <Button size="sm" variant="ghost" disabled={read.isPending} onClick={() => read.mutate(a.id)}>
                    تعليم كمقروء
                  </Button>
                )}
              </div>
            </li>
          );
        })}
        {list.data && list.data.length === 0 && (
          <li className="text-sm text-ink-500">لا توجد إعلانات بعد.</li>
        )}
      </ul>
    </section>
  );
}

export default function MessagesPage() {
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const isStudent = role === "STUDENT";
  const canStart = role === "TEACHER" || role === "PARENT";
  const [open, setOpen] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("thread")
  );
  const [text, setText] = useState("");
  const [contact, setContact] = useState("");
  const [err, setErr] = useState("");
  const threads = useQuery({ queryKey: ["threads"], queryFn: listThreads, refetchInterval: 30000, enabled: !!role && !isStudent });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: listContacts, enabled: canStart });
  const detail = useQuery({
    queryKey: ["thread", open],
    queryFn: () => getThread(open as string),
    enabled: !!open && !isStudent,
    refetchInterval: 15000,
  });
  const key = (c: Contact) => `${c.user_id}|${c.student_id}`;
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
    onError: (e) => setErr(apiMessage(e, "تعذّر الإرسال")),
  });

  return (
    <PageShell
      title="الرسائل والإعلانات"
      description={isStudent
        ? "إعلانات المدرسة ومعلميك."
        : "إعلانات عامة، ومحادثات بين المعلم وولي الأمر بخصوص طالب محدد."}
      isLoading={!isStudent && threads.isLoading}
      isError={!isStudent && threads.isError}
      onRetry={() => threads.refetch()}
    >
      <AnnouncementsSection />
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
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{t.other}</span>
                      {t.unread > 0 && <span className="rounded-full bg-danger px-2 text-xs text-white">{t.unread}</span>}
                    </div>
                    <div className="text-xs text-ink-500">بخصوص: {t.student}</div>
                  </button>
                </li>
              ))}
              {(threads.data ?? []).length === 0 && <li className="text-sm text-ink-500">لا توجد محادثات.</li>}
            </ul>
          </aside>
          <section className="rounded-xl border border-line bg-paper-elevated p-3">
            {open && detail.data ? (
              <>
                <h2 className="mb-2 text-sm font-semibold">{detail.data.other} · {detail.data.student}</h2>
                <ul className="mb-3 max-h-[50vh] space-y-2 overflow-y-auto">
                  {detail.data.messages.map((m) => (
                    <li key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.mine ? "me-auto bg-accent/15" : "ms-auto bg-paper-muted"}`}>
                      <div className="whitespace-pre-wrap break-words">{m.body}</div>
                      <div className="mt-1 text-[10px] text-ink-500" dir="ltr">{new Date(m.at).toLocaleString("ar-EG")}</div>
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
              <p className="text-sm text-ink-500">اختر محادثة من القائمة للاطلاع عليها أو الرد فيها، أو أرسل إعلانًا عامًا من الأعلى.</p>
            )}
            {(open || canStart) && (
              <>
                <Textarea label="الرسالة" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
                {err && <p className="text-sm text-danger" role="alert">{err}</p>}
                <Button className="mt-2" disabled={send.isPending || !text.trim() || (!open && !contact)} onClick={() => send.mutate()}>
                  إرسال
                </Button>
              </>
            )}
          </section>
        </div>
      )}
    </PageShell>
  );
}
