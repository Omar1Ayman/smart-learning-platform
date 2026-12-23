import { PlatformGuard } from "@/components/layout/PlatformGuard";
import { PlatformNav } from "@/components/platform/PlatformNav";
import { PlatformBottomNav } from "@/components/platform/PlatformBottomNav";
import { PlatformTopbar } from "@/components/platform/PlatformTopbar";
import { TwoFactorEnforcementBanner } from "@/components/layout/TwoFactorEnforcementBanner";
import { HashScroll } from "@/components/layout/HashScroll";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <PlatformGuard>
      <div className="flex min-h-screen flex-col bg-paper md:flex-row">
        <PlatformNav />
        <div className="flex min-w-0 flex-1 flex-col">
          <PlatformTopbar />
          <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 overflow-x-clip p-4 pb-24 sm:p-6 md:pb-6">
            <HashScroll />
            <TwoFactorEnforcementBanner href="/platform/settings/security" />
            {children}
          </main>
        </div>
      </div>
      <PlatformBottomNav />
    </PlatformGuard>
  );
}