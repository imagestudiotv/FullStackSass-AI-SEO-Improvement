import "server-only";

import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubComments, clubFollows, clubPosts, clubPostUpvotes, clubProfiles, clubProfileStats, clubReferrals, clubRpEvents } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import type { CommentWriters } from "@/components/network/comments";

import { connectionMarks } from "./business-connections";
import { listComments, type CommentView } from "./comments";
import type { ConnectionMark } from "./connection-rules";
import { countFeedbackReceived } from "./feedback";
import { profileComplete, type ProfileStats } from "./engage-rules";
import { unreadNotificationCount } from "./notifications";
import { pollsFor, type PollView } from "./polls";
import { postImpressions } from "./post-stats";
import { isMissingClubSchema } from "./profiles";
import { rpTotal, rpTotals } from "./reputation";
import { rewardsSummary } from "./rewards";
import { savedIds } from "./saves";
import { verifiedProfiles, isProfileVerified } from "./verification";
import type { ClubViewer } from "./viewer";

/**
 * The engagement wave's reads for the Network's pages, each tolerant of the
 * tables not existing yet (migration 0110 not applied): the page renders as
 * in the base wave.
 */

async function tolerant<T>(work: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isMissingClubSchema(error)) return fallback;
    console.error("[club] engagement data could not be read", error);
    return fallback;
  }
}

/** The counts the achievements read (design rpBadges), from real data. */
export async function profileStats(profileId: string, executor: Executor = db): Promise<ProfileStats | null> {
  const [profile] = await executor
    .select({
      createdAt: clubProfiles.createdAt,
      businessName: clubProfiles.businessName,
      category: clubProfiles.category,
      country: clubProfiles.country,
      description: clubProfiles.description,
      about: clubProfiles.about,
    })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  if (!profile) return null;
  const livePost = and(eq(clubPosts.profileId, profileId), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt));
  const liveComment = and(eq(clubComments.profileId, profileId), isNull(clubComments.removedAt), isNull(clubComments.deletedAt));
  const count = async (query: PromiseLike<{ n: number }[]>) => Number((await query)[0]?.n ?? 0);
  const n = sql<number>`count(*)::int`;
  const [rp, verified, posts, firstPost, comments, replies, postUpvotes, followers, following, helpful, referrals, visibility, collaborations, weekly, feedback] = await Promise.all([
    rpTotal(profileId, executor),
    isProfileVerified(profileId, executor),
    count(executor.select({ n }).from(clubPosts).where(livePost)),
    count(executor.select({ n }).from(clubRpEvents).where(and(eq(clubRpEvents.profileId, profileId), eq(clubRpEvents.eventKey, "first_post")))),
    count(executor.select({ n }).from(clubComments).where(liveComment)),
    count(executor.select({ n }).from(clubComments).where(and(liveComment, isNotNull(clubComments.parentId)))),
    count(executor.select({ n }).from(clubPostUpvotes).innerJoin(clubPosts, eq(clubPosts.id, clubPostUpvotes.postId)).where(and(livePost, eq(clubPostUpvotes.automatic, false)))),
    // Achievements are for what people gave: the team's automatic upvotes and follows (team-gestures.ts) do not count.
    count(executor.select({ n }).from(clubFollows).where(and(eq(clubFollows.followedProfileId, profileId), eq(clubFollows.automatic, false)))),
    count(executor.select({ n }).from(clubFollows).where(eq(clubFollows.followerProfileId, profileId))),
    count(executor.select({ n }).from(clubRpEvents).where(and(eq(clubRpEvents.profileId, profileId), eq(clubRpEvents.kind, "helpful")))),
    count(executor.select({ n }).from(clubReferrals).where(and(eq(clubReferrals.referrerProfileId, profileId), isNotNull(clubReferrals.validatedAt)))),
    // The growth gap build: Visibility (all-time views and clicks), Collaborator, Top Contributor, Trusted Feedback.
    executor
      .select({ views: sql<number>`coalesce(sum(${clubProfileStats.views}), 0)::int`, clicks: sql<number>`coalesce(sum(${clubProfileStats.clicks}), 0)::int` })
      .from(clubProfileStats)
      .where(eq(clubProfileStats.profileId, profileId))
      .then((rows) => rows[0]),
    count(executor.select({ n }).from(clubRpEvents).where(and(eq(clubRpEvents.profileId, profileId), eq(clubRpEvents.kind, "collaboration")))),
    count(executor.select({ n }).from(clubRpEvents).where(and(eq(clubRpEvents.profileId, profileId), eq(clubRpEvents.kind, "weekly")))),
    countFeedbackReceived(profileId, executor).catch(() => 0),
  ]);
  return {
    createdAt: profile.createdAt,
    verified,
    complete: profileComplete(profile),
    firstPost: firstPost > 0 || posts > 0,
    rp,
    followers,
    following,
    helpful,
    replies,
    comments,
    postUpvotes,
    posts,
    referrals,
    views: Number(visibility?.views ?? 0),
    clicks: Number(visibility?.clicks ?? 0),
    collaborations,
    weekly,
    feedback,
  };
}

