import "server-only";

import { and, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubHiddenPosts, clubMessages, clubOpportunities, clubPosts, clubProfiles, clubSaves, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { feedPostColumns, toFeedPost, type FeedPost } from "./feed";
import { listedProfileSql } from "./listing";
import { sendMessage, type Quota, type SendError } from "./messages";
import { canActAs } from "./ownership";
import { isOpportunityCategory, matchingCategories, OPPORTUNITY_CATEGORIES, type OpportunityCategory } from "./post-kinds";

/**
 * Business Opportunities (/network/opportunities; 16 Dec 2026 ticket). An
 * opportunity is a post (kind-posts.ts) with its facts in
 * club_opportunities, so upvotes, comments, saving, sharing, reports,
 * hiding and an administrator's removal are the feed's.
 *
 * "For You" shows every open opportunity, the ones that match the member's
 * profile first, then the newest. A match is, in points:
 *   2  its category answers what the profile is open to (matchingCategories)
 *   2  the same line of business: the author's category, or the profile's
 *      category named in the opportunity
 *   1  the same country: the author's, or the profile's country named as
 *      the location
 *   1  the same language: the two websites' main language
 * One's own opportunities get none. A visitor, and a member without a
 * profile, see the newest first.
 */

export const OPPORTUNITIES_PAGE = 10;
export const OPPORTUNITIES_MAX = 200;

/** "saved": the ones the member bookmarked; "mine": their own, closed ones included. */
export type OpportunityList = "all" | "saved" | "mine";

export type OpportunityQuery = {
  list?: OpportunityList;
  category?: OpportunityCategory | null;
  q?: string | null;
  /** The categories' names in the reader's language, so a search finds them by name. */
  labels?: Partial<Record<OpportunityCategory, string>>;
  /** The member: their account, the profile they act as and all their profiles. */
  viewer?: { userId: string | null; actingId: string | null; profileIds: string[] };
  limit: number;
  offset?: number;
};

const live = and(isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), eq(clubPosts.kind, "opportunity"));
const open = and(eq(clubOpportunities.status, "open"), eq(clubProfiles.visibility, "visible"), listedProfileSql);

/** % and _ typed by a reader are letters, not wildcards. */
function containing(text: string): string {
  return `%${text.replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`;
}

function wordConditions(q: string, labels: OpportunityQuery["labels"]): (SQL | undefined)[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  return words.map((word) => {
    const pattern = containing(word);
    const named = OPPORTUNITY_CATEGORIES.filter((category) => labels?.[category]?.toLowerCase().includes(word));
    return or(
      ilike(clubPosts.title, pattern),
      ilike(clubPosts.body, pattern),
      ilike(clubOpportunities.location, pattern),
      ilike(clubProfiles.businessName, pattern),
      ilike(clubProfiles.handle, pattern),
      ilike(clubProfiles.category, pattern),
      ...(named.length ? [inArray(clubOpportunities.category, named)] : []),
    );
  });
}

type Matcher = { categories: OpportunityCategory[]; category: string; country: string; language: string };

async function matcherFor(profileId: string, executor: Executor): Promise<Matcher | null> {
  const [profile] = await executor
    .select({ category: clubProfiles.category, country: clubProfiles.country, openTo: clubProfiles.openTo, language: websites.language })
    .from(clubProfiles)
    .leftJoin(websites, eq(websites.id, clubProfiles.websiteId))
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  if (!profile) return null;
  const clean = (value: string | null) => String(value ?? "").trim().toLowerCase();
  const country = clean(profile.country);
  return { categories: matchingCategories(profile.openTo), category: clean(profile.category), country: country === "worldwide" ? "" : country, language: clean(profile.language) };
}

/** The points of the "For You" rule; null when nothing about the profile can match. */
function matchScore(matcher: Matcher, ownIds: string[]): SQL | null {
  const parts: SQL[] = [];
  if (matcher.categories.length) parts.push(sql`case when ${inArray(clubOpportunities.category, matcher.categories)} then 2 else 0 end`);
  if (matcher.category) {
    const named = containing(matcher.category);
    parts.push(sql`case when lower(${clubProfiles.category}) = ${matcher.category} or ${clubPosts.title} ilike ${named} or ${clubPosts.body} ilike ${named} then 2 else 0 end`);
  }
  if (matcher.country) parts.push(sql`case when lower(${clubProfiles.country}) = ${matcher.country} or ${clubOpportunities.location} ilike ${containing(matcher.country)} then 1 else 0 end`);
  if (matcher.language) parts.push(sql`case when exists (select 1 from ${websites} w where w.id = "club_profiles"."website_id" and lower(w.language) = ${matcher.language}) then 1 else 0 end`);
  if (parts.length === 0) return null;
  const score = sql`(${sql.join(parts, sql` + `)})`;
  return ownIds.length ? sql`case when ${inArray(clubPosts.profileId, ownIds)} then 0 else ${score} end` : score;
}

