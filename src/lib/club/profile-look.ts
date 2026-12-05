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
 * The design's type chip. Every Network profile is one website's business
 * profile (Daniel, 2026-12-04), so it reads "Website"; RepGet's own team
 * profiles (no website of their own in the workspace sense) read "Business".
 */
export type ProfileType = "website" | "business";
export function profileType(profile: { team: boolean }): ProfileType {
  return profile.team ? "business" : "website";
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
