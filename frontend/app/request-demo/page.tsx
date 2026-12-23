"use client";
import { formatNumber } from "@/lib/utils/numbers";

import { zodResolver } from "@hookform/resolvers/zod";
import { FormHint } from "@/components/ui/FormHint";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { 
  CheckCircle2, 
  ArrowRight, 
  Users, 
  Clock, 
  ShieldCheck
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Input } from "@/components/ui/Input";
import { listPublicPlans } from "@/lib/api/billing";
import { submitDemoRequest } from "@/lib/api/platformAdmin";
import { PlatformLogo } from "@/components/landing/PlatformLogo";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { CampusSkyline } from "@/components/landing/CampusScene";
import { MobileBenefits } from "@/components/landing/MobileBenefits";
import { ProductMock } from "@/components/landing/ProductMock";
import { formatMoney } from "@/lib/utils/currency";

const schema = z.object({
  school_name: z.string().min(2, "اسم المؤسسة قصير جدًا").max(255),
  contact_name: z.string().min(2, "الاسم قصير جدًا").max(255),
  email: z.string().email("بريد إلكتروني غير صالح"),
  phone: z.string().min(7, "رقم الهاتف قصير جدًا").max(30),
  num_students: z.preprocess((v) => (v === "" || v === null || Number.isNaN(v) ? undefined : v), z.coerce.number().int().min(1, "عدد الطلاب يجب أن يكون 1 على الأقل").optional()),
  message: z.string().max(2000).optional(),
  plan_key: z.string().optional(),
  billing_cycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
});

type Values = z.output<typeof schema>;

