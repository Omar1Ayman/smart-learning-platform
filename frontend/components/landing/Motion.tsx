"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * Landing-page motion primitives.
 * - Reveal: IntersectionObserver scroll-reveal (stagger via `delay`).
 * - AnimatedCounter: counts up when scrolled into view.
 * - RotatingWord: cycles words in the hero headline.
 * All three respect prefers-reduced-motion (final state immediately),
 * and the matching CSS in globals.css (.lp-*) does the same.
 */

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function Reveal({
  children,
  delay = 0,
  variant = "up",
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  /** stagger delay in ms */
  delay?: number;
  variant?: "up" | "start" | "end" | "zoom";
  className?: string;
  as?: "div" | "section" | "article" | "li" | "span";
}) {
  const ref = useRef<HTMLElement | null>(null);
  // Content is visible by default (SSR / no-JS / observer failure).
  // Only elements still below the viewport get "armed" (hidden) after
  // mount, so a section can never be left ghosted or low-contrast.
  const [armed, setArmed] = useState(false);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) return; // already visible: leave as-is
    setArmed(true);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
          }
        }
      },
      { threshold: 0, rootMargin: "0px 0px -5% 0px" },
    );
    observer.observe(el);
    // Safety net: never leave armed content hidden.
    const fallback = window.setTimeout(() => setInView(true), 4000);
    return () => {
      observer.disconnect();
      window.clearTimeout(fallback);
    };
  }, []);

  const variantClass =
    variant === "start"
      ? "lp-reveal-start"
      : variant === "end"
        ? "lp-reveal-end"
        : variant === "zoom"
          ? "lp-reveal-zoom"
          : "";

  return (
    <Tag
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ref={ref as any}
      className={`lp-reveal ${variantClass} ${armed ? "lp-armed" : ""} ${inView ? "lp-in" : ""} ${className}`}
      style={{ "--lp-delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

export function AnimatedCounter({
  value,
  suffix = "",
  className = "",
}: {
  value: number;
  suffix?: string;
  /** Kept for API compatibility; the final value is shown immediately so
   *  readers never see a false interim number while counting up. */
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
  interval = 2400,
  className = "",
}: {
  words: string[];
  interval?: number;
  className?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (words.length < 2 || prefersReducedMotion()) return;
    const id = window.setInterval(
      () => setIndex((i) => (i + 1) % words.length),
      interval,
    );
    return () => window.clearInterval(id);
  }, [words.length, interval]);

  return (
    <span className={`lp-word ${className}`} aria-live="off">
      <span key={index} className="lp-word-in inline-block">
        {words[index]}
      </span>
    </span>
  );
}
