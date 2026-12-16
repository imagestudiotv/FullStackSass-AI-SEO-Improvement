"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * "This is intentional" (16 Dec ticket): the findings a reader set aside, by
 * type, for one audited website. Kept in this browser's storage and nowhere
 * else, for visitors and signed-in people alike (the page says so): the
 * stored report is shared by everyone with the link, so one reader's choice
 * must not change it for the others. Kept per website rather than per report,
 * so the next check of the same site remembers it.
 */

const EVENT = "repget-audit-aside";
/** Holds the choice for this visit when storage is refused (a private window). */
const memory = new Map<string, string>();

export function asideKey(domain: string): string {
  return `repget-audit-aside:${domain.toLowerCase()}`;
}

/** A stored value as a list of finding types; anything else reads as none. */
export function parseAside(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === "string" && /^[a-z0-9_]{1,60}$/.test(item)))].slice(0, 100) : [];
  } catch {
    return [];
  }
}

function read(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? "";
  } catch {
    return memory.get(key) ?? "";
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  // The same website's report open in another tab.
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The set-aside types for a website, and the way to change them. Empty on the server and until the page is live. */
export function useAside(domain: string): [string[], (types: string[]) => void] {
  const key = asideKey(domain);
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => "",
  );
  const types = useMemo(() => parseAside(raw), [raw]);
  const save = useCallback(
    (next: string[]) => {
      const value = JSON.stringify(next);
      memory.set(key, value);
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Storage refused: the choice lasts for this visit.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [types, save];
}
