"use client";

import { SecuritySettings } from "@/components/settings/SecuritySettings";
import { HashScroll } from "@/components/layout/HashScroll";

export default function SecuritySettingsPage() {
  return (
    <>
      <HashScroll />
      <SecuritySettings headingLevel="h1" />
    </>
  );
}
