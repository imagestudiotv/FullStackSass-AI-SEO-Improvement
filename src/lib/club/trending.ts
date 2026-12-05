import "server-only";

import { and, desc, eq, isNull, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPosts, clubPostUpvotes, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { hashtagsOf, type FeedPost } from "./feed";
import { cleanTopic } from "./shell-rules";

/**
 * /network/trending (design trendingPage): every hashtag in use ("Explore
 * topics") and the posts ranked by upvotes, all of them or one topic's.
 * Live posts of visible profiles only.
 */

const live = and(isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), eq(clubProfiles.visibility, "visible"));
const upvoteCount = sql<number>`(select count(*)::int from ${clubPostUpvotes} u where u.post_id = "club_posts"."id")`;

/** Every hashtag in the newest 2,000 live posts, most used first (ties by name). */
export async function allTopics(limit = 60, executor: Executor = db): Promise<{ topic: string; posts: number }[]> {
  const rows = await executor
    .select({ body: clubPosts.body })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(live, sql`${clubPosts.body} like '%#%'`))
    .orderBy(desc(clubPosts.createdAt))
    .limit(2000);
  const counts = new Map<string, { topic: string; posts: number }>();
  for (const row of rows) {
    const tags = hashtagsOf(row.body);
    for (const key of new Set(tags.map((tag) => tag.toLowerCase()))) {
      const entry = counts.get(key) ?? { topic: tags.find((tag) => tag.toLowerCase() === key) ?? key, posts: 0 };
      entry.posts += 1;
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.posts - a.posts || a.topic.localeCompare(b.topic)).slice(0, limit);
}

/** The most upvoted live posts, optionally of one #topic. */
export async function topDiscussions(options: { topic?: string | null; limit: number }, executor: Executor = db): Promise<FeedPost[]> {
  const conditions: (SQL | undefined)[] = [live];
  const topic = cleanTopic(options.topic);
  if (topic) conditions.push(sql`${clubPosts.body} ~* ${`(^|[^[:alnum:]_])#${topic}([^[:alnum:]_-]|$)`}`);
  const rows = await executor
    .select({
      id: clubPosts.id,
      body: clubPosts.body,
      linkUrl: clubPosts.linkUrl,
      createdAt: clubPosts.createdAt,
      upvotes: upvoteCount,
      authorId: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      logoUrl: clubProfiles.logoUrl,
      blogProfileId: clubProfiles.blogProfileId,
    })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(...conditions))
    .orderBy(desc(upvoteCount), desc(clubPosts.createdAt), desc(clubPosts.id))
    .limit(options.limit);
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    linkUrl: row.linkUrl,
    createdAt: row.createdAt,
    upvotes: Number(row.upvotes),
    author: { id: row.authorId, handle: row.handle, businessName: row.businessName, logoUrl: row.logoUrl, team: row.blogProfileId !== null },
  }));
}
