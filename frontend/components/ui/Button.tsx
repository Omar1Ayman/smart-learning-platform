"use client";

import { forwardRef } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** Full width — replaces `className="w-full"` pattern. */
  block?: boolean;
}

const variants: Record<Variant, string> = {
  primary:
    "bg-gradient-to-l from-brand-blue to-brand-violet text-white shadow-[0_12px_28px_-14px_rgba(124,58,237,.8)] hover:brightness-110 disabled:from-ink-400 disabled:to-ink-400",
  secondary:
    "bg-paper-elevated text-ink border border-line hover:bg-paper-muted disabled:text-ink-400",
  ghost:
    "bg-transparent text-ink hover:bg-paper-muted",
  danger:
    "bg-danger text-white hover:opacity-90 disabled:opacity-50",
};

const sizes: Record<Size, string> = {
  sm: "px-2.5 py-1 text-xs gap-1",
  md: "min-h-11 px-5 py-2.5 text-sm gap-2",
  lg: "px-6 py-3 text-base gap-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", block = false, className = "", ...props }, ref) => (
    <button
      ref={ref}
      className={`inline-flex items-center justify-center rounded-xl font-bold transition-colors disabled:cursor-not-allowed ${sizes[size]} ${variants[variant]} ${block ? "w-full" : ""} ${className}`}
      {...props}
    />
  )
);
Button.displayName = "Button";