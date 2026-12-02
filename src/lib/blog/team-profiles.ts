import "server-only";

import { inArray, or, sql } from "drizzle-orm";

import { db, isDatabaseConfigured } from "@/lib/db";
import { user } from "@/lib/db/auth-tables";
import type { TeamBadgeRole } from "@/lib/i18n/blog-page-blocks";

/**
 * RepGet's own profiles on the blog (Daniel, 2026-12-02, ticket point 10:
 * "automatic upvotes from repget, Dumitru Culiuc and image studio profiles,
 * also one automatic comment from [each] ... and automatic upvotes to the
 * comments"): which accounts they are, and the label their comments carry.
 *
 * THE SETTING: BLOG_TEAM_PROFILES, a server environment variable listing the
 * EXISTING accounts, separated by commas (or semicolons, or new lines). Each
 * entry is an account's email or user id, optionally preceded by its label's
 * role - "team" (the default: "RepGet team") or "partner" ("Partner"):
 *
 *   BLOG_TEAM_PROFILES="team:support@repget.com, partner:dumitru@example.com, team:hello@imagestudio.com"
 *
 * Unset or empty: the feature is OFF - nothing is scheduled, no label shown.
 * An entry that matches no account is skipped: accounts are NEVER created.
 * At most MAX_PROFILES entries are read.
 *
 * The label words are TEAM_BADGE_COPY (lib/i18n/blog-page-blocks.ts).
 */

export const TEAM_PROFILES_ENV = "BLOG_TEAM_PROFILES";
const MAX_PROFILES = 5;

export type TeamProfileEntry = { role: TeamBadgeRole; ref: string };
export type TeamProfile = { userId: string; name: string; role: TeamBadgeRole };

/** The setting read: each entry's role and email (lower case) or user id, repeats dropped. */
export function parseTeamProfiles(raw: string | undefined): TeamProfileEntry[] {
  const entries: TeamProfileEntry[] = [];
  const seen = new Set<string>();
  for (const part of String(raw ?? "").split(/[,;\n]+/)) {
    const text = part.trim();
    if (!text) continue;
    const match = /^(team|partner)\s*:\s*(.+)$/i.exec(text);
    const role: TeamBadgeRole = match ? (match[1].toLowerCase() as TeamBadgeRole) : "team";
    const value = (match ? match[2] : text).trim();
    const ref = value.includes("@") ? value.toLowerCase() : value;
    if (!ref || seen.has(ref.toLowerCase())) continue;
    seen.add(ref.toLowerCase());
    entries.push({ role, ref });
    if (entries.length >= MAX_PROFILES) break;
  }
  return entries;
}

/** True when the setting names at least one profile (whether or not the accounts exist). */
export function teamProfilesConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return parseTeamProfiles(env[TEAM_PROFILES_ENV]).length > 0;
}

/**
 * The configured profiles that exist, in the setting's order, with their
 * account names. Empty when the setting is unset or no database is configured.
 */
export async function resolveTeamProfiles(env: Record<string, string | undefined> = process.env): Promise<TeamProfile[]> {
  const entries = parseTeamProfiles(env[TEAM_PROFILES_ENV]);
  if (entries.length === 0 || !isDatabaseConfigured()) return [];
  const emails = entries.filter((entry) => entry.ref.includes("@")).map((entry) => entry.ref);
  const ids = entries.filter((entry) => !entry.ref.includes("@")).map((entry) => entry.ref);
  const rows = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(
      or(
        emails.length > 0 ? inArray(sql`lower(${user.email})`, emails) : undefined,
        ids.length > 0 ? inArray(user.id, ids) : undefined,
      ),
    );
  const profiles: TeamProfile[] = [];
  const taken = new Set<string>();
  for (const entry of entries) {
    const row = rows.find((candidate) => (entry.ref.includes("@") ? candidate.email.toLowerCase() === entry.ref : candidate.id === entry.ref));
    if (!row || taken.has(row.id)) continue;
    taken.add(row.id);
    profiles.push({ userId: row.id, name: (row.name ?? "").trim().replace(/\s+/g, " ") || "RepGet", role: entry.role });
  }
  return profiles;
}

/**
 * The label role of each of the given users that is one of the profiles: the
 * comments' "RepGet team" / "Partner" label. Empty while the feature is off;
 * a failed read shows no labels rather than failing the page.
 */
export async function teamBadges(userIds: string[]): Promise<Map<string, TeamBadgeRole>> {
  if (userIds.length === 0 || !teamProfilesConfigured()) return new Map();
  try {
    const wanted = new Set(userIds);
    return new Map((await resolveTeamProfiles()).filter((profile) => wanted.has(profile.userId)).map((profile) => [profile.userId, profile.role]));
  } catch (error) {
    console.error("[blog/team-profiles] reading the team profiles failed", error);
    return new Map();
  }
}
