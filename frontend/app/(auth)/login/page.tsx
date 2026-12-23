"use client";

import { safeReturnTo } from "@/lib/auth/navigation";
import { FormHint } from "@/components/ui/FormHint";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AlertCircle, ArrowRight, ShieldCheck, CheckCircle2, GraduationCap, Smartphone, Building2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/auth/store";
import { loginSchema, type LoginFormValues } from "@/lib/validation/schemas";
import type { AxiosError } from "axios";
import { PlatformLogo } from "@/components/landing/PlatformLogo";
import { ProductMock } from "@/components/landing/ProductMock";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { CampusSkyline, MobileCampusBanner } from "@/components/landing/CampusScene";

interface LoginResponse {
  access: string;
  session_id?: string;
  requires_2fa?: boolean;
  twofa_token?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [serverError, setServerError] = useState<string | null>(null);
  const { branding } = usePlatformBranding();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginFormValues, event?: React.BaseSyntheticEvent) {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    setServerError(null);

    try {
      const { data } = await apiClient.post<LoginResponse>("/auth/login/", values);

      const requestedReturnTo = new URLSearchParams(
        window.location.search,
      ).get("returnTo");

      if (data.requires_2fa && data.twofa_token) {
        useAuthStore.getState().setPending2faToken(data.twofa_token);
        const suffix = requestedReturnTo
          ? `?returnTo=${encodeURIComponent(requestedReturnTo)}`
          : "";
        router.replace(`/login/2fa${suffix}`);
        return;
      }

      if (!data.access) {
        setServerError("استجابة غير متوقعة من السيرفر. حاول مرة أخرى.");
        return;
      }

      const { data: me } = await apiClient.get("/auth/me/", {
        headers: { Authorization: `Bearer ${data.access}` },
      });

      setAuth(data.access, me, data.session_id ?? null);
      router.replace(
        safeReturnTo(requestedReturnTo, me) ??
          (me.is_platform_admin ? "/platform" : "/dashboard"),
      );
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { detail?: unknown } }>;
      const status = axiosErr?.response?.status;
      const detail = axiosErr?.response?.data?.error?.detail;

      if (status === 429) {
        const retryAfter = Number(
          axiosErr?.response?.headers?.["retry-after"] ??
            (typeof detail === "string" ? detail.match(/(\d+)\s*second/)?.[1] : undefined),
        );
        const wait =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? retryAfter >= 90
              ? `حوالي ${Math.ceil(retryAfter / 60)} دقيقة`
              : `${Math.ceil(retryAfter)} ثانية`
            : "بضع دقائق";
        setServerError(
          `محاولات تسجيل دخول فاشلة كثيرة. انتظر ${wait} ثم حاول مرة أخرى، أو اطلب رابط إعادة تعيين من إدارة مؤسستك.`,
        );
      } else if (status === 401) {
        setServerError("بيانات الدخول غير صحيحة. تأكد من البريد أو رقم الجوال أو كود الطالب وكلمة المرور.");
      } else if (status === 403) {
        setServerError(
          typeof detail === "string"
            ? detail
            : "هذا الحساب غير مفعّل حاليًا أو لا يملك صلاحية الدخول."
        );
      } else if (!axiosErr?.response) {
        setServerError(
          "تعذّر الاتصال بالسيرفر. تأكد من اتصالك بالإنترنت وحاول مجدداً."
        );
      } else {
        setServerError(
          typeof detail === "string"
            ? detail
            : "تعذّر تسجيل الدخول. حاول مرة أخرى."
        );
      }
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-screen bg-paper">

      {/* ============ LEFT SIDE: Branding Panel (Desktop Only) ============ */}
      {/* No max-h/overflow clipping: panel grows with the page so the
          preview card is never cut off at the viewport bottom. */}
      <div className="relative hidden w-1/2 flex-col justify-between gap-5 p-8 text-white lg:flex xl:p-10" style={{ background: `linear-gradient(155deg, #0b1e4b 0%, ${branding.primary_color} 55%, #7c3aed 135%)` }}>
        {/* Abstract Background Glow */}
        <div className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-white/10 blur-[120px]" />

        {/* Logo & Back Link */}
        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3 hover:opacity-80 transition-opacity">
            <PlatformLogo logoUrl={branding.logo_url} primaryColor={branding.primary_color} size={42} className="ring-1 ring-white/30" />
            <span className="text-xl font-bold font-display text-white">
              {branding.platform_name}
            </span>
          </Link>
        </div>

        {/* Value Proposition */}
        <div className="relative z-10 mx-auto w-full max-w-xl">
          <h2 className="mb-4 font-display text-3xl font-bold leading-snug xl:text-4xl">
            {branding.copy_texts.auth_login_panel_title}
          </h2>
          <p className="mb-5 text-base leading-relaxed text-white/85 xl:text-lg">
            {branding.copy_texts.auth_login_panel_subtitle}
          </p>
          {/* Narrower white card, centred with balanced margins */}
          <div className="mx-auto mb-5 w-full max-w-[20rem] px-2">
            <ProductMock compact platformName={branding.platform_name} logoUrl={branding.logo_url} primaryColor={branding.primary_color} />
          </div>

          <div className="space-y-3 text-sm xl:text-base">
            {[
              "بيانات كل مؤسسة معزولة عن غيرها",
              "دخول الطالب بكود، والمعلم وولي الأمر برقم الجوال",
              "واجهة عربية متجاوبة مع الجوال والحاسوب",
            ].map((feature) => (
              <div key={feature} className="flex items-center gap-3 text-white/90">
                <CheckCircle2 className="text-cyan-200" size={20} />
                <span>{feature}</span>
              </div>
            ))}
          </div>
        </div>

        <CampusSkyline primaryColor={branding.primary_color} className="relative z-10 mx-auto mt-2 hidden h-16 w-full max-w-md xl:block" />
        {/* Footer */}
        <div className="relative z-10 flex items-center gap-2 text-sm text-white/85">
          <ShieldCheck size={16} />
          <span>اتصال عبر HTTPS وصلاحيات بحسب الدور</span>
        </div>
      </div>

      {/* ============ RIGHT SIDE: Login Form ============ */}
      <div className="relative flex w-full flex-col justify-center px-6 py-10 sm:px-12 lg:w-1/2 lg:px-24">
        {/* Mobile branding (panel is desktop-only) */}
        <div className="mx-auto mb-8 flex w-full max-w-md items-center justify-between lg:hidden">
          <Link href="/" className="inline-flex items-center gap-3">
            <PlatformLogo logoUrl={branding.logo_url} primaryColor={branding.primary_color} size={40} />
            <span className="font-display text-lg font-bold">{branding.platform_name}</span>
          </Link>
          <Link href="/" className="inline-flex items-center text-sm font-medium text-ink-500 hover:text-ink">
            <ArrowRight size={16} className="ml-1" />
            الرئيسية
          </Link>
        </div>

        <div className="w-full max-w-md mx-auto space-y-8">
          <MobileCampusBanner primaryColor={branding.primary_color} title={branding.copy_texts.auth_login_panel_title} />

          <div className="text-center lg:text-start">
            <h1 className="text-3xl font-bold font-display text-ink">{branding.copy_texts.auth_login_title}</h1>
            <p className="mt-2 text-ink-500">
              {branding.copy_texts.auth_login_subtitle}
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <FormHint className="sm:col-span-full">بعد تسجيل الدخول ستنتقل مباشرة إلى اللوحة الخاصة بدورك: مالك المؤسسة أو الإدارة أو المعلم أو الطالب أو ولي الأمر.</FormHint>
            <Input
              label="البريد الإلكتروني أو رقم الجوال أو كود الطالب"
              type="text"
              placeholder="name@school.com · +9665XXXXXXXX · STU-1234"
              dir="auto"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              hint="الطالب: استخدم كود الطالب الذي استلمته من المؤسسة. المعلم وولي الأمر والإدارة: رقم الجوال أو البريد الإلكتروني المسجل في الحساب."
              error={errors.identifier?.message}
              {...register("identifier")}
            />

            <div className="space-y-1">
              <Input
                label="كلمة المرور"
                type="password"
                placeholder="أدخل كلمة المرور"
                autoComplete="current-password"
                error={errors.password?.message}
                {...register("password")}
              />
              <div className="flex justify-end">
                <Link
                  href="/forgot-password"
                  className="text-sm font-medium text-brand-violet hover:underline dark:text-cyan-300"
                >
                  نسيت كلمة المرور؟
                </Link>
              </div>
            </div>

            {/* Enhanced Error Alert */}
            {serverError && (
              <div className="flex items-start gap-3 p-4 text-sm rounded-xl bg-danger/10 border border-danger/20 text-danger">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <p className="font-medium leading-relaxed">{serverError}</p>
              </div>
            )}

            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-12 w-full text-base font-bold shadow-lg"
            >
              {isSubmitting ? "جارٍ التحقق…" : branding.copy_texts.auth_login_button}
            </Button>
          </form>

          <div className="grid grid-cols-3 gap-3" aria-label="طرق الدخول حسب الدور">
            {[
              { icon: GraduationCap, t: "الطالب", d: "كود الطالب" },
              { icon: Smartphone, t: "المعلم / ولي الأمر", d: "رقم الجوال" },
              { icon: Building2, t: "المالك / الإدارة", d: "البريد أو رقم الجوال" },
            ].map((r) => (
              <div key={r.t} className="rounded-2xl border border-line bg-paper-elevated p-3 text-center">
                <r.icon size={20} className="mx-auto" style={{ color: branding.primary_color }} />
                <p className="mt-2 text-xs font-bold">{r.t}</p>
                <p className="mt-0.5 text-[11px] text-ink-500">{r.d}</p>
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-line text-center">
            <p className="text-sm text-ink-500">
              {branding.copy_texts.auth_no_account}{" "}
              <Link href="/request-demo" className="font-bold text-brand-violet hover:underline dark:text-cyan-300">
                {branding.copy_texts.nav_demo}
              </Link>
            </p>
          </div>

        </div>
      </div>

    </main>
  );
}