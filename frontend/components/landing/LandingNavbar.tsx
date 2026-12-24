"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { PlatformLogo } from "./PlatformLogo";
import { useAuthStore } from "@/lib/auth/store";
import { usePlatformBranding } from "@/lib/api/platformBranding";

const LINKS = [
  { href: "/about", key: "nav_about" },
  { href: "/#tour", key: "nav_tour" },
  { href: "/#features", key: "nav_features" },
  { href: "/#how-it-works", key: "nav_how" },
  { href: "/#pricing", key: "nav_pricing" },
  { href: "/#faq", key: "nav_faq" },
] as const;

export function LandingNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const status = useAuthStore((s) => s.status);
  const isPlatformAdmin = useAuthStore((s) => s.user?.is_platform_admin ?? false);
  const { branding } = usePlatformBranding();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMobileMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const dashboardHref = isPlatformAdmin ? "/platform" : "/dashboard";

  return (
    <header
      className={`sticky top-0 z-50 w-full border-b transition-colors ${
        scrolled
          ? "border-line bg-paper-elevated/90 backdrop-blur-md shadow-sm"
          : "border-transparent bg-paper/80 backdrop-blur-sm"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-5 sm:py-4">
        <Link href="/" className="flex min-w-0 items-center gap-2">
          <PlatformLogo logoUrl={branding.logo_url} primaryColor={branding.primary_color} size={38} />
          <span className="min-w-0 truncate font-display text-[15px] font-extrabold leading-tight text-ink sm:text-base">{branding.platform_name}</span>
        </Link>

        <nav className="hidden items-center gap-5 xl:flex 2xl:gap-6" aria-label="التنقل الرئيسي">
          {LINKS.map((l) => (
            <Link 
              key={l.href} 
              href={l.href} 
              className="whitespace-nowrap text-sm font-medium text-ink-700 transition-colors hover:text-ink"
            >
              {branding.copy_texts[l.key]}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {status === "anonymous" && (
            <Link
              href="/login"
              className="hidden whitespace-nowrap text-sm font-medium text-ink-700 hover:text-ink xl:inline-block"
            >
              {branding.copy_texts.nav_login}
            </Link>
          )}
          {status === "authenticated" && (
            <Link
              href={dashboardHref}
              className="hidden whitespace-nowrap text-sm font-bold text-ink-700 hover:text-ink xl:inline-block"
            >
              لوحتي
            </Link>
          )}
          <Link
            href="/request-demo"
            className="hidden min-h-11 items-center justify-center whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold text-white transition-transform active:scale-95 sm:inline-flex" style={{ background: branding.primary_color }}
          >
            {branding.copy_texts.nav_demo}
          </Link>
          <button
            type="button"
            aria-label={mobileMenuOpen ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={mobileMenuOpen}
            aria-controls="landing-mobile-navigation"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink hover:bg-ink-50 xl:hidden"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {mobileMenuOpen && (
        <nav
          id="landing-mobile-navigation"
          className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-line bg-paper-elevated px-4 py-3 sm:px-6 xl:hidden"
        >
          <div className="mx-auto flex max-w-7xl flex-col gap-1">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-50"
              >
                {branding.copy_texts[link.key]}
              </Link>
            ))}
            <Link
              href="/request-demo"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-bold text-ink hover:bg-ink-50"
            >
              {branding.copy_texts.nav_demo}
            </Link>
            {status === "anonymous" && (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-50"
              >
                {branding.copy_texts.nav_login}
              </Link>
            )}
            {status === "authenticated" && (
              <Link
                href={dashboardHref}
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-bold text-ink hover:bg-ink-50"
              >
                لوحتي
              </Link>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}