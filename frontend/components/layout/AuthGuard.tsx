"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { bootstrapAuth } from "@/lib/api/client";
import { useAuthStore } from "@/lib/auth/store";
import { AppShellSkeleton } from "@/components/ui/AppShellSkeleton";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const accessToken = useAuthStore((s) => s.accessToken);
  const isPlatformAdmin = useAuthStore((s) => s.user?.is_platform_admin ?? false);
  const firstName = useAuthStore((s) => s.user?.first_name ?? null);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (status === "anonymous") {
      const returnTo =
        window.location.pathname + window.location.search + window.location.hash;
      router.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
    }
  }, [status, router]);

  useEffect(() => {
    if (status === "authenticated" && isPlatformAdmin) {
      router.replace("/platform");
    }
  }, [status, isPlatformAdmin, router]);

  // After 6s of checking, tell the user it's slow (cold backend)
  // instead of leaving a silent skeleton.
  useEffect(() => {
    if (status !== "checking" && status !== "idle") return;
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, [status]);

  // First paint / reload: branded shell (also what the server renders),
  // never blank beige. Snapshot name personalizes it when available.
  if (status === "idle" || status === "checking") {
    return <AppShellSkeleton name={firstName} slow={slow} />;
  }
  if (status === "unreachable") {
    return (
      <AppShellSkeleton
        name={firstName}
        error
        onRetry={() => void bootstrapAuth()}
      />
    );
  }
  if (status !== "authenticated") return <AppShellSkeleton name={firstName} />;
  if (!accessToken) return <AppShellSkeleton name={firstName} slow={slow} />;
  if (isPlatformAdmin) return <AppShellSkeleton name={firstName} />;
  return <>{children}</>;
}
