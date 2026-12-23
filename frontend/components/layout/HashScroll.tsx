"use client";

import { useEffect } from "react";

/**
 * Anchor links (e.g. /platform/settings#security from the 2FA banner,
 * #white-label from the topbar) land on long client-rendered pages where
 * the target section may not exist yet when the browser tries its native
 * hash jump, so the click feels dead. Retry until the section renders,
 * scroll it into view under the sticky header, and highlight it briefly
 * so the user sees where they landed.
 */
export function HashScroll() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let highlightTimer: ReturnType<typeof setTimeout> | undefined;

    const scrollToHash = (attempt = 0) => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const el = document.getElementById(id);
      if (!el) {
        if (attempt < 20) timer = setTimeout(() => scrollToHash(attempt + 1), 150);
        return;
      }
      el.style.scrollMarginTop = "6rem";
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      const prevOutline = el.style.outline;
      const prevRadius = el.style.borderRadius;
      el.style.outline = "2px solid var(--color-accent, #7c5cff)";
      el.style.borderRadius = "0.75rem";
      highlightTimer = setTimeout(() => {
        el.style.outline = prevOutline;
        el.style.borderRadius = prevRadius;
      }, 2500);
    };

    scrollToHash();
    const onHashChange = () => scrollToHash();
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      if (timer) clearTimeout(timer);
      if (highlightTimer) clearTimeout(highlightTimer);
    };
  }, []);

  return null;
}
