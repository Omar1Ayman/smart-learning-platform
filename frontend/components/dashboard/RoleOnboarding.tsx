"use client";
import { formatNumber } from "@/lib/utils/numbers";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Compass, X } from "lucide-react";
import { useAuthStore } from "@/lib/auth/store";
import type { Role } from "@/types";
import { usePlatformBranding } from "@/lib/api/platformBranding";

/**
 * First-run guidance per role (UI/UX brief: onboarding). The school
 * setup journey already lives at /setup for OWNER/ADMIN; teacher,
 * student and parent previously landed on a dashboard with no hint
 * where to start. This card is dismissible, remembers checked steps
 * per user on this device only, and links to real routes the role
 * is already allowed to open — it grants nothing.
 */
const STEPS: Partial<Record<Role, { title: string; text: string; href: string }[]>> = {
  OWNER: [
    { title: "أكمل إعداد المؤسسة", text: "المراحل والصفوف والفصول والمعلمون بالترتيب.", href: "/setup" },
    { title: "راجع اشتراكك", text: "الباقة والحالة والاستخدام وطريقة التجديد.", href: "/subscription" },
    { title: "تابع طلبات القبول", text: "طلبات التقديم الإلكتروني ومراجعتها وتحويلها لطلاب.", href: "/admissions" },
  ],
  ADMIN: [
    { title: "أكمل إعداد المؤسسة", text: "المراحل والصفوف والفصول والمعلمون بالترتيب.", href: "/setup" },
    { title: "راجع الجدول والحضور", text: "جدول اليوم وجلسات الحضور والغياب.", href: "/timetable" },
    { title: "تابع طلبات القبول", text: "طلبات التقديم الإلكتروني ومراجعتها وتحويلها لطلاب.", href: "/admissions" },
  ],
  TEACHER: [
    { title: "شاهد حصص اليوم", text: "جدولك والفصول والمواد المسندة إليك.", href: "/timetable" },
    { title: "سجّل الحضور", text: "افتح جلسة الحضور لفصلك وسجّل الغياب.", href: "/attendance" },
    { title: "أنشئ واجبًا أو امتحانًا", text: "الواجبات والامتحانات تصل لطلاب فصولك فقط.", href: "/homework" },
  ],
  STUDENT: [
    { title: "شاهد جدولك", text: "حصص اليوم ومواعيدها.", href: "/timetable" },
    { title: "راجع واجباتك", text: "الواجبات المطلوبة ومواعيد تسليمها.", href: "/homework" },
    { title: "تابع نتائجك وحضورك", text: "نتائج الامتحانات ونسبة حضورك.", href: "/results" },
  ],
  PARENT: [
    { title: "تابع أبناءك", text: "الحضور والنتائج لكل ابن مرتبط بحسابك.", href: "/parent" },
    { title: "راجع الواجبات", text: "حالة واجبات أبنائك دون إظهار إجابات قبل التسليم.", href: "/homework" },
    { title: "قدّم عذر غياب", text: "أرسل عذرًا لإدارة المدرسة عند الحاجة.", href: "/absence-excuses" },
  ],
};

export function RoleOnboarding() {
  const user = useAuthStore((s) => s.user);
  const { branding } = usePlatformBranding();
  const [hidden, setHidden] = useState(true);
  const [done, setDone] = useState<string[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  const key = user ? `onboarding:${user.id}:${user.role}` : null;

  // Load this user's saved state when the signed-in user appears/changes
  // (adjust-state-during-render pattern; no effect, no flash of the card
  // for a user who already dismissed it).
  if (key && key !== loadedKey) {
    setLoadedKey(key);
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as { dismissed?: boolean; done?: string[] };
        setHidden(Boolean(parsed.dismissed));
        setDone(Array.isArray(parsed.done) ? parsed.done : []);
      } else {
        setHidden(false);
        setDone([]);
      }
    } catch {
      setHidden(false);
      setDone([]);
    }
  }

  if (!user || hidden) return null;
  const steps = STEPS[user.role];
  if (!steps) return null;

  const persist = (nextDone: string[], dismissed: boolean) => {
    setDone(nextDone);
    setHidden(dismissed);
    try {
      if (key) localStorage.setItem(key, JSON.stringify({ dismissed, done: nextDone }));
    } catch {
      /* device storage unavailable — card simply reappears next visit */
    }
  };

  return (
    <section aria-label="دليل البدء" className="card relative overflow-hidden p-5 sm:p-6">
      <button
        type="button"
        onClick={() => persist(done, true)}
        aria-label="إخفاء دليل البدء"
        className="absolute end-3 top-3 grid h-10 w-10 place-items-center rounded-full text-ink-500 transition hover:bg-paper-muted hover:text-ink"
      >
        <X size={18} />
      </button>
      <div className="flex items-center gap-2 pe-10">
        <Compass size={20} className="shrink-0 text-accent" aria-hidden="true" />
        <h2 className="font-display text-lg font-bold">{branding.copy_texts.dashboard_onboarding_title}</h2>
        <span className="text-xs font-semibold text-ink-500">
          {formatNumber(done.length)} من {formatNumber(steps.length)}
        </span>
      </div>
      <p className="mt-1 text-sm leading-7 text-ink-500">
        {branding.copy_texts.dashboard_onboarding_text}
      </p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        {steps.map((step) => {
          const checked = done.includes(step.href);
          return (
            <li key={step.href} className="rounded-2xl border border-line bg-paper-muted/40 p-4">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    persist(
                      e.target.checked ? [...done, step.href] : done.filter((h) => h !== step.href),
                      false,
                    )
                  }
                  className="mt-1 h-5 w-5 shrink-0 accent-violet-700"
                />
                <span>
                  <span className={`block font-bold ${checked ? "text-ink-500 line-through" : ""}`}>
                    {step.title}
                  </span>
                  <span className="mt-0.5 block text-sm leading-6 text-ink-500">{step.text}</span>
                </span>
              </label>
              <Link
                href={step.href}
                className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-accent-dark transition hover:bg-paper-muted"
              >
                {checked ? <Check size={16} aria-hidden="true" /> : null}
                افتح الصفحة <ArrowLeft size={15} aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
