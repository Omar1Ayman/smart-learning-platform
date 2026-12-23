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

/** Parse an API date/datetime. Date-only values («2026-08-10») are read
 * as local calendar dates so a timezone shift cannot move the day. */
function parseApiDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  const d = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** «2026-08-10» -> «١٠ أغسطس ٢٠٢٦» (never raw ISO on screen). */
export function formatDate(
  value: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" },
): string {
  const d = parseApiDate(value);
  if (!d) return "—";
  return new Intl.DateTimeFormat("ar-EG", options).format(d);
}

export function formatDateTime(
  value: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  },
): string {
  const d = parseApiDate(value);
  if (!d) return "—";
  return new Intl.DateTimeFormat("ar-EG", options).format(d);
}

/** Datetime or bare clock («09:30:00») -> Arabic-Indic time. */
export function formatTime(
  value: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" },
): string {
  if (typeof value === "string") {
    const clock = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim());
    if (clock) {
      const d = new Date(2000, 0, 1, Number(clock[1]), Number(clock[2]));
      return new Intl.DateTimeFormat("ar-EG", options).format(d);
    }
  }
  const d = parseApiDate(value);
  if (!d) return "—";
  return new Intl.DateTimeFormat("ar-EG", options).format(d);
}

/** Year without thousands separator: 2026 -> «٢٠٢٦» (never «٢٬٠٢٦»/«2026»). */
export function formatYear(value: number | string | null | undefined): string {
  return formatNumber(value, { useGrouping: false });
}

const AR_DIGITS = ["٠","١","٢","٣","٤","٥","٦","٧","٨","٩"];
/** Localize Latin numerals/percents embedded in backend free text
 *  («حضوره 40%» -> «حضوره ٤٠٪», «43.8%» -> «٤٣٫٨٪»). Only digit runs,
 *  decimal points between digits and % signs are touched. */
export function localizeNumbersInText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/(\d)\.(\d)/g, "$1٫$2")
    .replace(/\d/g, (d) => AR_DIGITS[Number(d)])
    .replace(/%/g, "٪");
}

/** Display digits Arabic-Indic inside an editable field («9» -> «٩»,
 * «9.5» -> «٩٫٥») while state/API keep Western digits. */
export function localizeDigits(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/(\d)\.(\d)/g, "$1٫$2")
    .replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
}

/** Parse a field that may contain Arabic-Indic digits back to the
 * Western-digit string the API expects («٩٫٥» -> «9.5»). */
export function toLatinDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/٬/g, "");
}
