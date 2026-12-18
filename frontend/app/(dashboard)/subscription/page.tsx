"use client";

import { useAuthStore } from "@/lib/auth/store";
import { useBilling, useFeatures, useUsage } from "@/lib/hooks/useBilling";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import type { MyPlan, UsageItem } from "@/lib/api/billing";
import { ErrorState, Spinner } from "@/components/ui/States";

const STATUS_META: Record<
  MyPlan["status"],
  { label: string; style: string; hint: string }
> = {
  NO_SUBSCRIPTION: {
    label: "لا يوجد اشتراك مفعّل",
    style: "bg-danger/10 text-danger",
    hint: "لم تُفعَّل باقة لمؤسستك بعد. تواصل مع إدارة المنصة لتفعيل الاشتراك أو الفترة التجريبية.",
  },
  TRIALING: {
    label: "فترة تجريبية",
    style: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    hint: "أنت في الفترة التجريبية التي حددتها إدارة المنصة. جدّد قبل انتهائها حتى لا يتوقف الوصول.",
  },
  ACTIVE: {
    label: "نشط",
    style: "bg-success/10 text-success",
    hint: "اشتراكك مفعّل ومؤسستك تعمل بكامل صلاحيات الباقة.",
  },
  PAST_DUE: {
    label: "متأخر السداد",
    style: "bg-accent/15 text-accent-dark dark:text-accent-light",
    hint: "توجد مستحقات متأخرة على الاشتراك. تواصل مع إدارة المنصة لتسويتها قبل إيقاف الوصول.",
  },
  CANCELED: {
    label: "ملغي",
    style: "bg-danger/10 text-danger",
    hint: "الاشتراك ملغي. بيانات مؤسستك محفوظة، وتواصل مع إدارة المنصة لإعادة التفعيل.",
  },
  PAUSED: {
    label: "موقوف مؤقتًا",
    style: "bg-accent/15 text-accent-dark dark:text-accent-light",
    hint: "الاشتراك موقوف مؤقتًا من إدارة المنصة. تواصل معها لمعرفة سبب الإيقاف وإعادة التفعيل.",
  },
};

const FEATURE_LABELS: Record<string, string> = {
  bulk_grading: "التصحيح الجماعي",
  advanced_analytics: "التحليلات والتقارير المتقدمة",
  parent_portal: "بوابة ولي الأمر",
  custom_branding: "الهوية المخصصة (الاسم والشعار والألوان)",
  bulk_import: "الاستيراد الجماعي",
  attendance: "الحضور والغياب",
  api_access: "الوصول البرمجي API",
  priority_support: "الدعم المميز",
};

const USAGE_META: {
  key: "max_students" | "max_teachers" | "max_storage_mb" | "max_assessments_per_month";
  label: string;
  icon: string;
}[] = [
  { key: "max_students", label: "الطلاب", icon: "🎓" },
  { key: "max_teachers", label: "المعلمون", icon: "👩‍🏫" },
  { key: "max_storage_mb", label: "مساحة التخزين", icon: "🗄️" },
  { key: "max_assessments_per_month", label: "الامتحانات شهريًا", icon: "📝" },
];

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("ar-EG", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
}

function daysUntil(value: string | null): number | null {
  if (!value) return null;
  const diff = new Date(value).getTime() - Date.now();
  return Number.isNaN(diff) ? null : Math.ceil(diff / 86_400_000);
}

function formatAmount(key: string, value: number): string {
  if (key === "max_storage_mb") {
    return value >= 1024
      ? `${(value / 1024).toLocaleString("ar-EG", { maximumFractionDigits: 1 })} جيجابايت`
      : `${value.toLocaleString("ar-EG")} ميجابايت`;
  }
  return value.toLocaleString("ar-EG");
}

