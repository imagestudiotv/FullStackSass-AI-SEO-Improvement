import "server-only";

import { and, desc, eq, gte, inArray, isNotNull, isNull, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPosts, clubPostUpvotes, clubProfiles, clubReports } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { POST_MAX, POSTS_PER_DAY } from "./config";
import { profileWebsiteUrl } from "./handles";
import { canActAs } from "./ownership";
import { utcDay } from "./upvotes";

/**
 * The Network feed (docs/network.md): posts go live at once (Daniel's
 * default), anyone signed in may report one (once), an administrator
 * removes it (Admin -> Growth Club), its author deletes it. Text and an
 * optional link; links in posts are always nofollow ugc.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const live = and(isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt));
const upvoteCount = sql<number>`(select count(*)::int from ${clubPostUpvotes} u where u.post_id = "club_posts"."id")`;

export type FeedSort = "recommended" | "latest";

export type FeedPost = {
  id: string;
  body: string;
  linkUrl: string | null;
  createdAt: Date;
  upvotes: number;
  author: { id: string; handle: string; businessName: string; logoUrl: string | null; team: boolean };
};

/** Hashtags in a text ("#SEO" -> "SEO"), as the design reads them. */
export function hashtagsOf(text: string): string[] {
  return Array.from(String(text ?? "").matchAll(/(^|[^\p{L}\p{N}_])#([\p{L}\p{N}_-]{1,30})/gu), (match) => match[2]);
}

/**
 * Live posts by visible profiles. "recommended" ranks by upvotes against
 * age (a post's score halves roughly every day); "latest" is newest first.
 * `topic` keeps posts carrying that hashtag; `profileId` one author's.
 */
export async function listFeed(
  options: { sort: FeedSort; limit: number; topic?: string | null; profileId?: string | null },
  executor: Executor = db,
): Promise<FeedPost[]> {
  const conditions: (SQL | undefined)[] = [live, eq(clubProfiles.visibility, "visible")];
  if (options.profileId) conditions.push(eq(clubPosts.profileId, options.profileId));
  const topic = String(options.topic ?? "").trim().replace(/^#/, "");
  if (topic) conditions.push(sql`${clubPosts.body} ~* ${`(^|[^[:alnum:]_])#${topic.replace(/[^\p{L}\p{N}_-]/gu, "")}([^[:alnum:]_-]|$)`}`);
  const order =
    options.sort === "latest"
      ? [desc(clubPosts.createdAt), desc(clubPosts.id)]
      : [
          sql`(${upvoteCount} + 1) / power(extract(epoch from (now() - ${clubPosts.createdAt})) / 3600 + 2, 1.2) desc`,
          desc(clubPosts.createdAt),
        ];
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
    .orderBy(...order)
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

/** The most used hashtags in the last 30 days of live posts ("Trending now"). */
export async function trendingTopics(limit = 5, executor: Executor = db, now: Date = new Date()): Promise<{ topic: string; posts: number }[]> {
  const rows = await executor
    .select({ body: clubPosts.body })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(live, eq(clubProfiles.visibility, "visible"), gte(clubPosts.createdAt, new Date(now.getTime() - 30 * DAY_MS))))
    .orderBy(desc(clubPosts.createdAt))
    .limit(500);
  const counts = new Map<string, { topic: string; posts: number }>();
  for (const row of rows) {
    for (const tag of new Set(hashtagsOf(row.body).map((t) => t.toLowerCase()))) {
      const original = hashtagsOf(row.body).find((t) => t.toLowerCase() === tag) ?? tag;
      const entry = counts.get(tag) ?? { topic: original, posts: 0 };
      entry.posts += 1;
      counts.set(tag, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.posts - a.posts || a.topic.localeCompare(b.topic)).slice(0, limit);
}

export type PostError = "no_profile" | "hidden" | "empty" | "too_long" | "link" | "rate";

/** Publishes a post as `profileId` (one the member may act as); live at once. */
export async function createPost(
  input: { userId: string; profileId: string; body: string; linkUrl?: string | null; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; id: string } | { ok: false; error: PostError }> {
  if (!(await canActAs(input.userId, input.profileId, executor))) return { ok: false, error: "no_profile" };
  const [profile] = await executor.select({ visibility: clubProfiles.visibility }).from(clubProfiles).where(eq(clubProfiles.id, input.profileId)).limit(1);
  if (!profile) return { ok: false, error: "no_profile" };
  if (profile.visibility !== "visible") return { ok: false, error: "hidden" };
  const body = String(input.body ?? "").replace(/\r\n/g, "\n").trim();
  if (!body) return { ok: false, error: "empty" };
  if (body.length > POST_MAX) return { ok: false, error: "too_long" };
  const rawLink = String(input.linkUrl ?? "").trim();
  const linkUrl = rawLink ? profileWebsiteUrl(rawLink) : null;
  if (rawLink && !linkUrl) return { ok: false, error: "link" };
  const now = input.now ?? new Date();
  const [today] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubPosts)
    .where(and(eq(clubPosts.profileId, input.profileId), gte(clubPosts.createdAt, new Date(`${utcDay(now)}T00:00:00Z`))));
  if (Number(today?.n ?? 0) >= POSTS_PER_DAY) return { ok: false, error: "rate" };
  const [row] = await executor
    .insert(clubPosts)
    .values({ profileId: input.profileId, userId: input.userId, body, linkUrl, createdAt: now })
    .returning({ id: clubPosts.id });
  return { ok: true, id: row.id };
}

/** The author (anyone who may act as its profile) deletes their post. */
export async function deletePost(userId: string, postId: string, executor: Executor = db): Promise<boolean> {
  const [post] = await executor.select({ profileId: clubPosts.profileId }).from(clubPosts).where(eq(clubPosts.id, postId)).limit(1);
  if (!post || !(await canActAs(userId, post.profileId, executor))) return false;
  await executor.update(clubPosts).set({ deletedAt: new Date() }).where(and(eq(clubPosts.id, postId), isNull(clubPosts.deletedAt)));
  return true;
}

/** Reports a live post, once per member; the post stays live and appears in Admin -> Growth Club. */
export async function reportPost(userId: string, postId: string, reason: string | null, executor: Executor = db): Promise<"reported" | "already" | "not_found"> {
  const [post] = await executor.select({ id: clubPosts.id }).from(clubPosts).where(and(eq(clubPosts.id, postId), live)).limit(1);
  if (!post) return "not_found";
  const inserted = await executor
    .insert(clubReports)
    .values({ targetType: "post", targetId: postId, reporterUserId: userId, reason: reason?.trim().slice(0, 500) || null })
    .onConflictDoNothing()
    .returning({ id: clubReports.id });
  if (inserted.length === 0) return "already";
  await executor
    .update(clubPosts)
    .set({ reportCount: sql`${clubPosts.reportCount} + 1`, reportedAt: sql`coalesce(${clubPosts.reportedAt}, now())` })
    .where(eq(clubPosts.id, postId));
  return "reported";
}

/** An administrator removes (or restores) a post. */
export async function setPostRemoved(postId: string, removed: boolean, adminEmail: string, executor: Executor = db): Promise<boolean> {
  const rows = await executor
    .update(clubPosts)
    .set(removed ? { removedAt: new Date(), removedBy: adminEmail } : { removedAt: null, removedBy: null })
    .where(eq(clubPosts.id, postId))
    .returning({ id: clubPosts.id });
  return rows.length > 0;
}

/** Turns the member's upvote on a live post on or off. */
export async function togglePostUpvote(userId: string, postId: string, executor: Executor = db): Promise<{ ok: true; on: boolean; count: number } | { ok: false }> {
  const [post] = await executor.select({ id: clubPosts.id }).from(clubPosts).where(and(eq(clubPosts.id, postId), live)).limit(1);
  if (!post) return { ok: false };
  const removed = await executor
    .delete(clubPostUpvotes)
    .where(and(eq(clubPostUpvotes.postId, postId), eq(clubPostUpvotes.userId, userId)))
    .returning({ id: clubPostUpvotes.id });
  if (removed.length === 0) await executor.insert(clubPostUpvotes).values({ postId, userId }).onConflictDoNothing();
  const [row] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubPostUpvotes).where(eq(clubPostUpvotes.postId, postId));
  return { ok: true, on: removed.length === 0, count: Number(row?.n ?? 0) };
}

/** Which of these posts the member upvoted. */
export async function upvotedPosts(userId: string, postIds: string[], executor: Executor = db): Promise<Set<string>> {
  if (postIds.length === 0) return new Set();
  const rows = await executor
    .select({ postId: clubPostUpvotes.postId })
    .from(clubPostUpvotes)
    .where(and(eq(clubPostUpvotes.userId, userId), inArray(clubPostUpvotes.postId, postIds)));
  return new Set(rows.map((row) => row.postId));
}

/** Reported posts, newest report first (Admin -> Growth Club), removed ones included so they can be restored. */
export async function listReportedPosts(limit = 100, executor: Executor = db) {
  return executor
    .select({
      id: clubPosts.id,
      body: clubPosts.body,
      linkUrl: clubPosts.linkUrl,
      reportCount: clubPosts.reportCount,
      reportedAt: clubPosts.reportedAt,
      removedAt: clubPosts.removedAt,
      removedBy: clubPosts.removedBy,
      createdAt: clubPosts.createdAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(isNotNull(clubPosts.reportedAt), isNull(clubPosts.deletedAt)))
    .orderBy(desc(clubPosts.reportedAt))
    .limit(limit);
}

/** The newest live posts (Admin -> Growth Club, to remove one nobody reported). */
export async function listRecentPostsAdmin(limit = 50, executor: Executor = db) {
  return executor
    .select({
      id: clubPosts.id,
      body: clubPosts.body,
      createdAt: clubPosts.createdAt,
      removedAt: clubPosts.removedAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(isNull(clubPosts.deletedAt))
    .orderBy(desc(clubPosts.createdAt))
    .limit(limit);
}
