"use client";

import Link from "next/link";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { useAuthStore } from "@/lib/auth/store";

/**
 * Exam-only layout — NO sidebar, NO topbar.
 *
 * Rationale: exam pages must be distraction-free and fullscreen-friendly.
 * Hiding the sidebar via CSS from the dashboard layout would be fragile
 * (any future layout change breaks the exam view). A dedicated route
 * group is the correct Next.js pattern.
 *
 * AuthGuard still wraps the page — authentication is enforced.
 */
function StudentOnly({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  // Frontend role guard (backend enforces too): only a STUDENT may sit an exam.
  if (user && user.role !== "STUDENT") {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-xl font-bold text-ink">هذه الصفحة للطلاب فقط</h1>
        <p className="text-sm text-ink-500">
          دخول الامتحان متاح لحساب الطالب صاحب المحاولة فقط.
        </p>
        <Link
          href="/dashboard"
          className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white"
        >
          العودة إلى لوحة التحكم
        </Link>
      </main>
    );
  }
  return <>{children}</>;
}

export default function ExamLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <StudentOnly>
        <div className="school-ruled min-h-screen">
          <div className="school-stripe h-1.5" aria-hidden="true" />
          {children}
        </div>
      </StudentOnly>
    </AuthGuard>
  );
}