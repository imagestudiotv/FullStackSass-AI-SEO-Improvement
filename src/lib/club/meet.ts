import "server-only";

import { and, eq, ne, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import type { Locale } from "@/lib/i18n/config";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

import { countryLabel } from "./countries";
import { forceNofollowEnabled } from "./dofollow";
import { feedbackCounts } from "./feedback";
import { isDofollow, profileLinkRel } from "./links";
import { listedProfileSql } from "./listing";
import { MEET_BATCH, type MeetBusiness } from "./meet-rules";
import { businessProfileSql } from "./pro";
import { profileTotals } from "./profile-data";
import { linkSpotlight, type ListingType } from "./profile-look";
import { card, cardColumns, isMissingClubSchema } from "./profiles";
import { savedIds } from "./saves";
import { viewerMarks, type ClubViewer } from "./viewer";

/**
 * Meet Businesses: the visible, listed businesses a visitor meets one at a
 * time, never the one the member acts as (their other profiles are
 * businesses to meet and follow like any other, 19 Dec 2026). A different order every UTC day, the same
 * for everyone that day (so "Next" never repeats one); those with a picture
 * or a text come first. Counts are the real ones.
 */
export async function businessesToMeet(
  viewer: ClubViewer,
  options: { locale: Locale; type: ListingType; offset?: number; now?: Date },
  executor: Executor = db,
): Promise<{ total: number; businesses: MeetBusiness[] }> {
  const now = options.now ?? new Date();
  const day = now.toISOString().slice(0, 10);
  const where = and(
    eq(clubProfiles.visibility, "visible"),
    listedProfileSql,
    viewer.acting ? ne(clubProfiles.id, viewer.acting.id) : undefined,
    options.type === "business" ? businessProfileSql : options.type === "web" ? sql`not ${businessProfileSql}` : undefined,
  );
  try {
    const [count] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubProfiles).where(where);
    const rows = await executor
      .select({ ...cardColumns, coverUrl: clubProfiles.coverUrl })
      .from(clubProfiles)
      .where(where)
      .orderBy(sql`(${clubProfiles.logoUrl} is null and ${clubProfiles.description} is null)`, sql`md5(${clubProfiles.id}::text || ${day}::text)`)
      .limit(MEET_BATCH)
      .offset(Math.max(0, Math.floor(options.offset ?? 0)));
    const ids = rows.map((row) => row.id);
    const [marks, totals, comments, saved, forced] = await Promise.all([
      viewerMarks(viewer, { profileIds: ids }),
      profileTotals(ids),
      feedbackCounts(ids),
      savedIds(viewer.userId, "profile", ids),
      forceNofollowEnabled(),
    ]);
    const noCountry = PROFILE_COPY[options.locale].fallback.country;
    return {
      total: Number(count?.n ?? 0),
      businesses: rows.map(({ coverUrl, ...row }) => {
        const profile = card(row);
        const link = { source: profile.dofollowSource, until: profile.dofollowUntil };
        return {
          id: profile.id,
          handle: profile.handle,
          name: profile.businessName,
          description: profile.description,
          logoUrl: profile.logoUrl,
          coverUrl,
          websiteUrl: profile.websiteUrl,
          rel: profileLinkRel(isDofollow(link, forced, now), profile.websiteUrl, profile.team, forced) ?? null,
          spotlight: linkSpotlight(link, forced, now),
          category: profile.category,
          country: countryLabel(profile.country, noCountry),
          business: profile.pro,
          rp: profile.rp ?? 0,
          followers: profile.followers,
          upvotes: profile.upvotes,
          views: totals.get(profile.id)?.views ?? 0,
          comments: comments.get(profile.id) ?? 0,
          upvoted: marks.upvotedProfiles.has(profile.id),
          following: marks.following.has(profile.id),
          saved: saved.has(profile.id),
        };
      }),
    };
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return { total: 0, businesses: [] };
  }
}
