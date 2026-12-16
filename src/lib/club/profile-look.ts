import { avatarTone } from "./handles";
import { isDofollow, type DofollowSource } from "./links";

/**
 * Small display rules of a Network profile (the design's cover colours,
 * type chip and website link spotlight). Pure and browser-safe.
 */

/** The cover's colour variant, cover0-cover7 (the design's p.color): from the handle, so it never changes by itself. */
export function profileColor(handle: string): number {
  return avatarTone(handle);
}

/**
 * The design's type chip (Daniel, 2026-12-08: "paid for Network Pro are
 * named business, and free are named websites"): a Network Pro profile -
 * RepGet's team profiles, a website on Grow/Scale, a paid Pro membership - reads
 * "Business", every other one "Website".
 */
export type ProfileType = "website" | "business";
export function profileType(profile: { pro: boolean }): ProfileType {
  return profile.pro ? "business" : "website";
}

/** The directory's filter (16 Dec 2026 design: All profiles, Network businesses, Website listings), in the address as ?type=. */
export const LISTING_TYPES = ["all", "business", "web"] as const;
export type ListingType = (typeof LISTING_TYPES)[number];

export function readListingType(value: unknown): ListingType {
  return (LISTING_TYPES as readonly unknown[]).includes(value) ? (value as ListingType) : "all";
}

/**
 * The website link spotlight (the design's activeLinkSpotlight /
 * websiteLink): a dofollow link that comes from the Network badge
 * ("badge": a sparkle) or a purchase ("paid": a "Sponsored" mark). A plan's
 * dofollow is not a spotlight; with the administrators' force-nofollow
 * switch on there is none.
 */
export type Spotlight = "badge" | "paid" | null;
export function linkSpotlight(state: { source: DofollowSource; until: Date | string | null }, forceNofollow: boolean, now: Date = new Date()): Spotlight {
  if (!isDofollow(state, forceNofollow, now)) return null;
  if (state.source === "badge") return "badge";
  if (state.source === "purchase") return "paid";
  return null;
}
