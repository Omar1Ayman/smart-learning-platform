"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Anchor links (e.g. #white-label, #plans) land on long client-rendered
 * pages whose sections above the target expand asynchronously (branding
 * editor, plan lists), pushing the target far down after any one-shot
 * scroll — the click then feels dead and the viewport stays at the top.
 * So: keep re-aligning the target under the sticky header for a few
 * seconds until layout settles, react to same-page anchor clicks even
 * when the hash is already set (no hashchange fires then), and stop as
 * soon as the user scrolls manually. Mounted once per layout shell.
 */
const HEADER_OFFSET = 96;
const SETTLE_MS = 3500;
const TICK_MS = 200;

export function HashScroll() {
  const pathname = usePathname();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let highlightTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const cancel = () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    const onUserScroll = () => cancel();
    window.addEventListener("wheel", onUserScroll, { passive: true });
    window.addEventListener("touchmove", onUserScroll, { passive: true });

    const highlight = (el: HTMLElement) => {
      const prevOutline = el.style.outline;
      const prevRadius = el.style.borderRadius;
      el.style.outline = "2px solid var(--color-accent, #7c5cff)";
      el.style.borderRadius = "0.75rem";
      highlightTimer = setTimeout(() => {
        el.style.outline = prevOutline;
        el.style.borderRadius = prevRadius;
      }, 2500);
    };

    const settle = (id: string, deadline: number, highlighted: boolean) => {
      if (cancelled) return;
      const el = document.getElementById(id);
      if (el) {
        const top = el.getBoundingClientRect().top;
        if (Math.abs(top - HEADER_OFFSET) > 8) {
          window.scrollTo({ top: top + window.scrollY - HEADER_OFFSET, behavior: "auto" });
        }
        if (!highlighted) highlight(el);
        highlighted = true;
      }
      if (Date.now() < deadline) {
        timer = setTimeout(() => settle(id, deadline, highlighted), TICK_MS);
      }
    };

    const start = (id: string) => {
      cancelled = false;
      if (timer) clearTimeout(timer);
      settle(id, Date.now() + SETTLE_MS, false);
    };

    const fromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id) start(id);
    };

    // Same-page anchor click: hashchange does not fire when the hash is
    // already set, which made repeat clicks on the 2FA banner do nothing.
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement).closest?.("a[href]");
      if (!anchor) return;
      const url = new URL((anchor as HTMLAnchorElement).href, window.location.href);
      if (url.pathname === window.location.pathname && url.hash) {
        // Let Next update the hash first, then settle on the target.
        setTimeout(() => start(decodeURIComponent(url.hash.slice(1))), 50);
      }
    };

    fromHash();
    window.addEventListener("hashchange", fromHash);
    document.addEventListener("click", onClick, true);
    return () => {
      cancel();
      if (highlightTimer) clearTimeout(highlightTimer);
      window.removeEventListener("wheel", onUserScroll);
      window.removeEventListener("touchmove", onUserScroll);
      window.removeEventListener("hashchange", fromHash);
      document.removeEventListener("click", onClick, true);
    };
  }, [pathname]);

  return null;
}
