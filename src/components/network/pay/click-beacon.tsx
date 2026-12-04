"use client";

import { useEffect } from "react";

/**
 * Counts website-link clicks for the analytics page (lib/club/stats.ts)
 * without touching the links: any element with data-club-click="<profile
 * id>" sends a beacon when clicked, and the link itself stays a direct
 * link (so a dofollow link stays a dofollow link to the website).
 */
export function ClickBeacon() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = (event.target as Element | null)?.closest?.("[data-club-click]");
      const profileId = target?.getAttribute("data-club-click");
      if (!profileId) return;
      const body = JSON.stringify({ p: profileId });
      try {
        if (!navigator.sendBeacon?.("/api/network/click", new Blob([body], { type: "application/json" }))) {
          void fetch("/api/network/click", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
        }
      } catch {
        // Counting must never get in the way of the click.
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