/** One page of opportunities and how many there are in all. `matched`: "For You" put the profile's matches first. */
export async function listOpportunities(query: OpportunityQuery, executor: Executor = db): Promise<{ total: number; posts: FeedPost[]; matched: boolean }> {
  const viewer = query.viewer ?? { userId: null, actingId: null, profileIds: [] };
  const list = query.list ?? "all";
  const nothing = { total: 0, posts: [], matched: false };
  if (list === "mine" && viewer.profileIds.length === 0) return nothing;
  if (list === "saved" && !viewer.userId) return nothing;
  const conditions: (SQL | undefined)[] = [live, ...wordConditions(String(query.q ?? ""), query.labels)];
  if (list === "mine") conditions.push(inArray(clubPosts.profileId, viewer.profileIds));
  else conditions.push(open);
  if (list === "saved") conditions.push(sql`exists (select 1 from ${clubSaves} s where s.target_type = 'post' and s.target_id = "club_posts"."id" and s.user_id = ${viewer.userId})`);
  if (list === "all" && viewer.userId) conditions.push(sql`not exists (select 1 from ${clubHiddenPosts} h where h.post_id = "club_posts"."id" and h.user_id = ${viewer.userId})`);
  if (query.category) conditions.push(eq(clubOpportunities.category, query.category));
  const where = and(...conditions);
  const matcher = list === "all" && !query.category && viewer.actingId ? await matcherFor(viewer.actingId, executor) : null;
  const score = matcher ? matchScore(matcher, viewer.profileIds) : null;
  const [[count], rows] = await Promise.all([
    executor
      .select({ n: sql<number>`count(*)::int` })
      .from(clubPosts)
      .innerJoin(clubOpportunities, eq(clubOpportunities.postId, clubPosts.id))
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
      .where(where),
    executor
      .select(feedPostColumns)
      .from(clubPosts)
      .innerJoin(clubOpportunities, eq(clubOpportunities.postId, clubPosts.id))
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
      .where(where)
      .orderBy(...(score ? [sql`${score} desc`] : []), desc(clubPosts.createdAt), desc(clubPosts.id))
      .limit(query.limit)
      .offset(Math.max(0, Math.floor(query.offset ?? 0))),
  ]);
  return { total: Number(count?.n ?? 0), posts: rows.map(toFeedPost), matched: score !== null };
}

/** These opportunities as the feed's posts, in the order of `ids`; one that is closed, gone or hidden since is left out (Search Network's tab). */
export async function opportunityPosts(ids: string[], executor: Executor = db): Promise<FeedPost[]> {
  if (ids.length === 0) return [];
  const rows = await executor
    .select(feedPostColumns)
    .from(clubPosts)
    .innerJoin(clubOpportunities, eq(clubOpportunities.postId, clubPosts.id))
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(inArray(clubPosts.id, ids), live, open));
  const posts = new Map(rows.map((row) => [row.id, toFeedPost(row)]));
  return ids.map((id) => posts.get(id)).filter((post): post is FeedPost => post !== undefined);
}

/** The categories somebody has an open opportunity in (the page's extra buttons), in the list's order. */
export async function openCategories(executor: Executor = db): Promise<OpportunityCategory[]> {
  const rows = await executor
    .selectDistinct({ category: clubOpportunities.category })
    .from(clubOpportunities)
    .innerJoin(clubPosts, eq(clubPosts.id, clubOpportunities.postId))
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(live, open));
  const used = new Set(rows.map((row) => row.category).filter(isOpportunityCategory));
  return OPPORTUNITY_CATEGORIES.filter((category) => used.has(category));
}

/** Its author closes an opportunity (it leaves the page, the post stays) or opens it again. */
export async function setOpportunityStatus(input: { userId: string; postId: string; status: "open" | "closed"; now?: Date }, executor: Executor = db): Promise<boolean> {
  const [post] = await executor.select({ profileId: clubPosts.profileId }).from(clubPosts).where(and(eq(clubPosts.id, input.postId), live)).limit(1);
  if (!post || !(await canActAs(input.userId, post.profileId, executor))) return false;
  const rows = await executor
    .update(clubOpportunities)
    .set({ status: input.status, closedAt: input.status === "closed" ? (input.now ?? new Date()) : null })
    .where(eq(clubOpportunities.postId, input.postId))
    .returning({ id: clubOpportunities.postId });
  return rows.length > 0;
}

export type RespondError = SendError | "not_found" | "closed";

/**
 * Answers an open opportunity: a private message to its author with the
 * post attached (club_messages.post_id), under the same daily limit and
 * checks as any message (messages.ts sendMessage).
 */
export async function respondToOpportunity(
  input: { userId: string; fromProfileId: string; postId: string; body: string; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; id: string; toProfileId: string; quota: Quota } | { ok: false; error: RespondError; quota?: Quota }> {
  const [post] = await executor
    .select({ profileId: clubPosts.profileId, status: clubOpportunities.status })
    .from(clubPosts)
    .innerJoin(clubOpportunities, eq(clubOpportunities.postId, clubPosts.id))
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(eq(clubPosts.id, input.postId), live, eq(clubProfiles.visibility, "visible"), listedProfileSql))
    .limit(1);
  if (!post) return { ok: false, error: "not_found" };
  if (input.fromProfileId === post.profileId) return { ok: false, error: (await canActAs(input.userId, post.profileId, executor)) ? "self" : "no_profile" };
  if (post.status !== "open") return { ok: false, error: "closed" };
  return executor.transaction(async (tx) => {
    const sent = await sendMessage({ userId: input.userId, fromProfileId: input.fromProfileId, toProfileId: post.profileId, body: input.body, now: input.now }, tx);
    if (!sent.ok) return sent;
    await tx.update(clubMessages).set({ postId: input.postId }).where(eq(clubMessages.id, sent.id));
    return { ...sent, toProfileId: post.profileId };
  });
}

/** The live posts these messages answer, by message id (the inbox names them). The caller has checked that the messages are the reader's. */
export async function messagePosts(messageIds: string[], executor: Executor = db): Promise<Map<string, { postId: string; title: string }>> {
  if (messageIds.length === 0) return new Map();
  const rows = await executor
    .select({ id: clubMessages.id, postId: clubPosts.id, title: clubPosts.title })
    .from(clubMessages)
    .innerJoin(clubPosts, eq(clubPosts.id, clubMessages.postId))
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(inArray(clubMessages.id, messageIds), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), eq(clubProfiles.visibility, "visible")));
  return new Map(rows.map((row) => [row.id, { postId: row.postId, title: row.title ?? "" }]));
}
