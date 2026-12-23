"use client";
import { formatDate } from "@/lib/utils/numbers";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { LockKeyhole } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/auth/store";

/**
 * School access exists only while the platform owner has set an active
 * paid subscription or an unexpired trial. When it lapses (expired
 * trial/period, suspended, canceled, not yet activated), every school
 * user sees this clear Arabic renewal/contact state instead of a
 * broken dashboard; the API enforces the same rule with 403s.
 */
export function SubscriptionGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const subscription = user?.subscription;

  // The subscription page itself stays reachable for the school
  // OWNER/ADMIN when access lapses — it is where they see the plan,
  // end date and how to renew (billing/me is exempt on the API too).
  const onSubscriptionPage =
    pathname === "/subscription" &&
    (user?.role === "OWNER" || user?.role === "ADMIN");
  if (
    !user ||
    user.is_platform_admin ||
    !subscription ||
    subscription.has_access ||
    onSubscriptionPage
  ) {
    return <>{children}</>;
  }

  const isOwner = user.role === "OWNER";
  const endDate = subscription.trial_ends_at ?? subscription.current_period_end;

  async function logout() {
    useAuthStore.getState().markIntentionalLogout();
    try {
      await apiClient.post("/auth/logout/");
    } catch {
      // Session may already be gone; clear locally regardless.
    }
    clearAuth();
    router.replace("/login");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper p-6">
      <div className="card w-full max-w-lg p-8 text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-danger/10">
          <LockKeyhole size={30} className="text-danger" aria-hidden="true" />
        </div>
        <h1 className="mb-3 font-display text-2xl font-bold text-ink">
          الوصول موقوف حاليًا
        </h1>
        <p className="leading-relaxed text-ink-500">
          {subscription.message ||
            "اشتراك مؤسستك غير مفعّل حاليًا. يرجى التواصل مع إدارة المنصة."}
        </p>
        {subscription.plan_name && (
          <p className="mt-4 text-sm text-ink-500">
            الباقة: <span className="font-bold text-ink">{subscription.plan_name}</span>
            {endDate && (
              <>
                {" "}· انتهت في{" "}
                {formatDate(endDate)}
              </>
            )}
          </p>
        )}
        <p className="mt-4 text-sm leading-relaxed text-ink-500">
          {isOwner
            ? "لتجديد الاشتراك أو تفعيله، تواصل مع إدارة المنصة وسيتم إعادة فتح حساب المؤسسة فور الاعتماد. بياناتك محفوظة كما هي."
            : "يرجى التواصل مع إدارة مدرستك، فهي المسؤولة عن تجديد اشتراك المؤسسة مع إدارة المنصة."}
        </p>
        <div className="mt-7 flex flex-col gap-3">
          {(isOwner || user.role === "ADMIN") && (
            <Link
              href="/subscription"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-paper px-6 py-3 text-sm font-bold text-ink transition-colors hover:bg-paper-muted"
            >
              عرض الاشتراك وتاريخ الانتهاء
            </Link>
          )}
          {isOwner && (
            <Link
              href="/request-demo"
              className="inline-flex items-center justify-center rounded-xl bg-ink px-6 py-3 text-sm font-bold text-paper transition-colors hover:bg-ink-700"
            >
              التواصل مع إدارة المنصة
            </Link>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center justify-center rounded-xl border border-line bg-paper px-6 py-3 text-sm font-bold text-ink transition-colors hover:bg-paper-muted"
          >
            تسجيل الخروج
          </button>
        </div>
      </div>
    </main>
  );
}
