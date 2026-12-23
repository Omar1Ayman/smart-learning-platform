"use client";
import { isolateCode } from "@/lib/utils/numbers";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormHint } from "@/components/ui/FormHint";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PageShell } from "@/components/ui/PageShell";
import { apiMessage, createSlot, deleteSlot, listSlots, suggestSlots } from "@/lib/api/campus";
import { listCourses } from "@/lib/api/courses";
import { listGroups } from "@/lib/api/groups";
import { listUsers } from "@/lib/api/users";
import { listMyChildren } from "@/lib/api/parent";
import { useAuthStore } from "@/lib/auth/store";
import { toastSuccess, toastError } from "@/lib/utils/toast";
import { userDisplayName } from "@/lib/utils/identity";
import { usePlatformBranding } from "@/lib/api/platformBranding";

const DAYS = [
  [5, "السبت"],
  [6, "الأحد"],
  [0, "الاثنين"],
  [1, "الثلاثاء"],
  [2, "الأربعاء"],
  [3, "الخميس"],
  [4, "الجمعة"],
] as const;

type Slot = Awaited<ReturnType<typeof listSlots>>[number];

// Subject colours: the same course always gets the same colour (like coloured notebooks).
const SUBJECT_COLOURS = [
  "border-s-red-500 bg-red-500/10",
  "border-s-amber-500 bg-amber-500/10",
  "border-s-emerald-500 bg-emerald-500/10",
  "border-s-sky-500 bg-sky-500/10",
  "border-s-violet-500 bg-violet-500/10",
  "border-s-pink-500 bg-pink-500/10",
  "border-s-teal-500 bg-teal-500/10",
  "border-s-orange-500 bg-orange-500/10",
];
function colourFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return SUBJECT_COLOURS[h % SUBJECT_COLOURS.length];
}
// Backend weekday: Monday=0. JS getDay(): Sunday=0.
const todayWeekday = () => (new Date().getDay() + 6) % 7;

function SlotCard({ s, isAdmin, onDelete }: { s: Slot; isAdmin: boolean; onDelete: (id: string) => void }) {
  return (
    <li className={`rounded-lg border border-line border-s-4 p-2.5 text-sm shadow-sm ${colourFor(s.course_name)}`}>
      <div className="font-bold text-ink">{s.course_name}</div>
      <div className="text-xs text-ink-600">{s.teacher_name}</div>
      <div className="text-xs text-ink-500">{isolateCode(s.group_name)}</div>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs font-medium text-ink-700">
        <span dir="ltr">
          {s.start_time.slice(0, 5)} - {s.end_time.slice(0, 5)}
        </span>
        {s.room && <span className="rounded bg-paper-elevated px-1.5 py-0.5">قاعة {s.room}</span>}
      </div>
      {isAdmin && (
        <button
          type="button"
          className="mt-1 text-xs text-danger hover:underline"
          onClick={() => onDelete(s.id)}
          aria-label={`حذف حصة ${s.course_name}`}
        >
          حذف
        </button>
      )}
    </li>
  );
}

