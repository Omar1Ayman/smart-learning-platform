import { formatNumber } from "./numbers";

type ArabicForms = {
  zero: string;
  one: string;
  two: string;
  few: string;
  many: string;
};

/** Correct Arabic count phrasing: 1 -> «محاولة», 2 -> «محاولتان» (the dual
 * already carries the number; «2 محاولتان» / «2 أبناء» are wrong),
 * 3-10 -> «٥ محاولات», 11+ -> «٣٠ يومًا». Digits are Arabic-Indic. */
export function arabicPlural(n: number, f: ArabicForms): string {
  if (n === 0) return f.zero;
  if (n === 1) return f.one;
  if (n === 2) return f.two;
  if (n >= 3 && n <= 10) return `${formatNumber(n)} ${f.few}`;
  return `${formatNumber(n)} ${f.many}`;
}