function RequestDemoForm() {
  const [sent, setSent] = useState(false);
  const { branding } = usePlatformBranding();
  const searchParams = useSearchParams();
  const preselectedPlan = searchParams.get("plan") ?? "";
  const preselectedCycle =
    searchParams.get("cycle") === "yearly" ? "YEARLY" : "MONTHLY";

  // Same key/options as homepage PricingSection so arriving from pricing
  // reuses its cached catalog instead of refetching (cold backend made
  // this selector look like it had no plans at all).
  const plansQuery = useQuery({
    queryKey: ["billing", "public-plans"],
    queryFn: listPublicPlans,
    staleTime: 30 * 60 * 1000, gcTime: 60 * 60 * 1000, retry: 1,
  });
  const plans = useMemo(
    () => (plansQuery.data ?? []).filter((p) => p.key !== "free"),
    [plansQuery.data]
  );

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, Values>({
    resolver: zodResolver(schema),
    defaultValues: { plan_key: preselectedPlan, billing_cycle: preselectedCycle },
  });

  // Arriving from a pricing card (?plan=pro) preselects that plan once
  // the catalog loads, so the chosen plan/price is recorded on the lead.
  useEffect(() => {
    // Clear an unknown ?plan= value once the catalog is known.
    if (
      preselectedPlan &&
      plansQuery.isSuccess &&
      !plans.some((p) => p.key === preselectedPlan)
    ) {
      setValue("plan_key", "");
    }
  }, [preselectedPlan, plans, plansQuery.isSuccess, setValue]);

  const billingCycle = watch("billing_cycle");
  const selectedPlan = plans.find((p) => p.key === watch("plan_key"));

  const mutation = useMutation({
    mutationFn: (values: Values) =>
      submitDemoRequest({
        ...values,
        plan_key: values.plan_key || undefined,
      }),
    onSuccess: () => setSent(true),
  });

  // ============ SUCCESS STATE ============
  if (sent) {
    return (
      <main className="flex min-h-screen bg-paper items-center justify-center p-6">
        <div className="w-full max-w-lg card p-10 text-center">
          <div className="mx-auto flex items-center justify-center w-20 h-20 bg-success/10 rounded-full mb-6">
            <CheckCircle2 size={40} className="text-success" />
          </div>
          <h1 className="text-2xl font-bold font-display text-ink mb-3">
            {branding.copy_texts.demo_success_title}
          </h1>
          <p className="text-ink-500 mb-8 leading-relaxed">
            {branding.copy_texts.demo_success_text}
          </p>
          
          <div className="text-start bg-paper-muted p-6 rounded-2xl border border-line mb-8 space-y-4">
            <p className="text-sm font-bold text-ink mb-4">ماذا يحدث الآن؟</p>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-brand-violet/15 text-brand-violet dark:text-cyan-300 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">1</div>
              <div>
                <p className="text-sm font-bold text-ink">مراجعة الطلب</p>
                <p className="text-xs text-ink-500">يراجع صاحب المنصة بيانات مؤسستك والباقة التي اخترتها.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-brand-violet/15 text-brand-violet dark:text-cyan-300 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">2</div>
              <div>
                <p className="text-sm font-bold text-ink">التواصل معك</p>
                <p className="text-xs text-ink-500">يتواصل معك صاحب المنصة بالهاتف أو البريد بعد المراجعة لجدولة العرض.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-brand-violet/15 text-brand-violet dark:text-cyan-300 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">3</div>
              <div>
                <p className="text-sm font-bold text-ink">العرض التوضيحي</p>
                <p className="text-xs text-ink-500">تتعرف على المنصة من منظور مؤسستك وتطرح أسئلتك قبل قرار الاشتراك.</p>
              </div>
            </div>
          </div>

          <Link 
            href="/login" 
            className="inline-flex items-center justify-center w-full rounded-xl border border-line bg-paper px-6 py-3 text-sm font-bold text-ink transition-colors hover:bg-paper-muted"
          >
            <ArrowRight size={16} className="ml-2" />
            العودة لتسجيل الدخول
          </Link>
        </div>
      </main>
    );
  }

  // ============ FORM STATE ============
  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-screen bg-paper">
      
      {/* ============ LEFT SIDE: Value Prop (Desktop) ============ */}
      <div className="hidden lg:flex flex-col justify-between w-[45%] p-12 text-white relative overflow-hidden" style={{ background: `linear-gradient(155deg, #0b1e4b 0%, ${branding.primary_color} 55%, #7c3aed 135%)` }}>
        {/* Background Glow */}
        <div className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-white/10 blur-[120px]" />
        
        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3 hover:opacity-80 transition-opacity">
            <PlatformLogo logoUrl={branding.logo_url} primaryColor={branding.primary_color} size={42} className="ring-1 ring-white/30" />
            <span className="text-xl font-bold font-display text-white">
              {branding.platform_name}
            </span>
          </Link>
        </div>

        <div className="relative z-10 mx-auto w-full max-w-xl">
          <h2 className="text-4xl font-bold font-display leading-tight mb-6">
            {branding.copy_texts.demo_panel_title}
          </h2>
          <p className="text-white/70 text-lg leading-relaxed mb-10">
            {branding.copy_texts.demo_panel_subtitle}
          </p>
          
          <div className="space-y-5">
            {[
              { icon: Clock, text: "يقرر صاحب المنصة منح فترة تجريبية ومدتها بعد مراجعة الطلب" },
              { icon: Users, text: "بعد اعتماد الاشتراك تُجهَّز الفصول والمعلمون والطلاب داخل مؤسستك" },
              { icon: ShieldCheck, text: "بيانات كل مؤسسة معزولة عن غيرها، والصلاحيات محددة بحسب الدور" }
            ].map((f, i) => (
              <div key={i} className="flex items-center gap-3 text-white/90">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                  <f.icon className="text-cyan-200" size={16} />
                </div>
                <span className="font-medium">{f.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10">
          <div className="mx-auto mb-6 w-full max-w-[20rem] px-2"><ProductMock compact platformName={branding.platform_name} logoUrl={branding.logo_url} primaryColor={branding.primary_color} /></div>
          <CampusSkyline primaryColor={branding.primary_color} className="mx-auto block h-28 w-full max-w-md" />
          <p className="mt-3 text-sm text-white/70">منصة عربية لإدارة المؤسسة التعليمية: الطلاب والمعلمون والحضور والامتحانات والرسوم.</p>
        </div>
      </div>

      {/* ============ RIGHT SIDE: Form ============ */}
      <div className="flex w-full flex-col lg:w-[55%] px-3 py-5 sm:px-8 lg:justify-center lg:px-20 lg:py-12 relative">
        <header className="mb-6 flex items-center justify-between gap-3 lg:absolute lg:end-6 lg:top-6 lg:mb-0">
          <Link href="/" className="inline-flex min-w-0 items-center gap-2.5 lg:hidden" aria-label="العودة للرئيسية">
            <PlatformLogo logoUrl={branding.logo_url} primaryColor={branding.primary_color} size={38} />
            <span className="truncate font-display text-base font-extrabold text-ink">{branding.platform_name}</span>
          </Link>
          <span className="flex shrink-0 items-center gap-2">
            <Link href="/" className="inline-flex min-h-10 items-center gap-1 rounded-full border border-line bg-paper-elevated px-3 text-sm font-bold text-ink-600 lg:hidden">
              <ArrowRight size={15} />الرئيسية
            </Link>
            <span className="rounded-full border border-line bg-paper-elevated/90 shadow-sm"><ThemeToggle /></span>
          </span>
        </header>

        <div className="w-full max-w-lg mx-auto">
          <div className="mb-6 overflow-hidden rounded-[1.5rem] bg-gradient-to-l from-blue-700 via-indigo-700 to-violet-700 px-5 py-6 text-white shadow-[0_24px_50px_-24px_rgba(79,70,229,.8)] lg:hidden">
            <p className="font-display text-2xl font-extrabold leading-snug">{branding.copy_texts.demo_panel_title}</p>
            <p className="mt-2 text-sm leading-7 text-white/85">{branding.copy_texts.demo_panel_subtitle}</p>
          </div>
          <MobileBenefits items={[branding.copy_texts.demo_panel_subtitle, "بعد اعتماد الاشتراك تُجهَّز الفصول والمعلمون والطلاب داخل مؤسستك", "بيانات كل مؤسسة معزولة عن غيرها، والصلاحيات محددة بحسب الدور"]} />
          {searchParams.get("from") === "signup" && (
            <div className="mb-6 rounded-xl border border-brand-violet/30 bg-brand-violet/10 px-4 py-3 text-sm leading-7 text-ink-700" role="status">
              لا يتوفر تسجيل ذاتي أو باقة مجانية؛ يبدأ الاشتراك بعد مراجعة صاحب المنصة لطلبك واعتماده.
            </div>
          )}
          <div className="mb-8">
            <h1 className="text-3xl font-bold font-display text-ink">
              {branding.copy_texts.demo_title}
            </h1>
            <p className="mt-2 leading-7 text-ink-500">
              {branding.copy_texts.demo_subtitle}
            </p>
            <p className="mt-3 text-xs font-medium text-ink-500">
              الحقول المعلّمة بـ <span className="font-bold text-danger">*</span> إلزامية، وباقي الحقول اختيارية.
            </p>
          </div>

          <form
            onSubmit={handleSubmit((v) => mutation.mutate(v))}
            className="space-y-5"
            noValidate
          >
            <FormHint className="sm:col-span-full">بعد الإرسال يصل طلبك إلى قائمة طلبات صاحب المنصة لمراجعته والتواصل معك. لا ينشئ هذا النموذج حسابًا ولا يبدأ اشتراكًا أو فترة تجريبية تلقائيًا.</FormHint>
            <Input
              label="اسم المؤسسة"
              required
              placeholder="مثال: مدارس النور الأهلية"
              error={errors.school_name?.message}
              {...register("school_name")}
            />
            
            <Input
              label="اسم مسؤول التواصل"
              required
              placeholder="مثال: أحمد حسن"
              error={errors.contact_name?.message}
              {...register("contact_name")}
            />
            
            <div className="grid gap-5 sm:grid-cols-2">
              <Input
                label="البريد الإلكتروني"
                required
                type="email"
                autoComplete="email"
                dir="ltr"
                placeholder="you@school.com"
                error={errors.email?.message}
                {...register("email")}
              />
              <Input
                label="رقم الهاتف مع رمز الدولة"
                required
                type="tel"
                autoComplete="tel"
                dir="ltr"
                placeholder="+966 5X XXX XXXX / +20 1X XXXX XXXX"
                hint="اكتب رمز الدولة أولًا، مثل ‎+966‎ للسعودية أو ‎+20‎ لمصر."
                error={errors.phone?.message}
                {...register("phone")}
              />
            </div>
            
            <Input
              label="عدد الطلاب (اختياري)"
              type="number"
              placeholder="مثال: ٥٠٠"
              error={errors.num_students?.message}
              {...register("num_students")}
            />

            {/* 1) Plan first, 2) billing cycle second — stacked, clear order */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="plan_key" className="text-sm font-medium text-ink-700">
                الباقة المهتم بها (اختياري)
              </label>
              <select
                id="plan_key"
                disabled={plansQuery.isPending}
                aria-describedby="plan_key-status"
                className="w-full rounded-xl border border-line bg-paper-elevated px-4 py-3 text-sm text-ink outline-none transition-colors focus:border-brand-violet focus:ring-1 focus:ring-brand-violet disabled:opacity-60"
                {...register("plan_key")}
              >
                <option value="">
                  {plansQuery.isPending
                    ? "جارٍ تحميل الباقات…"
                    : "لم أحدد بعد — أرغب في مناقشة الباقة المناسبة"}
                </option>
                {plans.map((p) => {
                  const price =
                    billingCycle === "YEARLY" ? p.price_yearly : p.price_monthly;
                  return (
                    <option key={p.id} value={p.key}>
                      {p.name}
                      {` — ${formatMoney(price, p.currency)} ${billingCycle === "YEARLY" ? "سنويًا" : "شهريًا"}`}
                      {p.limits?.max_students
                        ? ` · حتى ${formatNumber(p.limits.max_students)} طالب`
                        : ""}
                    </option>
                  );
                })}
              </select>
              <div id="plan_key-status" aria-live="polite">
                {plansQuery.isPending && (
                  <p className="text-xs text-ink-500">جارٍ تحميل الباقات وأسعارها…</p>
                )}
                {selectedPlan && (
                  <p className="text-xs text-ink-500">
                    اخترت باقة {selectedPlan.name}، وسيصل اختيارك مع الطلب لمراجعته معك.
                  </p>
                )}
                {plansQuery.isSuccess && plans.length === 0 && (
                  <p className="text-xs text-ink-500">
                    لا توجد باقات منشورة حاليًا؛ أرسل الطلب وسنناقش خيارات الاشتراك المتاحة بعد المراجعة.
                  </p>
                )}
                {plansQuery.isError && (
                  <p className="flex flex-wrap items-center gap-2 text-xs text-danger" role="alert">
                    <span>تعذّر تحميل الباقات حاليًا؛ يمكنك إعادة المحاولة، أو إرسال الطلب ومناقشة الباقة المناسبة بعد المراجعة.</span>
                    <button
                      type="button"
                      onClick={() => void plansQuery.refetch()}
                      disabled={plansQuery.isFetching}
                      className="rounded-lg border border-line bg-paper-elevated px-2.5 py-1 font-bold text-ink disabled:opacity-60"
                    >
                      {plansQuery.isFetching ? "جارٍ إعادة المحاولة…" : "إعادة المحاولة"}
                    </button>
                  </p>
                )}
              </div>
            </div>

            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-medium text-ink-700">
                دورة الفوترة المفضلة
              </legend>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="دورة الفوترة">
                {(
                  [
                    { value: "MONTHLY", label: "شهري" },
                    { value: "YEARLY", label: "سنوي" },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border px-4 text-sm font-bold transition-colors ${
                      billingCycle === opt.value
                        ? "border-brand-violet bg-brand-violet text-white"
                        : "border-line bg-paper-elevated text-ink hover:bg-paper-muted"
                    }`}
                  >
                    <input
                      type="radio"
                      value={opt.value}
                      className="sr-only"
                      {...register("billing_cycle")}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {/* Fixed Textarea for Dark Mode */}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-ink-700">
                رسالة (اختياري)
              </label>
              <textarea
                rows={3}
                placeholder="اذكر احتياجات مؤسستك أو أسئلتك…"
                className="rounded-xl border border-line bg-paper-elevated px-4 py-3 text-sm text-ink placeholder:text-ink-400 outline-none transition-colors focus:border-brand-violet focus:ring-1 focus:ring-brand-violet resize-y min-h-[100px]"
                {...register("message")}
              />
            </div>

            {mutation.isError && (
              <div className="rounded-xl bg-danger/10 border border-danger/20 px-4 py-3 text-sm font-medium text-danger">
                تعذّر إرسال الطلب. حاول مرة أخرى، أو تواصل عبر بريد المنصة الظاهر في الصفحة الرئيسية.
              </div>
            )}

            <Button
              type="submit"
              disabled={mutation.isPending}
              className="mt-2 h-12 w-full text-base font-bold shadow-lg"
            >
              {mutation.isPending ? "جارٍ إرسال الطلب…" : branding.copy_texts.demo_button}
            </Button>

            <p className="text-center text-xs text-ink-400">
              بإرسالك للطلب، أنت توافق على <Link href="/legal/privacy" className="underline hover:text-ink">سياسة الخصوصية</Link> و <Link href="/legal/terms" className="underline hover:text-ink">شروط الاستخدام</Link>.
            </p>
          </form>

          <div className="mt-8 pt-6 border-t border-line text-center">
            <p className="text-sm text-ink-500">
              لديك حساب بالفعل؟{" "}
              <Link href="/login" className="font-bold text-brand-violet hover:underline dark:text-cyan-300">
                تسجيل الدخول
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function RequestDemoPage() {
  return (
    <Suspense>
      <RequestDemoForm />
    </Suspense>
  );
}