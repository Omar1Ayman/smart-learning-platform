/** Shared Arabic number formatting (Arabic-Indic digits, ar-EG) so every
 * screen shows one numeral system. Percent/fraction strings are wrapped
 * in Unicode bidi isolates (LRI…PDI) so RTL paragraphs cannot visually
 * reverse them («8/2» for 2/8, «%45» for 45%). */

const LRI = "\u2066";
const PDI = "\u2069";

export function isolateBidi(text: string): string {
  return `${LRI}${text}${PDI}`;
}

const FSI = "\u2068";

/** Bidi-isolate a group/class code («١ع-أ») so surrounding RTL/LTR
 * context (tables, chart axes) cannot visually reverse it. FSI takes
 * direction from the first strong character of the code itself. */
export function isolateCode(text: string | null | undefined): string {
  if (!text) return "";
  return `${FSI}${text}${PDI}`;
}

export function formatNumber(
  value: number | string | null | undefined,
  options: Intl.NumberFormatOptions = {},
): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("ar-EG", options).format(n);
}

/** 50 -> «٥٠٪», 33.333 -> «٣٣٫٣٪» (never «50.00%»). */
export function formatPercent(
  value: number | string | null | undefined,
  maximumFractionDigits = 1,
): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  // Not Intl style:"percent": ar-EG renders its sign as the doubled
  // sequence «٪؜». Build it manually with one Arabic percent sign.
  const text = `${new Intl.NumberFormat("ar-EG", {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(n)}٪`;
  return isolateBidi(text);
}

/** 2, 8 -> «٢/٨» in that visual order even inside RTL text. */
export function formatFraction(
  numerator: number | string,
  denominator: number | string,
): string {
  return isolateBidi(`${formatNumber(numerator)}/${formatNumber(denominator)}`);
}
