"use client";
import { formatYear } from "@/lib/utils/numbers";
import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { PlatformLogo } from "./PlatformLogo";

const PLATFORM_LINKS = [
  { href: "/about", key: "nav_about" },
  { href: "/#features", key: "nav_features" },
  { href: "/#roles", key: "roles_eyebrow" },
  { href: "/#pricing", key: "nav_pricing" },
  { href: "/#faq", key: "nav_faq" },
  { href: "/request-demo", key: "nav_demo" },
  { href: "/login", key: "nav_login" },
] as const;

export function LandingFooter() {
  const { branding } = usePlatformBranding();
  return (
    <footer className="bg-[#11184d] text-white dark:bg-[#050b1d]">
      <div className="mx-auto grid w-full max-w-[90rem] gap-10 px-3 py-14 sm:px-6 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] lg:px-8 lg:gap-12">
        {/* Brand */}
        <div className="min-w-0">
          <Link href="/" className="inline-flex items-center gap-3">
            <PlatformLogo logoUrl={branding.logo_url} primaryColor={branding.primary_color} size={42} />
            <span className="font-display text-xl font-bold">{branding.platform_name}</span>
          </Link>
          <p className="mt-5 max-w-md text-sm leading-7 text-white/70">
{branding.footer_text}
          </p>
          {(branding.contact_email || branding.contact_phone) && (
          <ul className="mt-5 space-y-2 text-sm text-white/70">
            {branding.contact_email && (
            <li>
              <a
                href={`mailto:${branding.contact_email}`}
                className="inline-flex items-center gap-2 transition-colors hover:text-white"
              >
                <Mail size={15} aria-hidden="true" />
                <bdi dir="ltr">{branding.contact_email}</bdi>
              </a>
            </li>
            )}
            {branding.contact_phone && (
              <li>
                <a
                  href={`tel:${branding.contact_phone}`}
                  className="inline-flex items-center gap-2 transition-colors hover:text-white"
                >
                  <Phone size={15} aria-hidden="true" />
                  <bdi dir="ltr">{branding.contact_phone}</bdi>
                </a>
              </li>
            )}
          </ul>
          )}
          {branding.social_links.length>0 && <ul className="mt-4 flex flex-wrap gap-2">{branding.social_links.map(l=><li key={l.detail}><a href={l.detail} target="_blank" rel="noreferrer" className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-bold hover:bg-white/10">{l.title}</a></li>)}</ul>}
        </div>

        {/* Platform links */}
        <nav aria-label="روابط المنصة" className="md:justify-self-center">
          <p className="mb-4 text-sm font-bold">{branding.copy_texts.footer_platform_heading}</p>
          <ul className="space-y-3 text-sm text-white/70">
            {PLATFORM_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="transition-colors hover:text-white">
                  {branding.copy_texts[l.key]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Legal & support */}
        {/* justify-self-end = far left in RTL, so the short legal column
            anchors the left edge instead of leaving that third empty */}
        <nav aria-label="روابط قانونية ودعم" className="md:justify-self-end">
          <p className="mb-4 text-sm font-bold">{branding.copy_texts.footer_legal_heading}</p>
          <ul className="space-y-3 text-sm text-white/70">
            <li>
              <Link href="/legal/privacy" className="transition-colors hover:text-white">
                {branding.copy_texts.footer_privacy}
              </Link>
            </li>
            <li>
              <Link href="/legal/terms" className="transition-colors hover:text-white">
                {branding.copy_texts.footer_terms}
              </Link>
            </li>
            <li>
              {branding.contact_email ? (
                <a href={`mailto:${branding.contact_email}`} className="transition-colors hover:text-white">
                  {branding.copy_texts.footer_contact}
                </a>
              ) : (
                <Link href="/request-demo" className="transition-colors hover:text-white">
                  {branding.copy_texts.footer_contact}
                </Link>
              )}
            </li>
            <li>
              <Link href="/forgot-password" className="transition-colors hover:text-white">
                {branding.copy_texts.footer_reset}
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-[90rem] flex-col items-center justify-between gap-3 px-3 py-6 text-xs text-white/70 sm:flex-row sm:px-6 lg:px-8">
          <p>
            © {formatYear(new Date().getFullYear())} {branding.platform_name}. جميع الحقوق محفوظة.
          </p>
          <p className="flex items-center gap-4">
            <Link href="/legal/privacy" className="transition-colors hover:text-white">{branding.copy_texts.footer_privacy}</Link>
            <Link href="/legal/terms" className="transition-colors hover:text-white">{branding.copy_texts.footer_terms}</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