function WeekGrid({ slots, isAdmin, onDelete }: { slots: Slot[]; isAdmin: boolean; onDelete: (id: string) => void }) {
  const today = todayWeekday();
  // Friday is always shown: hiding an empty Friday made admins think
  // Friday slots were impossible / lost.
  const days = DAYS;
  const [sel, setSel] = useState<number>(today);
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [sel, slots.length]);
  if (slots.length === 0)
    return (
      <div className="card p-8 text-center text-ink-500">
        <p className="font-display text-lg font-bold text-ink">لا توجد حصص في الجدول بعد</p>
        <p className="mt-1 text-sm">{isAdmin ? "افتح «إضافة حصة» أعلاه لإضافة أول حصة." : "سيظهر جدولك هنا عندما تضيف الإدارة الحصص."}</p>
      </div>
    );
  const byDay = (d: number) =>
    slots.filter((s) => s.weekday === d).sort((a, b) => a.start_time.localeCompare(b.start_time));
  return (
    <>
      {/* Phone: one day at a time */}
      <div className="md:hidden">
        <div ref={tabsRef} role="tablist" aria-label="أيام الأسبوع" className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
          {days.map(([d, label]) => (
            <button
              key={d}
              role="tab"
              aria-selected={sel === d}
              onClick={() => setSel(d)}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium ${
                sel === d ? "border-accent bg-accent text-[#16244a]" : "border-line bg-paper-elevated text-ink-600"
              }`}
            >
              {label}
              {d === today && " •"}
            </button>
          ))}
        </div>
        <ul className="space-y-2">
          {byDay(sel).map((s) => (
            <SlotCard key={s.id} s={s} isAdmin={isAdmin} onDelete={onDelete} />
          ))}
          {byDay(sel).length === 0 && <li className="card p-4 text-sm text-ink-500">يوم بلا حصص.</li>}
        </ul>
      </div>
      {/* Desktop: the week at a glance */}
      <div className="hidden gap-3 overflow-x-auto pb-1 md:grid" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(140px, 1fr))` }}>
        {days.map(([d, label]) => (
          <section key={d} className={`card overflow-hidden ${d === today ? "ring-2 ring-accent" : ""}`}>
            <h2
              className={`px-3 py-2 text-center text-sm font-bold ${
                d === today ? "bg-accent text-[#16244a]" : "bg-brand-navy text-white"
              }`}
            >
              {label}
              {d === today && <span className="ms-1 text-[10px] font-medium">اليوم</span>}
            </h2>
            <ul className="space-y-2 p-2">
              {byDay(d).map((s) => (
                <SlotCard key={s.id} s={s} isAdmin={isAdmin} onDelete={onDelete} />
              ))}
              {byDay(d).length === 0 && <li className="py-6 text-center text-xs text-ink-400">لا حصص</li>}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

export default function TimetablePage() {
  const { branding } = usePlatformBranding();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === "OWNER" || user?.role === "ADMIN";
  const isParent = user?.role === "PARENT";
  const [child, setChild] = useState("");
  const qc = useQueryClient();
  const slots = useQuery({ queryKey: ["timetable", child], queryFn: () => listSlots(child || undefined) });
  const children = useQuery({ queryKey: ["parent", "children"], queryFn: listMyChildren, enabled: isParent });
  const [form, setForm] = useState({
    group: "", course: "", teacher: "", weekday: "5", start_time: "09:00", end_time: "09:45", room: "",
  });
  const [err, setErr] = useState("");
  const { requestConfirm, confirmDialog } = useConfirmDialog();
  const [formOpen, setFormOpen] = useState(false);
  const [ideas, setIdeas] = useState<{ weekday: number; start_time: string; end_time: string }[]>([]);
  const groups = useQuery({ queryKey: ["tt-groups"], queryFn: () => listGroups({ page_size: 200 }), enabled: isAdmin });
  const selectedGroup = (groups.data?.results ?? []).find((g) => g.id === form.group);
  const courses = useQuery({
    queryKey: ["tt-courses", selectedGroup?.grade, selectedGroup?.academic_year],
    queryFn: () => listCourses({ grade: selectedGroup?.grade, academic_year: selectedGroup?.academic_year, page_size: 200 }),
    enabled: isAdmin && !!selectedGroup,
  });
  const teachers = useQuery({
    queryKey: ["tt-teachers"],
    queryFn: () => listUsers("TEACHER", { page_size: 200 }),
    enabled: isAdmin,
  });
  const add = useMutation({
    mutationFn: () => createSlot({ ...form, weekday: Number(form.weekday) }),
    onSuccess: () => {
      setErr("");
      toastSuccess("أُضيفت الحصة");
      qc.invalidateQueries({ queryKey: ["timetable"] });
    },
    onError: (e) => { setErr(apiMessage(e, "تعذّر حفظ الحصة")); toastError(e, "تعذّر حفظ الحصة"); },
  });
  const del = useMutation({
    mutationFn: deleteSlot,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["timetable"] }),
  });
  const set = (k: string) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const opts = (xs?: { id: string; name?: string; first_name?: string; last_name?: string }[]) =>
    (xs ?? []).map((x) => ({ value: x.id, label: x.name ?? `${x.first_name} ${x.last_name}` }));

  return (
    <PageShell
      title={branding.copy_texts.timetable_title}
      description={branding.copy_texts.timetable_subtitle}
      isLoading={slots.isLoading}
      isError={slots.isError}
      onRetry={() => slots.refetch()}
    >
      {isAdmin && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-ink-500">الجدول أولًا — نموذج الإضافة يفتح عند الحاجة فقط.</p>
          <Button type="button" variant={formOpen ? "secondary" : "primary"} aria-expanded={formOpen} onClick={() => setFormOpen((v) => !v)}>
            {formOpen ? "إغلاق نموذج الإضافة" : "+ إضافة حصة"}
          </Button>
        </div>
      )}
      {isAdmin && formOpen && (
        <form
          className="mb-6 grid gap-3 rounded-xl border border-line bg-paper-elevated p-4 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (form.end_time <= form.start_time) { setErr("وقت نهاية الحصة يجب أن يكون بعد وقت البداية."); return; }
            add.mutate();
          }}
        >
            <FormHint className="sm:col-span-full">{branding.copy_texts.timetable_create_hint}</FormHint>
          <Select label="المجموعة" required placeholder="اختر المجموعة أولًا" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value, course: "" })} options={opts(groups.data?.results)} />
          <Select label="المادة / المقرر" required placeholder={form.group ? "اختر مادة من صف وسنة المجموعة" : "اختر المجموعة أولًا"} value={form.course} onChange={set("course")} options={opts(courses.data?.results)} />
          <Select label="المعلم" required placeholder="اختر" value={form.teacher} onChange={set("teacher")} options={opts(teachers.data?.results)} />
          <Select label="اليوم" value={form.weekday} onChange={set("weekday")} options={DAYS.map(([v, l]) => ({ value: String(v), label: l }))} />
          <Input label="من" type="time" value={form.start_time} onChange={set("start_time")} />
          <Input label="إلى" type="time" value={form.end_time} onChange={set("end_time")} />
          <Input label="القاعة" value={form.room} onChange={set("room")} />
          <div className="flex items-end">
            <Button type="submit" disabled={add.isPending || !form.group || !form.course || !form.teacher}>
              + إضافة حصة
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!form.group || !form.teacher}
              onClick={() =>
                suggestSlots(form.group, form.teacher, form.room)
                  .then(setIdeas)
                  .catch((e) => { setErr(apiMessage(e, "تعذّر الاقتراح")); toastError(e, "تعذّر الاقتراح"); })
              }
            >
              اقترح وقتًا خاليًا
            </Button>
            {ideas.map((i) => (
              <button
                type="button"
                key={`${i.weekday}${i.start_time}`}
                className="rounded-full border border-line px-3 py-1 text-xs hover:bg-paper-muted"
                onClick={() => setForm({ ...form, weekday: String(i.weekday), start_time: i.start_time, end_time: i.end_time })}
              >
                {DAYS.find((d) => d[0] === i.weekday)?.[1]} {i.start_time}
              </button>
            ))}
          </div>
          {err && <p className="text-sm text-danger sm:col-span-2 lg:col-span-4" role="alert">{err}</p>}
        </form>
      )}
      {isParent && (children.data?.length ?? 0) > 1 && (
        <div className="mb-4 max-w-sm">
          <Select label="جدول" value={child} onChange={(e) => setChild(e.target.value)}
            options={[{ value: "", label: "كل الأبناء" },
              ...(children.data ?? []).map((c) => ({ value: c.id, label: userDisplayName(c) }))]} />
        </div>
      )}
      <WeekGrid
        slots={slots.data ?? []}
        isAdmin={isAdmin}
        onDelete={(id) =>
          requestConfirm({
            title: "حذف هذه الحصة من الجدول؟",
            confirmLabel: "حذف الحصة",
            onConfirm: () => del.mutate(id),
          })
        }
      />
      {confirmDialog}
    </PageShell>
  );
}
