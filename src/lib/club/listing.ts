import { sql } from "drizzle-orm";

import { isPlatformHost, PLATFORM_HOSTS } from "./handles";

/**
 * Which visible profiles the Network lists (Daniel, 12 Dec 2026: a deleted
 * "vm.tiktok.com" profile kept showing). A profile is listed when it is one
 * of RepGet's own (team), or when
 *  - its workspace still has a member: an account deleted on its own leaves
 *    its workspace (and so the profile) behind with nobody in it, and
 *  - its website is not a page on a social network or platform
 *    (lib/club/handles.ts PLATFORM_HOSTS: vm.tiktok.com, m.facebook.com...).
 * Applied when the lists are read (Explore, the feed's carousel and rails,
 * search, the rankings, the sitemap), and /@handle of such a profile is a
 * 404 for everyone but its owner - so a leftover row never shows, whatever
 * the deletion left behind. Pure rule here (isListedProfile), the same rule
 * as a column of a club_profiles query (listedProfileSql).
 */

export function isListedProfile(profile: { team: boolean; organizationHasMembers: boolean; websiteUrl: string | null }): boolean {
  if (profile.team) return true;
  if (!profile.organizationHasMembers) return false;
  return !isPlatformHost(hostOf(profile.websiteUrl));
}

function hostOf(url: string | null): string {
  const value = String(url ?? "").trim();
  if (!value) return "";
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`).hostname;
  } catch {
    return "";
  }
}

/** A Postgres regular expression matching a platform host and its subdomains (the same list as isPlatformHost). */
export const PLATFORM_HOST_PATTERN = `(^|\\.)(${PLATFORM_HOSTS.map((host) => host.replace(/[.]/g, "\\.")).join("|")})$`;

/** isListedProfile as a condition on "club_profiles" (a team profile, or members left and a website that is not a platform page). */
export const listedProfileSql = sql<boolean>`(
  "club_profiles"."blog_profile_id" is not null
  or (
    exists (select 1 from "member" lm where lm.organization_id = "club_profiles"."organization_id")
    and not coalesce(lower(substring("club_profiles"."website_url" from '^[A-Za-z][A-Za-z0-9+.-]*://([^/:?#]+)')) ~ ${PLATFORM_HOST_PATTERN}, false)
  )
)`;
