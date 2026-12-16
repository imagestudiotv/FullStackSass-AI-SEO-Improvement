import "server-only";

import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubFollows, clubProfiles, clubProfileStats } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { cleanOpenTo, type OpenToKey } from "./post-kinds";
import type { CropRect } from "./profile-crop";
import { rpTotals } from "./reputation";
import { readLinks, readSocials, type ProfileLink, type Socials } from "./socials";

/**
 * Reads for the profile page and the directory cards beyond the base
 * profile (lib/club/profiles.ts): the cover, socials and links, the
 * all-time view and click totals, and the followers / following lists
 * (the design's connections modal).
 */

export type ProfileMedia = {
  coverUrl: string | null;
  socials: Socials;
  links: ProfileLink[];
  /** "Open to", in the list's order. */
  openTo?: OpenToKey[];
  /** The kept originals and crops for "Reposition" (0117); absent before it. */
  coverSourceUrl?: string | null;
  coverCrop?: CropRect | null;
  logoSourceUrl?: string | null;
  logoCrop?: CropRect | null;
};

export async function profileMedia(profileId: string, executor: Executor = db): Promise<ProfileMedia> {
  const [row] = await executor
    .select({
      coverUrl: clubProfiles.coverUrl,
      socials: clubProfiles.socials,
      links: clubProfiles.links,
      openTo: clubProfiles.openTo,
      coverSourceUrl: clubProfiles.coverSourceUrl,
      coverCrop: clubProfiles.coverCrop,
      logoSourceUrl: clubProfiles.logoSourceUrl,
      logoCrop: clubProfiles.logoCrop,
    })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  return {
    coverUrl: row?.coverUrl ?? null,
    socials: readSocials(row?.socials),
    links: readLinks(row?.links),
    openTo: cleanOpenTo(row?.openTo),
    coverSourceUrl: row?.coverSourceUrl ?? null,
    coverCrop: row?.coverCrop ?? null,
    logoSourceUrl: row?.logoSourceUrl ?? null,
    logoCrop: row?.logoCrop ?? null,
  };
}

/** All-time profile views and website clicks per profile (club_profile_stats); missing ones are 0. */
export async function profileTotals(profileIds: string[], executor: Executor = db): Promise<Map<string, { views: number; clicks: number }>> {
  const ids = [...new Set(profileIds)];
  if (ids.length === 0) return new Map();
  const rows = await executor
    .select({
      profileId: clubProfileStats.profileId,
      views: sql<number>`coalesce(sum(${clubProfileStats.views}), 0)::int`,
      clicks: sql<number>`coalesce(sum(${clubProfileStats.clicks}), 0)::int`,
    })
    .from(clubProfileStats)
    .where(inArray(clubProfileStats.profileId, ids))
    .groupBy(clubProfileStats.profileId);
  return new Map(rows.map((row) => [row.profileId, { views: Number(row.views), clicks: Number(row.clicks) }]));
}

export type ConnectionKind = "followers" | "following";
export const CONNECTIONS_SHOWN = 60;

export type Connection = {
  id: string;
  handle: string;
  businessName: string;
  logoUrl: string | null;
  category: string | null;
  rp: number;
  /** The viewer's acting profile follows them. */
  following: boolean;
  /** One of the viewer's own profiles. */
  own: boolean;
};

/** Who follows the profile, or whom it follows (visible profiles only, newest first). */
export async function listConnections(
  profileId: string,
  kind: ConnectionKind,
  viewer: { actingId: string | null; profileIds: string[] },
  executor: Executor = db,
): Promise<Connection[]> {
  const other = kind === "followers" ? clubFollows.followerProfileId : clubFollows.followedProfileId;
  const self = kind === "followers" ? clubFollows.followedProfileId : clubFollows.followerProfileId;
  const rows = await executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl, category: clubProfiles.category })
    .from(clubFollows)
    .innerJoin(clubProfiles, eq(clubProfiles.id, other))
    .where(and(eq(self, profileId), eq(clubProfiles.visibility, "visible")))
    .orderBy(desc(clubFollows.createdAt))
    .limit(CONNECTIONS_SHOWN);
  const ids = rows.map((row) => row.id);
  const [rp, followed] = await Promise.all([
    rpTotals(ids, executor),
    viewer.actingId && ids.length
      ? executor
          .select({ id: clubFollows.followedProfileId })
          .from(clubFollows)
          .where(and(eq(clubFollows.followerProfileId, viewer.actingId), inArray(clubFollows.followedProfileId, ids)))
          .then((list) => new Set(list.map((row) => row.id)))
      : Promise.resolve(new Set<string>()),
  ]);
  const own = new Set(viewer.profileIds);
  return rows.map((row) => ({ ...row, rp: rp.get(row.id) ?? 0, following: followed.has(row.id), own: own.has(row.id) }));
}
