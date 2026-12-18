"use client";

/** Contextual hint telling the user where this form leads / what happens
 * next, so no form sits lonely without explaining its destination. */
export function FormHint({
  title = "إلى أين يأخذك هذا النموذج؟",
  children,
  className = "",
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="note"
      className={`rounded-xl border border-brand-violet/30 bg-brand-violet/10 px-4 py-3 text-sm leading-7 text-ink-700 ${className}`}
    >
      <span className="font-bold text-ink">{title} </span>
      {children}
    </div>
  );
}
