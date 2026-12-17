"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { PageShell } from "@/components/ui/PageShell";
import {
  apiMessage, getThread, listContacts, listThreads, replyThread, startThread,
  type Contact,
} from "@/lib/api/campus";

export default function MessagesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("thread")
  );
  const [text, setText] = useState("");
  const [contact, setContact] = useState("");
  const [err, setErr] = useState("");
  const threads = useQuery({ queryKey: ["threads"], queryFn: listThreads, refetchInterval: 30000 });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: listContacts });
  const detail = useQuery({
    queryKey: ["thread", open],
    queryFn: () => getThread(open as string),
    enabled: !!open,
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
      setText("");
      setErr("");
      qc.invalidateQueries({ queryKey: ["threads"] });
      qc.invalidateQueries({ queryKey: ["thread"] });
    },
    onError: (e) => setErr(apiMessage(e, "تعذّر الإرسال")),
  });

  return (
    <PageShell
      title="الرسائل"
      description="مراسلة بين المعلم وولي الأمر بخصوص طالب محدد فقط."
      isLoading={threads.isLoading}
      isError={threads.isError}
      onRetry={() => threads.refetch()}
    >
      <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
        <aside className="space-y-2">
          <Button variant="secondary" block onClick={() => { setOpen(null); setText(""); }}>
            + رسالة جديدة
          </Button>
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
          ) : (
            <Select
              label="إلى"
              placeholder="اختر الشخص والطالب"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              options={(contacts.data ?? []).map((c) => ({ value: key(c), label: `${c.name} (بخصوص ${c.student})` }))}
            />
          )}
          <Textarea label="الرسالة" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
          {err && <p className="text-sm text-danger" role="alert">{err}</p>}
          <Button className="mt-2" disabled={send.isPending || !text.trim() || (!open && !contact)} onClick={() => send.mutate()}>
            إرسال
          </Button>
        </section>
      </div>
    </PageShell>
  );
}
