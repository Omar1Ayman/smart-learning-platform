"use client";
import { formatNumber } from "@/lib/utils/numbers";

import { zodResolver } from "@hookform/resolvers/zod";
import { FormHint } from "@/components/ui/FormHint";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/States";
import {
  createPlatformTenant,
  getDemoRequest,
  listPlatformPlans,
} from "@/lib/api/platformAdmin";
import { toastError, toastSuccess } from "@/lib/utils/toast";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { formatMoney } from "@/lib/utils/currency";

const schema = z.object({
  tenant_name: z.string().min(2, "اسم المؤسسة قصير جدًا").max(255),
  owner_email: z.string().email("بريد إلكتروني غير صالح"),
  owner_password: z.string().min(10, "10 أحرف على الأقل"),
  owner_first_name: z.string().optional(),
  owner_last_name: z.string().optional(),
  // Explicit access choice — no default; Omar must pick one.
  access_mode: z.enum(["TRIAL_15", "TRIAL_CUSTOM", "PAID", "NONE"], {
    message: "اختر نوع الوصول أولًا",
  }),
  trial_days: z.coerce.number().int().min(1).max(365).optional(),
  billing_cycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
  contact_email: z.string().email().optional().or(z.literal("")),
  internal_notes: z.string().optional(),
  plan_key: z.string().min(1, "اختر باقة الاشتراك — لا توجد باقة مجانية"),
}).refine(
  (v) => v.access_mode !== "TRIAL_CUSTOM" || (v.trial_days ?? 0) >= 1,
  { message: "حدّد عدد أيام الفترة التجريبية المخصصة", path: ["trial_days"] }
);

type Values = z.output<typeof schema>;

function NewTenantForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const demoId = searchParams.get("demo");
  const queryClient = useQueryClient();
  const { branding } = usePlatformBranding();
  const [serverError, setServerError] = useState<string | null>(null);
  const prefilledFor = useRef<string | null>(null);

  const demoQuery = useQuery({
    queryKey: ["platform-demo-request", demoId],
    queryFn: () => getDemoRequest(demoId as string),
    enabled: Boolean(demoId),
  });
  const plansQuery = useQuery({
    queryKey: ["platform-plans"],
    queryFn: listPlatformPlans,
  });
  const plans = (plansQuery.data?.results ?? []).filter(
    (p) => p.is_active && p.key !== "free"
  );
  const demo = demoQuery.data;

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, Values>({
    resolver: zodResolver(schema),
    defaultValues: { plan_key: "", billing_cycle: "MONTHLY" },
  });

  // Prefill everything the requester already told us — approving a demo
  // request should not mean re-typing their data from scratch.
  useEffect(() => {
    if (!demo || prefilledFor.current === demo.id) return;
    prefilledFor.current = demo.id;
    const [firstName, ...rest] = demo.contact_name.trim().split(/\s+/);
    const notes = [
      `محول من طلب عرض (${demo.contact_name} · ${demo.phone})`,
      demo.num_students ? `عدد الطلاب المتوقع: ${demo.num_students}` : "",
      demo.desired_plan_name ? `الباقة المطلوبة: ${demo.desired_plan_name}` : "",
      demo.message,
    ]
      .filter(Boolean)
      .join(" — ");
    reset({
      tenant_name: demo.school_name,
      owner_email: demo.email,
      owner_password: "",
      owner_first_name: firstName ?? "",
      owner_last_name: rest.join(" "),
      billing_cycle: demo.billing_cycle ?? "MONTHLY",
      contact_email: demo.email,
      internal_notes: notes,
      plan_key: demo.desired_plan_key || "",
    });
  }, [demo, reset]);

  const selectedAccessMode = watch("access_mode");
  const selectedPlanKey = watch("plan_key");
  const selectedPlan = plans.find((p) => p.key === selectedPlanKey);
  const desiredPlanUnavailable =
    Boolean(demo?.desired_plan_key) &&
    plansQuery.isSuccess &&
    !plans.some((p) => p.key === demo?.desired_plan_key);

  const mutation = useMutation({
    mutationFn: (values: Values) =>
      createPlatformTenant({
        ...values,
        trial_days:
          values.access_mode === "TRIAL_CUSTOM" ? values.trial_days : undefined,
        demo_request_id: demoId ?? undefined,
      }),
    onSuccess: (t) => {
      queryClient.invalidateQueries({ queryKey: ["platform-tenants"] });
      queryClient.invalidateQueries({ queryKey: ["platform-metrics"] });
      queryClient.invalidateQueries({ queryKey: ["platform-demo-requests"] });
      toastSuccess(
        t.plan_name
          ? `تم إنشاء المؤسسة: ${t.name} على باقة ${t.plan_name}`
          : `تم إنشاء المؤسسة: ${t.name}`
      );
      router.push(`/platform/tenants/${t.id}`);
    },
    onError: (err) => {
      toastError(err, "تعذّر إنشاء المؤسسة.");
      setServerError(null);
    },
  });

  if (demoId && demoQuery.isLoading) return <Spinner />;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            إنشاء مؤسسة جديدة
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            ينشأ حساب مالك المؤسسة معها، ويُفعَّل الوصول فقط وفق نوع الاشتراك الذي تختاره.
          </p>
        </div>
        <Button
          variant="ghost"
          onClick={() =>
            router.push(demoId ? "/platform/demo-requests" : "/platform/tenants")
          }
        >
          → رجوع
        </Button>
      </div>

      {demoId && demoQuery.isError && (
        <p className="mb-4 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">
          تعذّر تحميل بيانات طلب العرض، يمكنك إدخال البيانات يدويًا.
        </p>
      )}

      {demo && (
        <div className="card mb-4 p-4 text-sm text-ink-700">
          <p className="font-medium text-ink">
            اعتماد طلب عرض: {demo.school_name}
          </p>
          <p className="mt-1 text-ink-400">
            {demo.contact_name} · {demo.email} · {demo.phone}
            {demo.num_students ? ` · ${formatNumber(demo.num_students)} طالب` : ""}
          </p>
          {demo.desired_plan_name && (
            <p className="mt-1">
              الباقة التي اختارها: {demo.desired_plan_name}
              {demo.desired_price_monthly &&
              Number(demo.desired_price_monthly) > 0
                ? ` — ${formatMoney(demo.desired_price_monthly, demo.desired_currency)}/شهر`
                : ""}
            </p>
          )}
          <p className="mt-1 text-ink-400">
            البيانات التالية مملوءة من الطلب — راجعها وعدّل ما يلزم، وعند
            الإنشاء سيُعلَّم الطلب كـ«تم التحويل» ويُنشأ الاشتراك بالباقة
            المختارة.
          </p>
          {(demo.status === "CONVERTED" || demo.status === "DECLINED") && (
            <p className="mt-2 rounded-lg bg-danger/5 px-3 py-2 text-danger">
              {demo.status === "CONVERTED"
                ? "تم تحويل هذا الطلب إلى مؤسسة بالفعل."
                : "هذا الطلب مرفوض ولا يمكن تحويله."}
            </p>
          )}
          {desiredPlanUnavailable && (
            <p className="mt-2 rounded-lg bg-danger/5 px-3 py-2 text-danger">
              الباقة التي اختارها مقدّم الطلب لم تعد متاحة، اختر باقة أخرى
              قبل الإنشاء.
            </p>
          )}
        </div>
      )}

      <form
        onSubmit={handleSubmit((v) => mutation.mutate(v))}
        className="card flex flex-col gap-4 p-6"
        noValidate
      >
            <FormHint className="sm:col-span-full">بعد الإنشاء ستُنشأ المؤسسة وحساب مالكها، وستنتقل إلى صفحة المؤسسات لمتابعة اشتراكها وتجربتها وإعداداتها.</FormHint>
        <Input
          label="اسم المؤسسة"
          placeholder="مثال: مدرسة النيل الدولية"
          error={errors.tenant_name?.message}
          {...register("tenant_name")}
        />

        <div className="rounded-lg border border-line bg-ink-50/30 p-4">
          <p className="mb-3 text-sm font-medium text-ink-700">بيانات المالك</p>
          <div className="flex flex-col gap-3">
            <Input
              label="البريد الإلكتروني"
              type="email"
              autoComplete="off"
              error={errors.owner_email?.message}
              {...register("owner_email")}
            />
            <Input
              label="كلمة المرور المبدئية"
              type="password"
              autoComplete="new-password"
              error={errors.owner_password?.message}
              {...register("owner_password")}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="الاسم الأول"
                error={errors.owner_first_name?.message}
                {...register("owner_first_name")}
              />
              <Input
                label="اسم العائلة"
                error={errors.owner_last_name?.message}
                {...register("owner_last_name")}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-ink-700">
            باقة الاشتراك <span className="text-danger">*</span>
          </label>
          <select
            className="rounded-lg border border-line bg-paper-elevated px-3 py-2 text-sm outline-none focus:border-ink"
            {...register("plan_key")}
          >
            <option value="">اختر الباقة…</option>
            {plans.map((p) => (
              <option key={p.id} value={p.key}>
                {p.name}
                {Number(p.price_monthly) > 0
                  ? ` — ${formatMoney(p.price_monthly, p.currency)}/شهر`
                  : ""}
                {p.max_students ? ` · حتى ${formatNumber(p.max_students)} طالب` : ""}
              </option>
            ))}
          </select>
          {errors.plan_key && (
            <p className="text-xs text-danger">{errors.plan_key.message}</p>
          )}
        </div>

        <fieldset className="rounded-lg border border-line bg-ink-50/30 p-4">
          <legend className="px-1 text-sm font-medium text-ink-700">
            نوع الوصول عند الإنشاء <span className="text-danger">*</span>
          </legend>
          <p className="mb-3 text-xs text-ink-400">
            اختر نوع الوصول صراحةً؛ لا تُمنح فترة تجريبية تلقائيًا.
          </p>
          <div className="flex flex-col gap-2">
            {(
              [
                {
                  value: "TRIAL_15",
                  label: `فترة تجريبية افتراضية (${formatNumber(branding.trial_default_days)} يومًا)`,
                  hint: `يبدأ المالك فورًا على الباقة المختارة لمدة ${formatNumber(branding.trial_default_days)} يومًا، ثم يتوقف الوصول حتى تفعّل الاشتراك.`,
                },
                {
                  value: "TRIAL_CUSTOM",
                  label: "فترة تجريبية بعدد أيام مخصص",
                  hint: `حدّد عدد الأيام بنفسك، بحد أقصى ${formatNumber(branding.trial_max_days)} يومًا.`,
                },
                {
                  value: "PAID",
                  label: "اشتراك مدفوع فورًا دون فترة تجريبية",
                  hint: "يبدأ الاشتراك المدفوع من اليوم للمدة المختارة.",
                },
                {
                  value: "NONE",
                  label: "دون فترة تجريبية — يبقى الوصول موقوفًا حتى التفعيل",
                  hint: "يُنشأ حساب المؤسسة والمالك، لكن لا وصول لأي مستخدم حتى تفعّل الاشتراك من صفحة الفوترة.",
                },
              ] as const
            ).filter((option) => branding.trial_enabled || (option.value !== "TRIAL_15" && option.value !== "TRIAL_CUSTOM")).map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-2 rounded-lg border border-line bg-paper-elevated px-3 py-2 text-sm"
              >
                <input
                  type="radio"
                  value={option.value}
                  className="mt-1"
                  {...register("access_mode")}
                />
                <span>
                  <span className="font-medium text-ink">{option.label}</span>
                  <span className="block text-xs text-ink-400">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.access_mode && (
            <p className="mt-2 text-xs text-danger">{errors.access_mode.message}</p>
          )}
          {selectedAccessMode === "TRIAL_CUSTOM" && (
            <div className="mt-3">
              <Input
                label="عدد أيام الفترة التجريبية"
                type="number"
                min={1}
                max={branding.trial_max_days}
                error={errors.trial_days?.message}
                {...register("trial_days")}
              />
            </div>
          )}
          {selectedAccessMode === "PAID" && (
            <div className="mt-3 flex flex-col gap-1.5">
              <label className="text-sm font-medium text-ink-700">
                مدة الاشتراك المدفوع
              </label>
              <select
                className="rounded-lg border border-line bg-paper-elevated px-3 py-2 text-sm outline-none focus:border-ink"
                {...register("billing_cycle")}
              >
                <option value="MONTHLY">شهر (30 يومًا)</option>
                <option value="YEARLY">سنة (365 يومًا)</option>
              </select>
              {selectedPlan && (
                <p className="text-xs text-ink-400">
                  سيبدأ اشتراك {selectedPlan.name} المدفوع فورًا.
                </p>
              )}
            </div>
          )}
        </fieldset>

        <Input
          label="البريد الإلكتروني للتواصل (اختياري)"
          type="email"
          error={errors.contact_email?.message}
          {...register("contact_email")}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-ink-700">
            ملاحظات داخلية (اختياري)
          </label>
          <textarea
            rows={3}
            placeholder="مثال: عميل من إحالة، دفع سنوي مقدمًا..."
            className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink"
            {...register("internal_notes")}
          />
        </div>

        {serverError && (
          <p className="rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">
            {serverError}
          </p>
        )}

        <Button
          type="submit"
          disabled={
            mutation.isPending ||
            demo?.status === "CONVERTED" ||
            demo?.status === "DECLINED"
          }
          className="mt-2 w-full"
        >
          {mutation.isPending
            ? "جارٍ الإنشاء..."
            : demo
              ? "اعتماد وإنشاء المؤسسة"
              : "إنشاء المؤسسة"}
        </Button>
      </form>
    </div>
  );
}

export default function NewTenantPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <NewTenantForm />
    </Suspense>
  );
}
