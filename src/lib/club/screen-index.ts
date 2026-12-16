import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";

import { db, isDatabaseConfigured } from "@/lib/db";
import { clubCollections, clubOpportunities, clubPosts, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { listedProfileSql } from "./listing";
import { NETWORK_SCREENS, screenReady, type NetworkScreen } from "./network-screens";
import { isMissingClubSchema } from "./profiles";
import { reputationRanking } from "./rankings";
import { currentWeeklyPick } from "./weekly-picks";

/**
 * Which of the redesign's screens search engines may index now: finished
 * (network-screens.ts) and with something real on them. An empty list is
 * thin content, so until then the page says noindex and is not in the
 * sitemap; both read this one rule. Search results are never indexed.
 */

/** Meet Businesses is worth indexing from this many listed businesses. */
export const MEET_MIN_BUSINESSES = 3;

const visible = and(eq(clubProfiles.visibility, "visible"), listedProfileSql);

const CONTENT: Record<NetworkScreen, (executor: Executor) => Promise<boolean>> = {
  meet: async (executor) => (await executor.select({ id: clubProfiles.id }).from(clubProfiles).where(visible).limit(MEET_MIN_BUSINESSES)).length >= MEET_MIN_BUSINESSES,
  opportunities: async (executor) => {
    const rows = await executor
      .select({ id: clubOpportunities.postId })
      .from(clubOpportunities)
      .innerJoin(clubPosts, eq(clubPosts.id, clubOpportunities.postId))
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
      .where(and(eq(clubOpportunities.status, "open"), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), visible))
      .limit(1);
    return rows.length > 0;
  },
  search: async () => false,
  rankings: async (executor) => (await reputationRanking({ period: "all", limit: 1 }, executor)).total > 0,
  discovery: async (executor) => {
    if (await currentWeeklyPick(new Date(), executor)) return true;
    const rows = await executor
      .select({ id: clubCollections.id })
      .from(clubCollections)
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubCollections.profileId))
      .where(and(eq(clubCollections.visibility, "public"), isNull(clubCollections.removedAt), isNull(clubCollections.deletedAt), visible, sql`exists (select 1 from club_collection_items i where i.collection_id = ${clubCollections.id})`))
      .limit(1);
    return rows.length > 0;
  },
};

export async function screenIndexable(screen: NetworkScreen, executor: Executor = db): Promise<boolean> {
  if (!screenReady(screen) || !isDatabaseConfigured()) return false;
  try {
    return await CONTENT[screen](executor);
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] whether a screen may be indexed could not be read", { screen }, error);
    return false;
  }
}

/** The screens' addresses the sitemap lists, in the screens' order. */
export async function indexableScreenPaths(): Promise<string[]> {
  const screens = Object.keys(NETWORK_SCREENS) as NetworkScreen[];
  const ready = await Promise.all(screens.map((screen) => screenIndexable(screen)));
  return screens.filter((_, index) => ready[index]).map((screen) => `/network/${screen}`);
}
