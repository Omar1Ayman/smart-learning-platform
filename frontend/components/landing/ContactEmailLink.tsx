"use client";

import Link from "next/link";
import { Mail } from "lucide-react";
import { usePlatformBranding } from "@/lib/api/platformBranding";

/**
 * Platform contact email, only when the platform owner configured one.
 * No hardcoded/personal address is ever shown; with no configured email
 * the contact route is the demo-request form instead.
 */
export function ContactEmailLink({
  className = "",
  showAddress = false,
  label = "تواصل معنا",
}: {
  className?: string;
  showAddress?: boolean;
  label?: string;
}) {
  const { branding } = usePlatformBranding();
  const email = branding.contact_email?.trim();
  if (!email) {
    return (
      <Link href="/request-demo" className={className}>
        {showAddress ? "اطلب عرضًا توضيحيًا للتواصل معنا" : label}
      </Link>
    );
  }
  return (
    <a href={`mailto:${email}`} className={className}>
      {showAddress ? (
        <span className="inline-flex items-center gap-2">
          <Mail size={18} aria-hidden="true" />
          <bdi dir="ltr">{email}</bdi>
        </span>
      ) : (
        label
      )}
    </a>
  );
}
