"use client";

import type { ReactNode } from "react";

/**
 * Landing primitives — intentionally motion-free.
 * Content is visible immediately on every public page: no scroll-reveal,
 * no fade-in, no opacity animation (washed-out/ghosted sections were the
 * complaint). Reveal is kept as a plain wrapper so call sites stay stable.
 */

export function Reveal({
  children,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  /** Accepted for call-site compatibility; no stagger animation is applied. */
  delay?: number;
  variant?: "up" | "start" | "end" | "zoom";
  className?: string;
  as?: "div" | "section" | "article" | "li" | "span";
}) {
  return <Tag className={className}>{children}</Tag>;
}

export function AnimatedCounter({
  value,
  suffix = "",
  className = "",
}: {
  value: number;
  suffix?: string;
  duration?: number;
  className?: string;
}) {
  return (
    <span className={className}>
      {new Intl.NumberFormat("ar-EG").format(value)}
      {suffix}
    </span>
  );
}

export function RotatingWord({
  words,
  className = "",
}: {
  words: string[];
  interval?: number;
  className?: string;
}) {
  return <span className={className}>{words[0]}</span>;
}
