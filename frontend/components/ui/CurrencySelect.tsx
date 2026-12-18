"use client";

import { COMMON_CURRENCIES, normalizeCurrency } from "@/lib/utils/currency";

/** Currency picker: common currencies by Arabic name, plus any other
 * ISO 4217 code typed as three Latin letters (EGP, SAR, USD, ...). */
export function CurrencySelect({
  label,
  value,
  onChange,
  hint,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (code: string) => void;
  hint?: string;
  disabled?: boolean;
}) {
  const code = normalizeCurrency(value) || value.toUpperCase();
  const known = COMMON_CURRENCIES.some((c) => c.code === code);
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-700">
      {label}
      <span className="flex gap-2">
        <select
          disabled={disabled}
          value={known ? code : "__other__"}
          onChange={(e) => {
            if (e.target.value !== "__other__") onChange(e.target.value);
          }}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-paper-elevated px-3"
          aria-label={`${label} — العملات الشائعة`}
        >
          {COMMON_CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label} ({c.code})
            </option>
          ))}
          <option value="__other__">عملة أخرى…</option>
        </select>
        <input
          disabled={disabled}
          dir="ltr"
          value={code}
          maxLength={3}
          pattern="[A-Za-z]{3}"
          onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
          className="min-h-11 w-20 rounded-lg border border-line bg-paper-elevated px-3 text-center font-mono uppercase"
          aria-label={`${label} — رمز العملة`}
          placeholder="EGP"
        />
      </span>
      {hint && <span className="text-xs font-normal leading-5 text-ink-500">{hint}</span>}
    </label>
  );
}
