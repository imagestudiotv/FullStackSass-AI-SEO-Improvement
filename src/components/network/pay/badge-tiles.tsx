"use client";

import { useState } from "react";

import { PayIcon } from "./pay-icon";

/**
 * The design's two badge tiles (badgeTile): click one to copy its HTML
 * (badgeMarkup) - a link to the member's /@handle, which the weekly badge
 * check (lib/club/badge-rules.ts: any link to repget.com) recognises.
 */
export function BadgeTiles({ light, dark, hint, copied }: { light: string; dark: string; hint: string; copied: string }) {
  const [done, setDone] = useState<string | null>(null);
  const copy = async (theme: "light" | "dark") => {
    try {
      await navigator.clipboard.writeText(theme === "dark" ? dark : light);
      setDone(theme);
    } catch {
      setDone(null);
    }
  };
  return (
    <>
      {(["light", "dark"] as const).map((theme) => (
        <button key={theme} type="button" className={`badge-tile ${theme === "dark" ? "badge-tile-dark" : ""}`} onClick={() => copy(theme)} title={hint} data-theme-tile={theme}>
          <span className="site-badge-mark">
            <span>
              <small>FIND US ON</small>
              <span className="badge-wordmark">
                <i>R</i>epGet <em>Network</em>
              </span>
            </span>
            <span className="badge-out-arrow">
              <PayIcon name="external" />
            </span>
          </span>
        </button>
      ))}
      <p className="small muted" role="status">
        {done ? copied : hint}
      </p>
    </>
  );
}
