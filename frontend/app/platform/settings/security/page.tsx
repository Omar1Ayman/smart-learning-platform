"use client";

import { SecuritySettings } from "@/components/settings/SecuritySettings";

/**
 * Dedicated security page for the platform owner. The 2FA enforcement
 * banner links here instead of an anchor on the long settings page,
 * where asynchronously expanding sections above #security made the
 * jump unreliable.
 */
export default function PlatformSecuritySettingsPage() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl">
      <SecuritySettings headingLevel="h1" />
    </div>
  );
}
