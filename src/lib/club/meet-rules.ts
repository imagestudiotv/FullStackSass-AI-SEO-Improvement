import type { Spotlight } from "./profile-look";

/** Meet Businesses (lib/club/meet.ts), what the page and its card share; pure and browser-safe. */

/** Businesses read at a time; the card asks for the next ones before it reaches the last. */
export const MEET_BATCH = 20;
/** How many businesses before the last the next ones are read. */
export const MEET_AHEAD = 4;
/** The last offset that is read: nobody meets more businesses in one visit. */
export const MEET_MAX_OFFSET = 5000;

export type MeetBusiness = {
  id: string;
  handle: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  websiteUrl: string | null;
  rel: string | null;
  spotlight: Spotlight;
  category: string | null;
  country: string;
  /** "Business" (a passport), else a website listing. */
  business: boolean;
  rp: number;
  followers: number;
  upvotes: number;
  views: number;
  comments: number;
  upvoted: boolean;
  following: boolean;
  saved: boolean;
};

/** The business `step` places from `currentId` among those not skipped, going round at the ends; null when none is left. */
export function meetNeighbour(items: readonly { id: string }[], currentId: string | null, step: 1 | -1): string | null {
  if (items.length === 0) return null;
  const at = items.findIndex((item) => item.id === currentId);
  if (at < 0) return items[0].id;
  return items[(at + step + items.length) % items.length].id;
}

/** The ids a browser tab skipped, from its session storage. */
export function readSkipped(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string").slice(-500) : [];
  } catch {
    return [];
  }
}
