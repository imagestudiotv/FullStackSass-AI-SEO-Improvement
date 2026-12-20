import { useEffect, useRef } from "react";

import { announcePoints } from "@/components/points/announce";

/**
 * Keeps every follower count and Follow button for one profile in step on
 * the page (Daniel, 2026-12-08: "I'm following but follower numbers stays
 * on zero"): a Follow button that succeeds announces the profile's new
 * follower total, and the counts (ConnectionsButton) and the other Follow
 * buttons for the same profile (a feed with several posts by one author)
 * take it. A window event, like the shell's modals (shell-events.ts), so
 * the server-rendered pieces need no shared client parent. Browser code.
 */

export const FOLLOW_EVENT = "rgn-follow";

export type FollowChange = { profileId: string; on: boolean; followers: number };

export function announceFollow(change: FollowChange): void {
  window.dispatchEvent(new CustomEvent<FollowChange>(FOLLOW_EVENT, { detail: change }));
  announcePoints();
}

/** Calls `onChange` whenever a Follow button on the page changes `profileId`'s follow. */
export function useFollowChange(profileId: string, onChange: (change: FollowChange) => void): void {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  useEffect(() => {
    const listen = (event: Event) => {
      const change = (event as CustomEvent<FollowChange>).detail;
      if (change && change.profileId === profileId) latest.current(change);
    };
    window.addEventListener(FOLLOW_EVENT, listen);
    return () => window.removeEventListener(FOLLOW_EVENT, listen);
  }, [profileId]);
}