export async function safeProfileStats(profileId: string): Promise<ProfileStats | null> {
  return tolerant(() => profileStats(profileId), null);
}

/** What the post cards need beyond the base: comments, polls, the authors' reputation, saved marks, impressions (Views). */
export type PostExtras = {
  comments: Map<string, CommentView[]>;
  polls: Map<string, PollView>;
  rp: Map<string, number>;
  saved: Set<string>;
  /** Impressions of all time (lib/club/post-stats.ts); absent before the feed gap build. */
  views?: Map<string, number>;
  /** How the viewer's business stands to the authors of introductions (their card's Connect, 16 Dec 2026), by profile id. */
  connections?: Map<string, ConnectionMark>;
  /** Who the viewer may comment as (commentWriters); left out for a visitor or a member without a profile. */
  writers?: CommentWriters | null;
};

/** "Commenting as": the member's profiles that can write (the hidden ones cannot) and the one they act as. */
export function commentWriters(viewer: ClubViewer): CommentWriters | null {
  const { acting } = viewer;
  if (!acting) return null;
  const profiles = viewer.profiles.filter((profile) => profile.visibility === "visible" || profile.id === acting.id);
  return { current: acting.id, profiles: profiles.map((profile) => ({ id: profile.id, name: profile.businessName, handle: profile.handle, logoUrl: profile.logoUrl })) };
}

export const NO_EXTRAS: PostExtras = { comments: new Map(), polls: new Map(), rp: new Map(), saved: new Set(), views: new Map() };

/** `commentsPerPost`: the discussion page lists more than a feed card counts. */
export async function postExtras(posts: { id: string; kind?: string; author: { id: string } }[], viewer: ClubViewer, options: { commentsPerPost?: number } = {}): Promise<PostExtras> {
  if (posts.length === 0) return NO_EXTRAS;
  return tolerant(async () => {
    const postIds = posts.map((post) => post.id);
    // The viewer is the profile they act as; their other profiles' comments are only theirs to delete.
    const profileIds = viewer.acting ? [viewer.acting.id] : [];
    const manageIds = viewer.profiles.map((profile) => profile.id);
    const [comments, polls, saved] = await Promise.all([
      listComments(postIds, { userId: viewer.userId, profileIds, manageIds }, db, options.commentsPerPost),
      pollsFor(postIds, profileIds),
      savedIds(viewer.userId, "post", postIds),
    ]);
    const authors = [...posts.map((post) => post.author.id), ...[...comments.values()].flat().map((comment) => comment.author.id)];
    // Views are read on their own: before the feed's tables exist the rest still shows.
    const views = await tolerant(() => postImpressions(postIds), new Map<string, number>());
    const introduced = [...new Set(posts.filter((post) => post.kind === "intro").map((post) => post.author.id))];
    const connections = viewer.acting && introduced.length ? await tolerant(() => connectionMarks(viewer.acting!.id, introduced), new Map<string, ConnectionMark>()) : undefined;
    return { comments, polls, rp: await rpTotals(authors), saved, views, connections, writers: commentWriters(viewer) };
  }, NO_EXTRAS);
}

/** The member's rail summary (unread notifications, today's streak) and a profile's extras (verified, saved, reputation). */
export type EngageSummary = { notifications: number; streak: { current: number; done: number; active: boolean } | null };

export async function loadEngageSummary(viewer: ClubViewer): Promise<EngageSummary | null> {
  if (!viewer.signedIn || viewer.profiles.length === 0) return null;
  return tolerant(async () => {
    const [notifications, rewards] = await Promise.all([
      unreadNotificationCount(viewer.profiles.map((profile) => profile.id)),
      viewer.acting ? rewardsSummary(viewer.acting.id) : Promise.resolve(null),
    ]);
    return {
      notifications,
      streak: rewards ? { current: rewards.streak.current, done: rewards.todayTasks.length, active: rewards.streak.active } : null,
    };
  }, null);
}

export type ProfileExtras = { verified: boolean; rp: number; saved: boolean; stats: ProfileStats | null };

export async function profileExtras(profileId: string, viewer: ClubViewer): Promise<ProfileExtras> {
  return tolerant(
    async () => {
      const [verified, stats, saved] = await Promise.all([verifiedProfiles([profileId]), profileStats(profileId), savedIds(viewer.userId, "profile", [profileId])]);
      return { verified: verified.has(profileId), rp: stats?.rp ?? 0, saved: saved.has(profileId), stats };
    },
    { verified: false, rp: 0, saved: false, stats: null },
  );
}
