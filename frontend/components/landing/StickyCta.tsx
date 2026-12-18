"use client";

import Link from "next/link";

/**
 * Mobile sticky CTA bar. Pages using it must reserve bottom padding
 * (pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-0 on <main>)
 * so the bar never covers card/footer content.
 * Hierarchy: one primary (request demo), one secondary outline (login).
 */
export function StickyCta({ primaryColor }: { primaryColor: string }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper-elevated/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
      <div className="mx-auto flex max-w-lg gap-3">
        <Link
          href="/request-demo"
          className="flex min-h-12 flex-[2] items-center justify-center rounded-2xl font-bold text-white active:scale-[.98]"
          style={{ background: primaryColor }}
        >
          اطلب عرضًا توضيحيًا
        </Link>
        <Link
          href="/login"
          className="flex min-h-12 flex-1 items-center justify-center rounded-2xl border border-line font-bold active:scale-[.98]"
        >
          تسجيل الدخول
        </Link>
      </div>
    </div>
  );
}
