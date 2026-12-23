"use client";

import { useMutation } from "@tanstack/react-query";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { FormHint } from "@/components/ui/FormHint";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, ClipboardList, GraduationCap, PhoneCall, SearchCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { PlatformLogo } from "@/components/landing/PlatformLogo";
import { apiMessage } from "@/lib/api/campus";
import { admissionStatus, applyAdmission } from "@/lib/api/phase2";
import { fetchPublicSchool, type PublicSchool } from "@/lib/api/publicSite";

const HEX = /^#[0-9a-fA-F]{6}$/;
const BENEFIT_ICONS = [ClipboardList, SearchCheck, PhoneCall];

export default function ApplyPage() {
  const params = useParams();
  const slug = String(params?.slug ?? "");
  const [school, setSchool] = useState<PublicSchool | null>(null);
  const [schoolState, setSchoolState] = useState<"loading" | "ready" | "error">("loading");
  const [schoolAttempt, setSchoolAttempt] = useState(0);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ code: string; student: string } | null>(null);
  const [f, setF] = useState({
    student_name: "", guardian_name: "", guardian_phone: "",
    guardian_email: "", desired_grade: "", notes: "",
  });
  const [track, setTrack] = useState({ code: "", phone: "" });
  const [trackResult, setTrackResult] = useState("");
  const [trackErr, setTrackErr] = useState("");

  useEffect(() => {
    let live = true;
    setSchoolState("loading");
    fetchPublicSchool(slug)
      .then((s) => {
        if (!live) return;
        // null = page unavailable (404/disabled); never fall back to a
        // generic «المدرسة» heading that hides which tenant this is.
        setSchool(s);
        setSchoolState(s ? "ready" : "error");
      })
      .catch(() => live && setSchoolState("error"));
    return () => { live = false; };
  }, [slug, schoolAttempt]);

  const brand = school && HEX.test(school.primary_color) ? school.primary_color : "#2563eb";
  const { branding } = usePlatformBranding();
  const schoolName = school?.name || "المؤسسة";
  const schoolNameNode =
    schoolState === "loading" && !school ? (
      <>
        <span className="sr-only">جارٍ تحميل بيانات المؤسسة…</span>
        <span aria-hidden="true" className="inline-block h-5 w-40 animate-pulse rounded bg-ink-100 align-middle dark:bg-white/10" />
      </>
    ) : (
      schoolName
    );

  const apply = useMutation({
    mutationFn: () => applyAdmission(slug, {
      student_name: f.student_name.trim(),
      guardian_name: f.guardian_name.trim(),
      guardian_phone: f.guardian_phone.trim(),
      guardian_email: f.guardian_email.trim(),
      ...(school?.grade_options?.some((g) => g.id === f.desired_grade)
        ? { desired_grade_id: f.desired_grade }
        : { desired_grade: f.desired_grade.trim() }),
      notes: f.notes.trim(),
    }),
    onSuccess: (d) => {
      setErr("");
      setDone({ code: d.tracking_code, student: f.student_name.trim() });
      setTrack({ code: d.tracking_code, phone: f.guardian_phone.trim() });
    },
    onError: (e) => {
      const msg = apiMessage(e, "تعذّر إرسال الطلب. تأكد من البيانات وحاول مرة أخرى.");
      // Duplicate-application UX: say what to do next instead of a raw error.
      setErr(
        /duplicate|already|موجود|مكرر|سابق/i.test(msg)
          ? "يبدو أن هناك طلبًا سابقًا بنفس البيانات. لا ترسل طلبًا جديدًا — تابع حالة الطلب السابق برقم المتابعة ورقم الهاتف في قسم المتابعة أسفل الصفحة، أو تواصل مع إدارة المؤسسة."
          : msg,
      );
    },
  });
  const check = useMutation({
    mutationFn: () => admissionStatus(track.code.trim(), track.phone.trim()),
    onSuccess: (d) => {
      setTrackErr("");
      setTrackResult(`${d.school} — طلب ${d.student_name}: ${d.status_label}`);
    },
    onError: (e) => {
      setTrackResult("");
      setTrackErr(apiMessage(e, "لم يُعثر على طلب بهذه البيانات؛ تحقق من رقم المتابعة ورقم هاتف ولي الأمر المستخدم في الطلب."));
    },
  });

  const canSubmit =
    !apply.isPending && !done &&
    f.student_name.trim().length >= 2 &&
    f.guardian_name.trim().length >= 2 &&
    f.guardian_phone.trim().length >= 7;

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5 sm:px-8">
          <Link href={`/s/${slug}`} className="flex min-w-0 items-center gap-3">
            <PlatformLogo logoUrl={school?.logo_url} primaryColor={brand} size={40} />
            <span className="truncate font-display text-lg font-bold">{schoolNameNode}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <Link href={`/s/${slug}`} className="hidden text-sm font-medium text-ink-600 hover:text-ink sm:inline">
              صفحة المدرسة
            </Link>
          </div>
        </div>
        <div className="h-1" style={{ background: brand }} aria-hidden="true" />
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:py-14">
        {/* Benefits / branding side — the form is never lonely */}
        <aside className="order-2 lg:order-1">
          <div className="rounded-3xl p-7 text-white lg:sticky lg:top-24" style={{ background: `linear-gradient(155deg, #0b1e4b 0%, ${brand} 60%, #7c3aed 140%)` }}>
            <GraduationCap size={36} aria-hidden="true" />
            <h2 className="mt-4 font-display text-2xl font-extrabold leading-snug">
              {school ? `الالتحاق بـ${school.name}` : schoolState === "loading" ? <span aria-hidden="true" className="inline-block h-7 w-56 animate-pulse rounded bg-white/20 align-middle" /> : schoolName}
            </h2>
            {school?.tagline && <p className="mt-2 leading-7 text-white/80">{school.tagline}</p>}
            <ul className="mt-7 space-y-5">
              {BENEFIT_ICONS.map((Icon, i) => {
                const b = {
                  title: branding.copy_texts[`apply_benefit_${i + 1}_title` as keyof typeof branding.copy_texts],
                  text: branding.copy_texts[`apply_benefit_${i + 1}_text` as keyof typeof branding.copy_texts],
                };
                return (
                <li key={b.title} className="flex gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-bold">{b.title}</span>
                    <span className="mt-0.5 block text-sm leading-6 text-white/75">{b.text}</span>
                  </span>
                </li>
                );
              })}
            </ul>
            {(school?.phone || school?.contact_email) && (
              <p className="mt-7 border-t border-white/15 pt-5 text-sm text-white/80">
                للاستفسار:{" "}
                {school.phone && <bdi dir="ltr">{school.phone}</bdi>}
                {school.phone && school.contact_email && " · "}
                {school.contact_email && <bdi dir="ltr">{school.contact_email}</bdi>}
              </p>
            )}
          </div>
        </aside>

        <section className="order-1 lg:order-2">
          <h1 className="font-display text-3xl font-extrabold">
            {branding.copy_texts.apply_title}
            {school ? ` — ${school.name}` : ""}
          </h1>
          <p className="mt-2 leading-7 text-ink-500">
            {`${branding.copy_texts.apply_subtitle} الحقول المعلّمة بـ `}
            <span className="font-bold text-danger">*</span>
            {" إلزامية."}
          </p>
          {schoolState === "error" && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm leading-7 text-danger" role="alert">
              <span>تعذّر تحميل بيانات المؤسسة، فلا يظهر اسمها هنا بعد. تحقق من الرابط أو أعد المحاولة قبل إرسال الطلب.</span>
              <button
                type="button"
                onClick={() => setSchoolAttempt((n) => n + 1)}
                className="rounded-lg border border-danger/40 bg-paper-elevated px-3 py-1.5 font-bold text-danger"
              >
                إعادة المحاولة
              </button>
            </div>
          )}

          {err && (
            <div className="mt-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm leading-7 text-danger" role="alert">
              {err}
            </div>
          )}

          {done ? (
            <div className="mt-6 rounded-2xl border border-success/30 bg-success/10 p-6 text-center">
              <CheckCircle2 size={44} className="mx-auto text-success" aria-hidden="true" />
              <h2 className="mt-3 font-display text-xl font-bold">{branding.copy_texts.apply_success_title} — {done.student}</h2>
              <p className="mt-2 text-sm leading-7 text-ink-600">
                احتفظ برقم المتابعة التالي — ستحتاجه مع رقم هاتف ولي الأمر لمعرفة حالة الطلب.
                لا ترسل الطلب مرة أخرى؛ التكرار قد يؤخر المراجعة.
              </p>
              <p dir="ltr" className="mx-auto mt-4 w-fit rounded-xl bg-paper-elevated px-5 py-3 font-mono text-lg font-bold tracking-wider">
                {done.code}
              </p>
              <Button
                type="button"
                variant="secondary"
                className="mt-5"
                onClick={() => {
                  setDone(null);
                  setF({ student_name: "", guardian_name: "", guardian_phone: "", guardian_email: "", desired_grade: "", notes: "" });
                }}
              >
                إرسال طلب لطالب آخر
              </Button>
            </div>
          ) : (
            <form
              className="mt-6 grid gap-4 rounded-2xl border border-line bg-paper-elevated p-5 sm:grid-cols-2 sm:p-6"
              onSubmit={(e) => { e.preventDefault(); if (canSubmit) apply.mutate(); }}
            >
                <FormHint className="sm:col-span-full">بعد الإرسال تظهر هنا صفحة تأكيد برقم متابعة، وتراجع إدارة المؤسسة الطلب ثم تتواصل معك. لا ينشئ هذا النموذج حساب طالب تلقائيًا.</FormHint>
              <Input label="اسم الطالب" required value={f.student_name} autoComplete="name"
                onChange={(e) => setF({ ...f, student_name: e.target.value })} />
              <Input label="اسم ولي الأمر" required value={f.guardian_name}
                onChange={(e) => setF({ ...f, guardian_name: e.target.value })} />
              <Input label="رقم هاتف ولي الأمر" required type="tel" dir="ltr" autoComplete="tel"
                placeholder="+20 10X XXX XXXX / +966 5X XXX XXXX"
                hint="سيُستخدم للتواصل معك ولمتابعة حالة الطلب."
                value={f.guardian_phone}
                onChange={(e) => setF({ ...f, guardian_phone: e.target.value })} />
              <Input label="البريد الإلكتروني (اختياري)" type="email" dir="ltr" autoComplete="email"
                value={f.guardian_email}
                onChange={(e) => setF({ ...f, guardian_email: e.target.value })} />
              {school && (school.grade_options?.length || school.classes.length) ? (
                <Select
                  label="الصف المطلوب"
                  placeholder="اختر الصف المطلوب"
                  value={f.desired_grade}
                  onChange={(e) => setF({ ...f, desired_grade: e.target.value })}
                  options={(school.grade_options?.length
                    ? school.grade_options.map((g) => ({ value: g.id, label: g.name }))
                    : school.classes.map((c) => ({ value: c, label: c })))}
                />
              ) : (
                <Input label="الصف المطلوب (اختياري)" placeholder="مثال: الصف الأول الابتدائي"
                  value={f.desired_grade}
                  onChange={(e) => setF({ ...f, desired_grade: e.target.value })} />
              )}
              <Input label="ملاحظات (اختياري)" placeholder="أي تفاصيل تريد إخبار الإدارة بها"
                value={f.notes}
                onChange={(e) => setF({ ...f, notes: e.target.value })} />
              <div className="sm:col-span-2">
                <Button type="submit" disabled={!canSubmit} className="h-12 w-full text-base font-bold">
                  {apply.isPending ? "جارٍ إرسال الطلب…" : branding.copy_texts.apply_button}
                </Button>
                <p className="mt-3 text-center text-xs leading-6 text-ink-400">
                  بإرسال الطلب توافق على أن تتواصل معك إدارة المؤسسة بشأن طلب الالتحاق.
                </p>
              </div>
            </form>
          )}

          <section className="mt-6 rounded-2xl border border-line bg-paper-elevated p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">متابعة طلب سابق</h2>
            <p className="mt-1 text-sm text-ink-500">أدخل رقم المتابعة ورقم هاتف ولي الأمر المستخدم في الطلب.</p>
            <form
              className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
              onSubmit={(e) => { e.preventDefault(); check.mutate(); }}
            >
                <FormHint className="sm:col-span-full">بعد الضغط على «عرض الحالة» تظهر هنا حالة طلبك الحالية لدى إدارة المؤسسة، دون إرسال طلب جديد.</FormHint>
              <Input label="رقم المتابعة" dir="ltr" value={track.code}
                onChange={(e) => setTrack({ ...track, code: e.target.value })} />
              <Input label="رقم هاتف ولي الأمر" type="tel" dir="ltr" value={track.phone}
                onChange={(e) => setTrack({ ...track, phone: e.target.value })} />
              <Button type="submit" variant="secondary" disabled={check.isPending || !track.code.trim() || !track.phone.trim()}>
                {check.isPending ? "جارٍ البحث…" : "عرض الحالة"}
              </Button>
            </form>
            {trackErr && <p className="mt-3 text-sm text-danger" role="alert">{trackErr}</p>}
            {trackResult && (
              <p className="mt-3 rounded-xl bg-paper-muted px-4 py-3 text-sm font-bold" role="status">{trackResult}</p>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}
