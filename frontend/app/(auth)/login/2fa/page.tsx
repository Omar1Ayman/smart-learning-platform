"use client";

import { safeReturnTo } from "@/lib/auth/navigation";
import { FormHint } from "@/components/ui/FormHint";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/auth/store";
import { verifyTwoFactorLogin } from "@/lib/api/twoFactor";
import { toastError } from "@/lib/utils/toast";
import { PlatformLogo } from "@/components/landing/PlatformLogo";
import { MobileBenefits } from "@/components/landing/MobileBenefits";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { ShieldCheck } from "lucide-react";

export default function LoginTwoFactorPage() {
  const router = useRouter();
  const pendingToken = useAuthStore((s) => s.pending2faToken);
  const setAuth = useAuthStore((s) => s.setAuth);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const { branding } = usePlatformBranding();

  useEffect(() => {
    if (!pendingToken) router.replace("/login");
  }, [pendingToken, router]);

  const mutation = useMutation({
    mutationFn: () => verifyTwoFactorLogin(pendingToken!, code),
    onSuccess: async (data) => {
      const { data: me } = await apiClient.get("/auth/me/", {
        headers: { Authorization: `Bearer ${data.access}` },
      });

      // C-8 FIX: pass session_id so /settings/sessions identifies this
      // device. Previously ignored → always null → sessions page broken.
      setAuth(data.access, me, data.session_id ?? null);
      const requestedReturnTo = new URLSearchParams(
        window.location.search,
      ).get("returnTo");
      router.replace(
        safeReturnTo(requestedReturnTo, me) ??
          (me.is_platform_admin ? "/platform" : "/dashboard"),
      );
    },
    onError: (err) => toastError(err, "الرمز غير صحيح أو منتهي الصلاحية."),
  });

  if (!pendingToken) return null;

  return (
    <main className="grid min-h-screen bg-paper lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex" style={{ background: `linear-gradient(155deg, #0b1e4b 0%, ${branding.primary_color} 55%, #7c3aed 135%)` }}>
        <Link href="/" className="inline-flex items-center gap-3">
          <PlatformLogo logoUrl={branding.logo_url} primaryColor={branding.primary_color} size={42} className="ring-1 ring-white/30" />
          <span className="font-display text-xl font-bold">{branding.platform_name}</span>
        </Link>
        <div className="mx-auto w-full max-w-md">
          <ShieldCheck size={40} aria-hidden="true" />
          <h2 className="mt-4 font-display text-4xl font-bold leading-tight">{branding.copy_texts.auth_twofa_title}</h2>
          <p className="mt-4 leading-8 text-white/80">{branding.copy_texts.auth_twofa_subtitle}</p>
        </div>
        <p className="text-sm text-white/70">اتصال عبر HTTPS وصلاحيات بحسب الدور</p>
      </aside>
      <div className="flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <MobileBenefits items={["رمز تطبيق المصادقة يتجدد دوريًا", "رموز الاسترداد بديل عند فقدان الهاتف"]} />
      <div className="card w-full p-8">
        <h1 className="font-display text-xl font-bold text-ink">{branding.copy_texts.auth_twofa_title}</h1>
        <p className="mt-1 text-sm text-ink-400">
          {useRecovery
            ? "أدخل أحد رموز الاسترداد التي حفظتها عند الإعداد"
            : "أدخل الرمز المكوّن من ٦ أرقام من تطبيق المصادقة"}
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim()) return;
            mutation.mutate();
          }}
          className="mt-6 flex flex-col gap-4"
          noValidate
        >
            <FormHint className="sm:col-span-full">بعد إدخال الرمز الصحيح ستكمل تسجيل الدخول وتنتقل إلى اللوحة الخاصة بدورك.</FormHint>
          {useRecovery ? (
            <Input
              label="رمز الاسترداد"
              placeholder="XXXX-XXXX-XXXX-XXXX"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              autoComplete="off"
            />
          ) : (
            <Input
              label="الرمز"
              placeholder="123456"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              autoComplete="one-time-code"
            />
          )}

          <Button
            type="submit"
            disabled={mutation.isPending || code.length < 6}
            className="w-full"
          >
            {mutation.isPending ? "جارٍ التحقق…" : branding.copy_texts.auth_twofa_button}
          </Button>

          <button
            type="button"
            onClick={() => {
              setUseRecovery(!useRecovery);
              setCode("");
            }}
            className="text-xs text-ink-400 hover:text-ink"
          >
            {useRecovery ? "استخدام رمز تطبيق المصادقة" : "استخدام رمز استرداد بدلًا من ذلك"}
          </button>

          <Link href="/login" className="text-center text-xs text-ink-400 hover:text-ink">
            العودة إلى تسجيل الدخول
          </Link>
        </form>
      </div>
      </div>
      </div>
    </main>
  );
}