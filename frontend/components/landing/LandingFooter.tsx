"use client";
import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { PlatformLogo } from "./PlatformLogo";

const PLATFORM_LINKS = [
  { href: "/about", label: "عن المنصة" },
  { href: "/#features", label: "المميزات" },
  { href: "/#roles", label: "تجربة كل دور" },
  { href: "/#pricing", label: "الباقات والأسعار" },
  { href: "/#faq", label: "الأسئلة الشائعة" },
  { href: "/request-demo", label: "اطلب عرضًا توضيحيًا" },
  { href: "/login", label: "تسجيل الدخول" },
];

export function LandingFooter() {
  const { branding: raw } = usePlatformBranding();
  const branding = { ...raw, contact_email: /@gmail\.com$/i.test(raw.contact_email || "") ? "" : raw.contact_email };
  return (
    <footer className="bg-[#11184d] text-white dark:bg-[#0a1a2e]">
      <div className="mx-auto grid max-w-7xl gap-10 px-3 sm:px-5 py-14 md:grid-cols-4 lg:gap-8">
        {/* Brand */}
        <div className="md:col-span-2">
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
        <nav aria-label="روابط المنصة">
          <p className="mb-4 text-sm font-bold">المنصة</p>
          <ul className="space-y-3 text-sm text-white/70">
            {PLATFORM_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="transition-colors hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Legal & support */}
        <nav aria-label="روابط قانونية ودعم">
          <p className="mb-4 text-sm font-bold">قانوني ودعم</p>
          <ul className="space-y-3 text-sm text-white/70">
            <li>
              <Link href="/legal/privacy" className="transition-colors hover:text-white">
                سياسة الخصوصية
              </Link>
            </li>
            <li>
              <Link href="/legal/terms" className="transition-colors hover:text-white">
                شروط الاستخدام
              </Link>
            </li>
            <li>
              {branding.contact_email ? (
                <a href={`mailto:${branding.contact_email}`} className="transition-colors hover:text-white">
                  تواصل معنا
                </a>
              ) : (
                <Link href="/request-demo" className="transition-colors hover:text-white">
                  تواصل معنا
                </Link>
              )}
            </li>
            <li>
              <Link href="/forgot-password" className="transition-colors hover:text-white">
                استعادة كلمة المرور
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-3 sm:px-5 py-6 text-xs text-white/50 sm:flex-row">
          <p>
            <bdi dir="ltr">© {new Date().getFullYear()}</bdi> {branding.platform_name}. كل الحقوق محفوظة.
          </p>
          <p className="flex items-center gap-4">
            <Link href="/legal/privacy" className="transition-colors hover:text-white">الخصوصية</Link>
            <Link href="/legal/terms" className="transition-colors hover:text-white">الشروط</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
