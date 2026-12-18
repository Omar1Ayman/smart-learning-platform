"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Toaster } from "sonner";
import { AuthBootstrap } from "@/components/layout/AuthBootstrap";
import { useAuthStore } from "@/lib/auth/store";
import { z } from "zod";

// Default validation messages in Arabic everywhere (no English leaks
// from bare .max()/.email()/enum checks in individual forms).
z.config(z.locales.ar());

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            // Never retry a timed-out request: 15s timeout x retry made
            // reload spinners last 30-60s. Retry once only fast failures.
            retry: (count, error) =>
              count < 1 && (error as { code?: string })?.code !== "ECONNABORTED",
          },
        },
      })
  );

  // Privacy: cached queries are per-account data (announcements,
  // notifications, fees...). When the signed-in identity changes —
  // logout, or logging in as a different user on a shared device —
  // drop the whole cache so the next account never sees the previous
  // account's data while queries refetch.
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const prevUserId = useRef<string | null>(userId);
  useEffect(() => {
    if (prevUserId.current !== userId) {
      prevUserId.current = userId;
      client.clear();
    }
  }, [userId, client]);

  return (
    <QueryClientProvider client={client}>
      <AuthBootstrap>
        {children}
        <Toaster
          position="top-center"
          richColors
          closeButton
          duration={3000}
          visibleToasts={3}
          expand={false}
          toastOptions={{
            style: { fontFamily: "inherit", direction: "rtl" },
          }}
        />
      </AuthBootstrap>
    </QueryClientProvider>
  );
}