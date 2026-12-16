import { blogSiteHosts } from "@/lib/blog/site-hosts";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";

/**
 * The Network's addresses (docs/network.md) and how a profile's website link
 * is marked. Pure, browser-safe.
 *
 * /@<handle> is served by a rewrite in next.config.ts to /network/u/<handle>
 * ("@" folders are parallel-route slots in this Next.js), in each language
 * under its prefix (/it/@<handle>).
 */

function prefix(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? "" : `/${locale}`;
}

/** /@image-studio, /it/@image-studio. */
export function profilePath(locale: Locale, handle: string): string {
  return `${prefix(locale)}/@${handle}`;
}

/** /network, /it/network. */
export function feedPath(locale: Locale, query?: Record<string, string | number | undefined>): string {
  return withQuery(`${prefix(locale)}/network`, query);
}

/** /network/explore, /it/network/explore. */
export function explorePath(locale: Locale, query?: Record<string, string | number | undefined>): string {
  return withQuery(`${prefix(locale)}/network/explore`, query);
}

/** The redesign's public screens (16 Dec 2026): /network/meet, /it/network/opportunities, ... (lib/club/network-screens.ts says which are finished). */
export function meetPath(locale: Locale, query?: Record<string, string | number | undefined>): string {
  return withQuery(`${prefix(locale)}/network/meet`, query);
}
export function opportunitiesPath(locale: Locale, query?: Record<string, string | number | undefined>): string {
  return withQuery(`${prefix(locale)}/network/opportunities`, query);
}
export function networkSearchPath(locale: Locale, query?: Record<string, string | number | undefined>): string {
  return withQuery(`${prefix(locale)}/network/search`, query);
}
export function rankingsPath(locale: Locale, query?: Record<string, string | number | undefined>): string {
  return withQuery(`${prefix(locale)}/network/rankings`, query);
}
export function discoveryPath(locale: Locale, query?: Record<string, string | number | undefined>): string {
  return withQuery(`${prefix(locale)}/network/discovery`, query);
}

/** The signed-in pages (English-only app). */
export const MESSAGES_PATH = "/network/messages";
export const EDIT_PROFILE_PATH = "/network/profile";

export function messagesPath(handle?: string): string {
  return handle ? `${MESSAGES_PATH}?with=${encodeURIComponent(handle)}` : MESSAGES_PATH;
}

function withQuery(path: string, query?: Record<string, string | number | undefined>): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== "") params.set(key, String(value));
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export type DofollowSource = "plan" | "purchase" | "badge" | "none";

/**
 * Whether a profile's website link passes authority right now: its resolved
 * source is not "none", its end (when it has one) is still ahead, and the
 * administrators' switch is not forcing nofollow.
 */
export function isDofollow(state: { source: DofollowSource; until: Date | string | null }, forceNofollow: boolean, now: Date = new Date()): boolean {
  if (forceNofollow || state.source === "none") return false;
  // No end: a forever purchase, or a plan whose provider gave no period end (the daily sync re-checks it).
  if (state.until === null) return true;
  return new Date(state.until).getTime() > now.getTime();
}

/**
 * The rel of a profile's website link: none at all when dofollow (Daniel:
 * "dofollow"), else "nofollow ugc noopener" like the design's member links.
 * Links in posts are always nofollow (linkRelUgc).
 *
 * A link to RepGet itself (its own profile) is an internal link and always
 * followed (Daniel, 10 Dec 2026: "all internal linking dofollow"), and so is
 * the website of one of RepGet's own (team) profiles (12 Dec 2026).
 */
export function profileLinkRel(dofollow: boolean, websiteUrl?: string | null, team = false, forced = false): string | undefined {
  return linkFollowed(dofollow, websiteUrl, team, forced) ? undefined : "nofollow ugc noopener";
}

/**
 * Whether a profile's website link is followed as it is drawn: its own
 * dofollow state, or RepGet's own host, or a team profile (the "dofollow" /
 * "nofollow" chip and the owner's notes say what the link really is; 12 Dec
 * 2026: RepGet's profile said "nofollow" while its link was followed).
 * Admin's Force-nofollow switch (`forced`) wins over the profile's state
 * and over the team exception - a team profile may point at an author's
 * own site; only a link to RepGet itself stays followed.
 */
export function linkFollowed(dofollow: boolean, websiteUrl?: string | null, team = false, forced = false): boolean {
  return (!forced && (dofollow || team)) || isRepGetUrl(websiteUrl);
}

/**
 * A profile's website link, followed or not, from its stored state: the rule of the "Your website
 * link" box on /network/profile (isDofollow, then linkFollowed). The rail's "Turn on the dofollow
 * link" offer reads it too, so it never sells a dofollow the box already shows (15 Dec 2026).
 */
export function profileLinkFollowed(
  profile: { dofollowSource: DofollowSource; dofollowUntil: Date | string | null; websiteUrl: string | null; team: boolean },
  forced: boolean,
  now: Date = new Date(),
): boolean {
  return linkFollowed(isDofollow({ source: profile.dofollowSource, until: profile.dofollowUntil }, forced, now), profile.websiteUrl, profile.team, forced);
}

/** True for an absolute address on RepGet's own host (with or without www). */
export function isRepGetUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return blogSiteHosts().has(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export const UGC_REL = "nofollow ugc noopener";

/** A member's social networks and showcase offers, as they are marked for every member. Here, not in their client components: the server page reads them too. */
export const SOCIAL_REL = "noopener noreferrer nofollow ugc";
export const OFFER_REL = "sponsored noopener";

/**
 * The rel of the other links a profile shows (its social networks, its
 * pages on other sites, its contact and booking pages, its offers):
 * `usual`, the mark they carry for every member, except on one of RepGet's
 * own (team) profiles, whose links are followed (Daniel, 16 Dec 2026). Who
 * is a team profile is the stored blog_profile_id, as for the website link,
 * never a name; Admin's Force-nofollow switch wins here too.
 */
export function profileOtherLinkRel(usual: string, team: boolean, forced: boolean): string {
  return team && !forced ? "noopener" : usual;
}
