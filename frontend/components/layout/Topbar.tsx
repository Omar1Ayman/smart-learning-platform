"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Command, Search } from "@/components/ui/icons";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/auth/store";
import { useCommandPalette } from "@/lib/hooks/useCommandPalette";
import { initialsFromName } from "@/lib/utils/initials";
import { NotificationBell } from "./NotificationBell";
import { ThemeToggle } from "./ThemeToggle";
import { YearSwitcher } from "./YearSwitcher";
import { ViewSiteLink } from "./ViewSiteLink";

function displayName(
  firstName?: string | null,
  lastName?: string | null,
  email?: string | null,
  phone?: string | null,
  studentCode?: string | null
): string {
  const full = [firstName, lastName].filter(Boolean).join(" ").trim();
  return full || email?.split("@")[0] || phone || studentCode || "";
}

export function Topbar() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const openPalette = useCommandPalette((s) => s.openPalette);

  async function handleLogout() {
    useAuthStore.getState().markIntentionalLogout();
    try {
      await apiClient.post("/auth/logout/");
    } finally {
      clearAuth();
      router.replace("/login");
    }
  }

  const today = new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  const name = user
    ? displayName(user.first_name, user.last_name, user.email, user.phone, user.student_code)
    : "";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-line bg-paper-elevated/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur sm:gap-3 sm:px-6">
      <button
        onClick={openPalette}
        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-paper-muted px-2.5 py-2 text-sm font-medium text-ink-600 transition-colors hover:border-line-strong hover:bg-paper-elevated hover:text-ink sm:px-3 sm:py-1.5"
        aria-label="فتح البحث السريع"
      >
        <Search size={16} />
        <span>بحث</span><span className="hidden sm:inline">سريع...</span>
        <kbd className="hidden items-center gap-0.5 rounded border border-line bg-paper-elevated px-1.5 py-0.5 text-[10px] font-mono text-ink-400 sm:flex">
          <Command size={10} />K
        </kbd>
      </button>

      <p className="hidden text-sm font-medium text-ink-600 lg:block" suppressHydrationWarning>
        {today}
      </p>

      <div className="flex min-w-0 items-center gap-0.5 sm:gap-2">
        <span className="hidden md:inline-flex"><ViewSiteLink /></span>
        <YearSwitcher />
        <ThemeToggle />
        <NotificationBell />

        {user && (
          <Link
            href="/settings/profile"
            className="flex shrink-0 items-center gap-2 rounded-lg px-1 py-1 transition-colors hover:bg-paper-muted sm:px-2"
          >
            <span className="inline-flex items-center justify-center w-8 h-8 text-xs font-bold text-white rounded-full bg-ink dark:bg-accent dark:text-[#111827] sm:h-9 sm:w-9 sm:text-sm">
              {initialsFromName(name)}
            </span>
            <span className="hidden text-sm font-medium text-ink sm:inline">
              {name}
            </span>
          </Link>
        )}

        <Button
          variant="ghost"
          onClick={handleLogout}
          className="shrink-0 px-2 text-xs sm:px-3 sm:text-sm"
        >
          خروج
        </Button>
      </div>
    </header>
  );
}