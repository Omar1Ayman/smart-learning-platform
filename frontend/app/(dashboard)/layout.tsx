import { AuthGuard } from "@/components/layout/AuthGuard";
import { RoleRouteGuard } from "@/components/layout/RoleRouteGuard";
import { BottomNav } from "@/components/layout/BottomNav";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileSidebarToggle } from "@/components/layout/MobileSidebarToggle";
import { Topbar } from "@/components/layout/Topbar";
import { YearReadOnlyBanner } from "@/components/layout/YearReadOnlyBanner";
import { TwoFactorEnforcementBanner } from "@/components/layout/TwoFactorEnforcementBanner";
import { SubscriptionGate } from "@/components/layout/SubscriptionGate";
import { HashScroll } from "@/components/layout/HashScroll";
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <SubscriptionGate>
      <RoleRouteGuard>
        <div className="flex min-h-screen flex-col md:flex-row">
          <div className="hidden md:block">
            <Sidebar />
          </div>
          <div className="flex flex-1 flex-col">
            <MobileSidebarToggle />
            <Topbar />
            <main id="main-content" tabIndex={-1} className="school-ruled min-w-0 flex-1 overflow-x-clip p-4 pb-24 sm:p-6 md:pb-6">
              <HashScroll />
              <TwoFactorEnforcementBanner href="/settings/security" />
              <YearReadOnlyBanner />
              {children}
            </main>
          </div>
        </div>
        <BottomNav />
      </RoleRouteGuard>
      </SubscriptionGate>
    </AuthGuard>
  );
}
