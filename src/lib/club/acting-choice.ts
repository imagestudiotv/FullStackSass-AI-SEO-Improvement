/**
 * Which of a member's profiles the Network acts as (Daniel, 2026-12-08:
 * "I'm on Imagestudio website but still Repget is showing for the
 * network"). Pure; lib/club/acting.ts reads the two cookies.
 *
 * First to last:
 *  1. the profile picked in the Network menu's switcher, while the
 *     dashboard still has the same website selected (a profile without a
 *     website of its own - a RepGet team profile - can only be picked
 *     there; picking another website in the dashboard ends the choice);
 *  2. the profile of the website selected in the dashboard (the "site"
 *     cookie, lib/websites/selected.ts);
 *  3. the first visible profile, else the first (the old default).
 */

export const ACTING_COOKIE = "rgn_as";
/** A year, like the website choice. */
export const ACTING_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

export type ActingChoice = { profileId: string; siteId: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "<profile id>.<selected website id or empty>". */
export function actingCookieValue(profileId: string, siteId: string | null): string {
  return `${profileId}.${siteId ?? ""}`;
}

export function parseActingCookie(value: string | null | undefined): ActingChoice | null {
  const [profileId, siteId = "", ...rest] = String(value ?? "").split(".");
  if (rest.length > 0 || !UUID.test(profileId ?? "")) return null;
  if (siteId && !UUID.test(siteId)) return null;
  return { profileId, siteId: siteId || null };
}

export function chooseActing<P extends { id: string; websiteId: string | null; visibility: string }>(
  owned: readonly P[],
  context: { selectedWebsiteId: string | null; choice: ActingChoice | null },
): P | null {
  const { selectedWebsiteId, choice } = context;
  if (choice && choice.siteId === (selectedWebsiteId ?? null)) {
    const picked = owned.find((profile) => profile.id === choice.profileId);
    if (picked) return picked;
  }
  if (selectedWebsiteId) {
    const site = owned.find((profile) => profile.websiteId === selectedWebsiteId);
    if (site) return site;
  }
  return owned.find((profile) => profile.visibility === "visible") ?? owned[0] ?? null;
}
