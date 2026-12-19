import "server-only";

import { and, desc, eq, isNotNull, isNull, lte, or, sql } from "drizzle-orm";

import { listedProfileSql } from "@/lib/club/listing";
import { postPath } from "@/lib/club/post-rules";
import { cleanTopic, postTitle } from "@/lib/club/shell-rules";
import { db } from "@/lib/db";
import { blogProfiles, clubComments, clubPosts, clubPostStats, clubPostUpvotes, clubProfiles, clubSaves, impactPostShares, impactPublications, member } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { isAutomaticUpvote } from "./automatic-upvotes";
import type { Counts } from "./calc";
import { NETWORK_POSTS_MAX, type ImpactApproval, type ImpactRelationship } from "./config";

/**
 * A project's RepGet Network posts (docs/impact.md, "Network numbers"):
 * every live post with the project's one hashtag, its numbers read at this
 * moment, and what the owner decided about it.
 *
 * - The hashtag is found like the topic's own page finds it (lib/club/trending.ts
 *   topDiscussions): #HORAproject is #horaproject, and never a part of
 *   #HORAprojects.
 * - A post counts only while anybody can see it: a deleted or removed post,
 *   a hidden or unlisted profile, or a date still to come is left out.
 * - A post its owner linked by hand counts too, with or without the hashtag
 *   (its row has a url_key; a mere decision about a hashtag's post has none,
 *   so it ends with the hashtag).
 * - The project's own profiles (its workspace's, and RepGet's own profiles
 *   whose account owns the workspace) count at once. Other people's posts
 *   are "pending" until the owner approves them; nothing is written for a
 *   pending one, so reading a report never changes the database.
 */
export type NetworkPost = {
  postId: string;
  /** The owner's row about it (impact_publications), when there is one. */
  recordId: string | null;
  /** The publication it reposts (impact_publications.id). */
  originalId: string | null;
  title: string;
  publisher: string;
  handle: string;
  path: string;
  createdAt: Date;
  /** One of the project's own profiles wrote it. */
  own: boolean;
  approval: ImpactApproval;
  /** In the public report. */
  included: boolean;
  relationship: ImpactRelationship;
  featured: boolean;
  /** views, likes, comments, shares, saves. Counted by RepGet, so always known: 0 is a real 0. */
  counts: Counts;
};

export type NetworkScope = { projectId: string; organizationId: string; topic: string | null };

export async function projectNetworkPosts(scope: NetworkScope, executor: Executor = db, now: Date = new Date()): Promise<NetworkPost[]> {
  const topic = cleanTopic(scope.topic);
  const linked = isNotNull(impactPublications.urlKey);
  const post = sql`"club_posts"."id"`;
  const own = sql<boolean>`coalesce(
    ${clubProfiles.organizationId} = ${scope.organizationId}
    or ${clubProfiles.blogProfileId} in (
      select b.id from ${blogProfiles} b join ${member} m on m.user_id = b.owner_user_id where m.organization_id = ${scope.organizationId} and m.role = 'owner'
    ), false
  )`;
  const number = (query: ReturnType<typeof sql>) => sql<number>`(${query})::int`.mapWith(Number);
  const rows = await executor
    .select({
      postId: clubPosts.id,
      title: clubPosts.title,
      body: clubPosts.body,
      createdAt: clubPosts.createdAt,
      publisher: clubProfiles.businessName,
      handle: clubProfiles.handle,
      own,
      recordId: impactPublications.id,
      originalId: impactPublications.originalId,
      approval: impactPublications.approval,
      inPublicReport: impactPublications.inPublicReport,
      relationship: impactPublications.relationship,
      featured: impactPublications.featured,
      views: number(sql`select coalesce(sum(s.impressions), 0) from ${clubPostStats} s where s.post_id = ${post}`),
      likes: number(sql`select count(*) from ${clubPostUpvotes} where ${clubPostUpvotes.postId} = ${post} and not ${isAutomaticUpvote(clubPostUpvotes)}`),
      comments: number(sql`select count(*) from ${clubComments} c where c.post_id = ${post} and c.removed_at is null and c.deleted_at is null`),
      shares: number(sql`select count(*) from ${impactPostShares} h where h.post_id = ${post}`),
      saves: number(sql`select count(*) from ${clubSaves} v where v.target_type = 'post' and v.target_id = ${post}`),
    })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .leftJoin(impactPublications, and(eq(impactPublications.networkPostId, clubPosts.id), eq(impactPublications.projectId, scope.projectId)))
    .where(
      and(
        isNull(clubPosts.removedAt),
        isNull(clubPosts.deletedAt),
        lte(clubPosts.createdAt, now),
        eq(clubProfiles.visibility, "visible"),
        listedProfileSql,
        topic ? or(linked, sql`${clubPosts.body} ~* ${`(^|[^[:alnum:]_])#${topic}([^[:alnum:]_-]|$)`}`) : linked,
      ),
    )
    .orderBy(desc(clubPosts.createdAt), desc(clubPosts.id))
    .limit(NETWORK_POSTS_MAX);
  return rows.map((row) => {
    const approval = (row.approval ?? (row.own ? "approved" : "pending")) as ImpactApproval;
    return {
      postId: row.postId,
      recordId: row.recordId,
      originalId: row.originalId,
      title: row.title?.trim() || postTitle(row.body) || `@${row.handle}`,
      publisher: row.publisher,
      handle: `@${row.handle}`,
      path: postPath("en", row.postId),
      createdAt: row.createdAt,
      own: row.own,
      approval,
      included: approval === "approved" && (row.inPublicReport ?? true),
      relationship: (row.relationship ?? (row.own ? "owned" : "mention")) as ImpactRelationship,
      featured: row.featured ?? false,
      counts: [row.views, row.likes, row.comments, row.shares, row.saves],
    };
  });
}