function UsageBar({
  metaKey,
  label,
  icon,
  item,
  showCurrent = true,
}: {
  metaKey: string;
  label: string;
  icon: string;
  item: UsageItem;
  showCurrent?: boolean;
}) {
  const unlimited = item.max === null;
  const max = item.max ?? 0;
  const pct = unlimited
    ? 0
    : max === 0
      ? 100
      : Math.min(100, Math.round((item.current / max) * 100));
  const barColor =
    pct >= 100 ? "bg-danger" : pct >= 80 ? "bg-accent" : "bg-brand-violet";
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-ink">
          {icon} {label}
        </p>
        {!showCurrent ? null : unlimited ? (
          <span className="rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-bold text-success">
            غير محدود
          </span>
        ) : (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              pct >= 100
                ? "bg-danger/10 text-danger"
                : pct >= 80
                  ? "bg-accent/15 text-accent-dark dark:text-accent-light"
                  : "bg-ink-50 text-ink-700"
            }`}
          >
            {pct.toLocaleString("ar-EG")}٪
          </span>
        )}
      </div>
      {showCurrent ? (
        <p className="mt-2 text-sm text-ink-500">
          <span className="font-display text-xl font-bold tabular-nums text-ink">
            {formatAmount(metaKey, item.current)}
          </span>{" "}
          {unlimited
            ? "مستخدم حاليًا — بلا حد أقصى في باقتك"
            : `من ${formatAmount(metaKey, item.max ?? 0)}`}
        </p>
      ) : (
        <p className="mt-2 text-sm text-ink-500">
          الحد الأقصى:{" "}
          <span className="font-display text-xl font-bold tabular-nums text-ink">
            {unlimited ? "غير محدود" : formatAmount(metaKey, item.max ?? 0)}
          </span>
        </p>
      )}
      {!unlimited && showCurrent && (
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-ink-50"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`استخدام ${label}`}
        >
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      {!unlimited && showCurrent && pct >= 100 && (
        <p className="mt-2 text-xs font-medium text-danger">
          وصلت إلى الحد الأقصى لباقتك — تواصل مع إدارة المنصة للترقية.
        </p>
      )}
      {!unlimited && showCurrent && pct >= 80 && pct < 100 && (
        <p className="mt-2 text-xs font-medium text-accent-dark dark:text-accent-light">
          اقتربت من الحد الأقصى لباقتك.
        </p>
      )}
    </div>
  );
}

export default function SubscriptionPage() {
  const user = useAuthStore((s) => s.user);
  const tenantName = user?.tenant?.name;
  const { branding } = usePlatformBranding();
  const planQuery = useBilling();
  const usageQuery = useUsage();
  const featuresQuery = useFeatures();

  if (planQuery.isLoading) return <Spinner />;
  if (planQuery.isError || !planQuery.data) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <h1 className="font-display text-2xl font-bold text-ink">الاشتراك والباقة</h1>
        <ErrorState message="تعذّر تحميل بيانات الاشتراك. إن كنت مسؤولًا (ADMIN) فقد لا تكون صلاحية عرض الفوترة مفعّلة لحسابك — اطلب من مالك المؤسسة أو إدارة المنصة تفعيلها." />
        <button
          type="button"
          onClick={() => void planQuery.refetch()}
          className="self-start rounded-lg border border-line px-4 py-2 text-sm font-bold text-ink hover:bg-ink-50"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  const my = planQuery.data;
  const status = STATUS_META[my.status];
  const endDate = my.trial.is_in_trial
    ? my.trial.ends_at
    : my.current_period_end;
  const remaining = daysUntil(endDate);
  // Usage/features endpoints are not exempt when access has lapsed, so
  // fall back to the limits/features embedded in billing/me.
  const usage: Record<string, UsageItem> = usageQuery.data
    ? { ...usageQuery.data }
    : Object.fromEntries(
      USAGE_META.map(({ key }) => [
        key,
        { current: 0, max: my.limits[key] ?? null, unit: "" },
      ]),
    );
  const usageUnavailable = !usageQuery.data;
  const features = featuresQuery.data?.features ?? my.features;
  const featureEntries = Object.entries(features).sort(([a], [b]) =>
    (FEATURE_LABELS[a] ?? a).localeCompare(FEATURE_LABELS[b] ?? b, "ar"),
  );

  const contactSubject = encodeURIComponent(
    `تجديد/ترقية اشتراك ${tenantName ?? "مؤسستي"}`,
  );
  const contactBody = encodeURIComponent(
    `مرحبًا إدارة المنصة،\nأتواصل بخصوص اشتراك مؤسسة «${tenantName ?? ""}»` +
      (my.plan ? ` (الباقة الحالية: ${my.plan.name})` : "") +
      ` — الحالة: ${status.label}` +
      (endDate ? `، ينتهي في ${formatDate(endDate)}` : "") +
      `.\nأرغب في التجديد/الترقية، برجاء إرسال التفاصيل.`,
  );
  const mailto = branding.contact_email
    ? `mailto:${branding.contact_email}?subject=${contactSubject}&body=${contactBody}`
    : null;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink">الاشتراك والباقة</h1>
        <p className="mt-1 text-sm text-ink-400">
          {tenantName ? `اشتراك «${tenantName}» في المنصة` : "اشتراك مؤسستك في المنصة"}
          {" — "}الباقة والحالة والحدود والمزايا في مكان واحد.
        </p>
      </div>

      {/* Access state */}
      <div
        className={`rounded-xl border p-4 ${
          my.access.has_access
            ? "border-success/30 bg-success/5"
            : "border-danger/30 bg-danger/5"
        }`}
        role="status"
      >
        <p className="text-sm font-bold text-ink">
          {my.access.has_access ? "✅ الوصول مفعّل" : "⛔ الوصول موقوف حاليًا"}
        </p>
        <p className="mt-1 text-sm leading-6 text-ink-500">
          {my.access.message || status.hint}
        </p>
      </div>

      {/* Plan card */}
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold text-ink-400">الباقة الحالية</p>
            <h2 className="mt-1 font-display text-3xl font-bold text-ink">
              {my.plan?.name ?? "بدون باقة"}
            </h2>
            {my.plan?.description && (
              <p className="mt-1 max-w-xl text-sm leading-6 text-ink-500">
                {my.plan.description}
              </p>
            )}
            {my.is_implicit && (
              <p className="mt-2 text-xs text-ink-400">
                هذه حدود افتراضية مؤقتة حتى تعتمد إدارة المنصة باقة رسمية لمؤسستك.
              </p>
            )}
          </div>
          <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${status.style}`}>
            {status.label}
          </span>
        </div>

        {my.plan && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-ink-50/60 p-3">
              <p className="text-[11px] font-bold text-ink-400">السعر الشهري</p>
              <p className="mt-1 font-display text-lg font-bold text-ink">
                {Number(my.plan.price_monthly).toLocaleString("ar-EG")}{" "}
                {my.plan.currency === "EGP" ? "ج.م." : my.plan.currency}
              </p>
            </div>
            <div className="rounded-xl bg-ink-50/60 p-3">
              <p className="text-[11px] font-bold text-ink-400">السعر السنوي</p>
              <p className="mt-1 font-display text-lg font-bold text-ink">
                {Number(my.plan.price_yearly).toLocaleString("ar-EG")}{" "}
                {my.plan.currency === "EGP" ? "ج.م." : my.plan.currency}
              </p>
            </div>
            <div className="rounded-xl bg-ink-50/60 p-3">
              <p className="text-[11px] font-bold text-ink-400">
                {my.trial.is_in_trial ? "تنتهي الفترة التجريبية في" : "ينتهي الاشتراك الحالي في"}
              </p>
              <p className="mt-1 font-display text-lg font-bold text-ink">
                {formatDate(endDate)}
              </p>
              {remaining !== null && (
                <p
                  className={`mt-0.5 text-xs font-medium ${
                    remaining < 0
                      ? "text-danger"
                      : remaining <= 7
                        ? "text-accent-dark dark:text-accent-light"
                        : "text-ink-400"
                  }`}
                >
                  {remaining < 0
                    ? `انتهى منذ ${Math.abs(remaining).toLocaleString("ar-EG")} يوم`
                    : remaining === 0
                      ? "ينتهي اليوم"
                      : `متبقٍ ${remaining.toLocaleString("ar-EG")} يوم`}
                </p>
              )}
            </div>
            <div className="rounded-xl bg-ink-50/60 p-3">
              <p className="text-[11px] font-bold text-ink-400">التجديد</p>
              <p className="mt-1 text-sm font-bold leading-6 text-ink">
                {my.cancel_at_period_end
                  ? "سيتوقف الاشتراك بنهاية الفترة الحالية ولن يُجدَّد"
                  : "يُجدَّد بالاتفاق مع إدارة المنصة قبل تاريخ الانتهاء"}
              </p>
            </div>
          </div>
        )}

        {/* Renew / contact — no in-platform payment exists, say so plainly */}
        <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2">
            {mailto && (
              <a
                href={mailto}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-paper transition-colors hover:bg-ink-700"
              >
                {my.status === "ACTIVE" || my.status === "TRIALING"
                  ? "طلب التجديد أو الترقية"
                  : "التواصل مع إدارة المنصة للتفعيل"}
              </a>
            )}
            {branding.contact_phone && (
              <a
                href={`tel:${branding.contact_phone}`}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-ink-50"
              >
                اتصال بإدارة المنصة
              </a>
            )}
          </div>
          <p className="text-xs leading-5 text-ink-400">
            التجديد والترقية يتمّان من خلال إدارة المنصة مباشرة — لا يوجد دفع
            إلكتروني داخل المنصة حاليًا، ولن نطلب منك إدخال بيانات بطاقة هنا.
          </p>
        </div>
      </div>

      {/* Usage vs limits */}
      <section>
        <h2 className="mb-1 font-display text-lg font-bold text-ink">الاستخدام والحدود</h2>
        <p className="mb-3 text-xs text-ink-400">
          {usageUnavailable
            ? "الحدود القصوى لباقتك (أرقام الاستخدام الحالية غير متاحة الآن — قد تظهر بعد إعادة تفعيل الوصول)."
            : "استهلاك مؤسستك الحالي مقارنة بحدود الباقة."}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {USAGE_META.map((meta) =>
            usage[meta.key] ? (
              <UsageBar
                key={meta.key}
                metaKey={meta.key}
                label={meta.label}
                icon={meta.icon}
                item={usage[meta.key]}
                showCurrent={!usageUnavailable}
              />
            ) : null,
          )}
        </div>
      </section>

      {/* Features */}
      <section className="card p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold text-ink">مزايا باقتك</h2>
        <p className="mb-4 mt-1 text-xs text-ink-400">
          المزايا المفعّلة لمؤسستك الآن، وما يحتاج ترقية باقة لتفعيله.
        </p>
        {featureEntries.length === 0 ? (
          <p className="text-sm text-ink-400">لا توجد مزايا مسجلة لهذه الباقة بعد.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {featureEntries.map(([key, enabled]) => (
              <li
                key={key}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm ${
                  enabled ? "bg-success/5 text-ink" : "bg-ink-50/60 text-ink-400"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    enabled ? "bg-success/15 text-success" : "bg-ink-100 text-ink-400"
                  }`}
                >
                  {enabled ? "✓" : "✕"}
                </span>
                <span className="flex-1 font-medium">
                  {FEATURE_LABELS[key] ?? key.replace(/_/g, " ")}
                </span>
                <span className="text-[11px] font-bold">
                  {enabled ? "مفعّلة" : "تحتاج ترقية"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
