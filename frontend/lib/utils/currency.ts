import { formatNumber } from "./numbers";
/** Currency display helpers. Amounts always carry their own ISO code
 * from the API (plan.currency / fee row currency); nothing here assumes
 * a particular currency. */

export const COMMON_CURRENCIES: { code: string; label: string }[] = [
  { code: "EGP", label: "جنيه مصري" },
  { code: "SAR", label: "ريال سعودي" },
  { code: "USD", label: "دولار أمريكي" },
  { code: "EUR", label: "يورو" },
  { code: "GBP", label: "جنيه إسترليني" },
  { code: "AED", label: "درهم إماراتي" },
  { code: "KWD", label: "دينار كويتي" },
  { code: "QAR", label: "ريال قطري" },
  { code: "BHD", label: "دينار بحريني" },
  { code: "OMR", label: "ريال عماني" },
  { code: "JOD", label: "دينار أردني" },
  { code: "MAD", label: "درهم مغربي" },
  { code: "TND", label: "دينار تونسي" },
  { code: "DZD", label: "دينار جزائري" },
  { code: "IQD", label: "دينار عراقي" },
  { code: "LBP", label: "ليرة لبنانية" },
  { code: "TRY", label: "ليرة تركية" },
];

export function normalizeCurrency(value: string | null | undefined): string {
  const code = (value ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : "";
}

export function currencyLabel(code: string | null | undefined): string {
  const normalized = normalizeCurrency(code);
  const known = COMMON_CURRENCIES.find((c) => c.code === normalized);
  return known ? `${known.label} (${known.code})` : normalized;
}

/** Format an amount in its own currency; falls back to "amount CODE"
 * for codes Intl does not know instead of throwing or mislabeling. */
export function formatMoney(
  value: string | number | null | undefined,
  currency: string | null | undefined,
  options: { decimals?: number; latinDigits?: boolean } = {},
): string {
  const amount = Number(value) || 0;
  const code = normalizeCurrency(currency);
  if (!code) return formatNumber(amount);
  try {
    return `\u2066${new Intl.NumberFormat(options.latinDigits ? "ar-EG-u-nu-latn" : "ar-EG", {
      style: "currency",
      currency: code,
      minimumFractionDigits: options.decimals ?? 0,
      maximumFractionDigits: options.decimals ?? 2,
    }).format(amount).replace(/[\u00a0\u202f]/g, " ")}\u2069`;
  } catch {
    return `${formatNumber(amount)} ${code}`;
  }
}

