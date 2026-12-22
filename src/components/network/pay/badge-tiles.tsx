"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { BRAND_MARK_COLORS, BRAND_MARK_PATHS, BRAND_MARK_VIEWBOX } from "@/lib/club/badge-markup";
import { checkBadgeAction } from "@/lib/club/engage-actions";

import { PayIcon } from "./pay-icon";

/**
 * The design's two badge tiles (badgeTile): click one to copy its HTML
 * (badgeMarkup) - a link to the member's /@handle, which the weekly badge
 * check (lib/club/badge-rules.ts: any link to repget.com) recognises.
 *
 * With `check`, the design's "Check badge" (check-network-badge) follows
 * the tiles: it runs the real check now (engage-actions.ts checkBadgeAction).
 * The design's guard - "Copy a badge before checking its placement" - is the
 * answer when the badge is not found and no badge was copied here yet, so a
 * member whose badge is already on the site is never blocked.
 */

/** RepGet's mark as the badge's R (22 Dec 2026), the same drawing as the copied snippet. */
function BadgeMark() {
  const id = `rgn-badge-r-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg className="badge-r" viewBox={BRAND_MARK_VIEWBOX} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={BRAND_MARK_COLORS.from} />
          <stop offset="1" stopColor={BRAND_MARK_COLORS.to} />
        </linearGradient>
      </defs>
      {BRAND_MARK_PATHS.map((d) => (
        <path key={d} fill={`url(#${id})`} d={d} />
      ))}
    </svg>
  );
}

export type BadgeCheckCopy = { label: string; found: string; missing: string; copyFirst: string; errors: Record<string, string>; generic: string };

export function BadgeTiles({ light, dark, hint, copied, check }: { light: string; dark: string; hint: string; copied: string; check?: { profileId: string; copy: BadgeCheckCopy } }) {
  const router = useRouter();
  const [done, setDone] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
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
                <BadgeMark />
                epGet <em>Network</em>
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
      {check ? (
        <>
          <button
            type="button"
            className="btn primary full"
            disabled={pending}
            onClick={() =>
              start(async () => {
                // A server failure shows the generic note, never the whole-page error.
                const response = await checkBadgeAction(check.profileId).catch(() => null);
                if (!response) setNote({ ok: false, text: check.copy.generic });
                else if (!response.ok) setNote({ ok: false, text: check.copy.errors[response.error] ?? check.copy.generic });
                else if (response.found) setNote({ ok: true, text: check.copy.found });
                else setNote({ ok: false, text: done ? check.copy.missing : check.copy.copyFirst });
                if (response?.ok) router.refresh();
              })
            }
          >
            <PayIcon name="refresh" /> {check.copy.label}
          </button>
          {note ? (
            <p className={note.ok ? "rgn-ok" : "rgn-error"} role="status">
              {note.text}
            </p>
          ) : null}
        </>
      ) : null}
    </>
  );
}
