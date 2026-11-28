import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary:
    "bg-ink text-white hover:bg-ink-700 dark:bg-accent dark:text-[#111827] dark:hover:bg-accent-dark",
  secondary:
    "border border-line bg-paper-elevated text-ink hover:bg-paper-muted",
  ghost: "bg-transparent text-ink hover:bg-paper-muted",
  danger: "bg-danger text-white hover:opacity-90",
};

const sizes: Record<Size, string> = {
  sm: "gap-1 px-2.5 py-1 text-xs",
  md: "gap-2 px-4 py-2 text-sm",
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
      className={`inline-flex items-center justify-center rounded-lg font-medium transition-colors ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
