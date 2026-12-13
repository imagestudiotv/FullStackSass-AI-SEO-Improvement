import "server-only";

import { and, desc, eq, ilike, isNull, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPosts, clubProfiles, clubRpEvents } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { listedProfileSql } from "./listing";
import { postTitle, SEARCH_POSTS_MAX, SEARCH_PROFILES_MAX, searchWords } from "./shell-rules";

/**
 * "Search Network" (design searchModal / searchResults): people and
 * businesses whose name, handle, website, category or tagline hold every
 * word, best reputation first (top 20); posts whose text or author holds
 * every word (top 15, newest first). Visible profiles and live posts only.
 */

export type SearchProfile = { handle: string; businessName: string; logoUrl: string | null; category: string | null };
export type SearchPost = { id: string; title: string; author: { handle: string; businessName: string; logoUrl: string | null } };
export type SearchResults = { profiles: SearchProfile[]; posts: SearchPost[] };

const rpOf = sql<number>`coalesce((select sum(e.amount) from ${clubRpEvents} e where e.profile_id = "club_profiles"."id"), 0)`;

function escapeLike(word: string): string {
  return word.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function searchNetwork(query: string, executor: Executor = db): Promise<SearchResults> {
  const words = searchWords(query);
  if (words.length === 0) return { profiles: [], posts: [] };
  const profileText = sql`concat_ws(' ', ${clubProfiles.businessName}, ${clubProfiles.handle}, ${clubProfiles.websiteUrl}, ${clubProfiles.category}, ${clubProfiles.description})`;
  const postText = sql`concat_ws(' ', ${clubPosts.body}, ${clubProfiles.businessName}, ${clubProfiles.handle})`;
  const every = (text: SQL): SQL[] => words.map((word) => ilike(text, `%${escapeLike(word)}%`));
  // Listed profiles only (lib/club/listing.ts): no workspace left empty, no social-network page.
  const visible = and(eq(clubProfiles.visibility, "visible"), listedProfileSql);
  const [profiles, posts] = await Promise.all([
    executor
      .select({ handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl, category: clubProfiles.category })
      .from(clubProfiles)
      .where(and(visible, ...every(profileText)))
      .orderBy(desc(rpOf), clubProfiles.businessName)
      .limit(SEARCH_PROFILES_MAX),
    executor
      .select({ id: clubPosts.id, body: clubPosts.body, handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl })
      .from(clubPosts)
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
      .where(and(visible, isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), ...every(postText)))
      .orderBy(desc(clubPosts.createdAt))
      .limit(SEARCH_POSTS_MAX),
  ]);
  return {
    profiles,
    posts: posts.map((row) => ({ id: row.id, title: postTitle(row.body), author: { handle: row.handle, businessName: row.businessName, logoUrl: row.logoUrl } })),
  };
}
