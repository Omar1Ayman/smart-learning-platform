import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary:
    "bg-gradient-to-l from-brand-blue to-brand-violet text-white shadow-[0_12px_28px_-14px_rgba(124,58,237,.8)] hover:brightness-110",
  secondary:
    "border border-line bg-paper-elevated text-ink hover:bg-paper-muted",
  ghost: "bg-transparent text-ink hover:bg-paper-muted",
  danger: "bg-danger text-white hover:opacity-90",
};

const sizes: Record<Size, string> = {
  sm: "gap-1 px-2.5 py-1 text-xs",
  md: "min-h-11 gap-2 px-5 py-2.5 text-sm",
  lg: "gap-2 px-6 py-3 text-base",
};

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, "className"> & {
  variant?: Variant;
  size?: Size;
  className?: string;
};

/** Link styled as a button without nesting interactive elements. */
export function ButtonLink({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={`inline-flex items-center justify-center rounded-xl font-bold transition-colors ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
