"use client";

import { CheckCircle2 } from "lucide-react";

/** Compact benefits strip so auth/demo forms are never a lonely form on
 *  mobile (desktop already has the split branding panel). */
export function MobileBenefits({ items }: { items: string[] }) {
  return (
    <ul className="mb-6 grid gap-2 lg:hidden" aria-label="مزايا المنصة">
      {items.map((item) => (
        <li
          key={item}
          className="flex items-center gap-2 rounded-xl border border-line bg-paper-elevated px-3 py-2.5 text-sm text-ink-700"
        >
          <CheckCircle2 size={16} className="shrink-0 text-brand-violet dark:text-teal-300" aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}
