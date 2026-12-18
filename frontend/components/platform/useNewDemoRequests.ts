"use client";

import { useQuery } from "@tanstack/react-query";
import { listDemoRequests } from "@/lib/api/platformAdmin";

/**
 * Count of unreviewed (NEW) demo-request leads for the platform owner.
 * Shares the ["platform-demo-requests", "NEW"] cache with the platform
 * dashboard, and the inbox page invalidates the ["platform-demo-requests"]
 * prefix on every status change, so badges clear as soon as a lead is
 * contacted/converted/declined. Polls so a lead submitted from the public
 * /request-demo form appears without a manual refresh.
 */
export function useNewDemoRequestsCount(): number {
  const { data } = useQuery({
    queryKey: ["platform-demo-requests", "NEW"],
    queryFn: () => listDemoRequests({ status: "NEW" }),
    refetchInterval: 30_000,
  });
  return data?.count ?? 0;
}
