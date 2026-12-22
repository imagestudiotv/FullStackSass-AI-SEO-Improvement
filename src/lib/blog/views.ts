import "server-only";

import { createHmac } from "node:crypto";

import { and, eq, inArray, lt, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { blogPostReads, blogPosts, blogPostViewKeys } from "@/lib/db/schema";
import { isLikelyRobot, viewDay } from "@/lib/discover/profiles";

/**
 * Views of the blog's posts (client, 22 Dec 2026: "display also the views on
 * the blog posts"), shown as "N views" beside "7 min read" and in Admin ->
 * Blog.
 *
 * WHAT COUNTS: the page open in a browser. The post page is the same for
 * everyone; once it is open, a small script asks the server to count it
 * (components/blog-view-counter.tsx -> lib/blog/view-actions.ts). So a
 * crawler that does not run scripts, a link prefetch and a link preview are
 * never counted; a request whose browser string says it is a robot, or that
 * has none, is refused here too.
 *
 * ONE VISITOR ONCE PER POST A DAY (UTC): the day's key is a keyed hash of the
 * day, the post and the visitor (their address as lib/visitor-key.ts sees
 * it, and the browser string) - the address and browser string are never
 * stored, and there is no cookie, so nothing needs consent. Keys older than
 * yesterday are deleted as new ones arrive (the same table as the /discover
 * profiles' keys, told apart by the "blog-read" in the hash).
 *
 * Each language is its own post and its own count. The counts are in
 * blog_post_reads, apart from the /discover profiles' blog_post_views.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The keyed hash one visitor is counted as for one post on one day. */
export function readKey(input: { postId: string; day: string; visitor: string; userAgent: string }, secret: string): string {
  return createHmac("sha256", secret).update(`blog-read\n${input.day}\n${input.postId}\n${input.visitor}\n${input.userAgent}`).digest("hex").slice(0, 40);
}

function readSecret(): string {
  return process.env.DISCOVER_VIEW_SECRET || process.env.BETTER_AUTH_SECRET || "repget-blog-views";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Counts one view of a published post: false (and nothing written) for a
 * robot, a post that is not published, or a visitor already counted for it
 * today.
 */
export async function recordBlogView(input: { postId: string; visitor: string; userAgent: string | null; now?: Date }): Promise<boolean> {
  if (!UUID.test(input.postId) || isLikelyRobot(input.userAgent)) return false;
  const now = input.now ?? new Date();
  const [post] = await db
    .select({ id: blogPosts.id })
    .from(blogPosts)
    .where(and(eq(blogPosts.id, input.postId), eq(blogPosts.status, "published")))
    .limit(1);
  if (!post) return false;
  const day = viewDay(now);
  const key = readKey({ postId: post.id, day, visitor: input.visitor, userAgent: String(input.userAgent).slice(0, 300) }, readSecret());
  return db.transaction(async (tx) => {
    // The unique key decides: of two requests at once, one counts.
    const fresh = await tx.insert(blogPostViewKeys).values({ key, day }).onConflictDoNothing().returning({ id: blogPostViewKeys.id });
    if (fresh.length === 0) return false;
    await tx
      .insert(blogPostReads)
      .values({ postId: post.id, day, views: 1 })
      .onConflictDoUpdate({ target: [blogPostReads.postId, blogPostReads.day], set: { views: sql`${blogPostReads.views} + 1` } });
    // Yesterday's keys are kept (a visit just after midnight UTC); older ones are no longer needed.
    await tx.delete(blogPostViewKeys).where(lt(blogPostViewKeys.day, viewDay(new Date(now.getTime() - DAY_MS))));
    return true;
  });
}

/** Each post's views so far (posts without any are left out). */
export async function blogViewTotals(postIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(postIds.filter((id) => UUID.test(id)))];
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ postId: blogPostReads.postId, views: sql<number>`coalesce(sum(${blogPostReads.views}), 0)::int` })
    .from(blogPostReads)
    .where(inArray(blogPostReads.postId, ids))
    .groupBy(blogPostReads.postId);
  return new Map(rows.map((row) => [row.postId, Number(row.views)]));
}

/** One post's views so far; 0 when none, or when they cannot be read (the page never fails over its counter). */
export async function blogViewTotal(postId: string | undefined): Promise<number> {
  if (!postId) return 0;
  try {
    return (await blogViewTotals([postId])).get(postId) ?? 0;
  } catch (error) {
    console.error("[blog] reading a post's views failed", error);
    return 0;
  }
}
