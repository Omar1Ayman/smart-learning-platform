"use client";
import { formatDate } from "@/lib/utils/numbers";

import { Glyph } from "@/components/ui/Glyph";
import Link from "next/link";
import { useAuthStore } from "@/lib/auth/store";

/**
 * Mandatory-2FA notice for the platform admin and tenant OWNERs.
 * Driven by the `two_factor_*` fields on /auth/me/ (and login):
 *  - grace: warn, with the deadline when the backend provides one.
 *  - enforce: the backend blocks other endpoints until 2FA is on, so
 *    point straight at the security settings page (`href` differs
 *    between the school dashboard and the platform shell).
 */
export function TwoFactorEnforcementBanner({ href }: { href: string }) {
  const user = useAuthStore((s) => s.user);

  if (!user?.two_factor_required || user.two_factor_enabled) return null;

  const enforcing = user.two_factor_enforcement === "enforce";
  const deadline = user.two_factor_enforce_after
    ? formatDate(user.two_factor_enforce_after, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  return (
    <div className="mb-4 flex items-start gap-3 rounded-lg border border-accent/40 bg-accent/10 px-4 py-3">
      <Glyph name="🔒" size={18} />
      <div className="flex-1">
        <p className="text-sm font-bold text-ink">
          {enforcing
            ? "فعّل المصادقة الثنائية لمتابعة استخدام المنصة"
            : "المصادقة الثنائية إلزامية لحسابك"}
        </p>
        <p className="mt-0.5 text-xs text-ink">
          {enforcing
            ? "حسابك من الحسابات الإدارية، ولن تتمكن من استخدام باقي أقسام المنصة قبل تفعيل المصادقة الثنائية (2FA)."
            : deadline
              ? `فعّل المصادقة الثنائية (2FA) قبل ${deadline}، وبعدها لن تتمكن من استخدام المنصة قبل تفعيلها.`
              : "فعّل المصادقة الثنائية (2FA) لحماية حسابك الإداري قبل أن تصبح شرطًا لاستخدام المنصة."}
        </p>
      </div>
      <Link
        href={href}
        className="shrink-0 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-paper transition-colors hover:bg-ink/80"
      >
        تفعيل الآن
      </Link>
    </div>
  );
}
