import "server-only";

import { and, desc, eq, gte, isNull, like, lt, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubComments, clubFollows, clubPostUpvotes, clubPosts, clubProfiles, clubProfileStats, clubProfileUpvotes, clubPromoLedger, clubReferrals, clubRpEvents } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { postImpressions, profileImpressions } from "./post-stats";
import { monthList, VIEW_SOURCES, type AnalyticsRangeKey, type ViewSource } from "./stats-rules";
import { utcDay } from "./upvotes";

/**
 * The analytics page's numbers (docs/network.md, "Analytics"): profile
 * views (counted when /@handle is rendered for someone other than its
 * owners, bots left out) and website-link clicks (a beacon from the page,
 * the link itself stays a direct link so its dofollow is unchanged), per
 * profile per UTC day in club_profile_stats; upvotes and followers from
 * their own tables. Counts, not people: no visitor is stored.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|pingdom|monitor/i;

/** A user agent that is a crawler or a preview fetcher, not a person. */
export function isBotAgent(userAgent: string | null | undefined): boolean {
  return !userAgent || BOT.test(userAgent);
}

/** The club_profile_stats property of each view source. */
const SOURCE_KEY = { explore: "viewsExplore", feed: "viewsFeed", direct: "viewsDirect", search: "viewsSearch" } as const;

async function bump(profileId: string, column: "views" | "clicks", executor: Executor, now: Date, source: ViewSource = "direct"): Promise<void> {
  const day = utcDay(now);
  const view = column === "views";
  const key = SOURCE_KEY[source];
  await executor
    .insert(clubProfileStats)
    .values({ profileId, day, views: view ? 1 : 0, clicks: view ? 0 : 1, ...(view ? { [key]: 1 } : {}) })
    .onConflictDoUpdate({
      target: [clubProfileStats.profileId, clubProfileStats.day],
      set: view ? { views: sql`${clubProfileStats.views} + 1`, [key]: sql`${clubProfileStats[key]} + 1` } : { clicks: sql`${clubProfileStats.clicks} + 1` },
    });
}

/** Counts a view of a public profile, in its source bucket (lib/club/stats-rules.ts viewSource; "direct" when unknown). */
export async function recordProfileView(profileId: string, executor: Executor = db, now: Date = new Date(), source: ViewSource = "direct"): Promise<void> {
  await bump(profileId, "views", executor, now, source);
}

export async function recordProfileClick(profileId: string, executor: Executor = db, now: Date = new Date()): Promise<void> {
  await bump(profileId, "clicks", executor, now);
}

export type Totals = { views: number; clicks: number; upvotes: number; followers: number };

export type DayPoint = Totals & { day: string };

export type Analytics = {
  range: AnalyticsRangeKey;
  /** Days for a day range; for "all" the series is monthly ("2026-03"). */
  days: number | null;
  series: DayPoint[];
  totals: Totals;
  /** The same length just before (null for "all": nothing to compare with). */
  previous: Totals | null;
  /** Followers now, and how many the profile had when the range began. */
  followersTotal: number;
  followersBefore: number;
  /** Post impressions in the range and the one before (lib/club/post-stats.ts). */
  impressions: number;
  impressionsBefore: number | null;
  /** The range's profile views by where they came from. */
  sources: Record<ViewSource, number>;
};

function dayList(days: number, now: Date): string[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: days }, (_, index) => new Date(today - (days - 1 - index) * DAY_MS).toISOString().slice(0, 10));
}

const ZERO: Totals = { views: 0, clicks: 0, upvotes: 0, followers: 0 };

function sum(points: DayPoint[]): Totals {
  return points.reduce(
    (total, point) => ({ views: total.views + point.views, clicks: total.clicks + point.clicks, upvotes: total.upvotes + point.upvotes, followers: total.followers + point.followers }),
    { ...ZERO },
  );
}

/**
 * The analytics of a range (design analyticsPage): "7", "30" or "90" days
 * (today included) per UTC day with the same length before them for the
 * change, or "all" per UTC month since the profile was created. Views and
 * clicks from club_profile_stats, upvotes and new followers from their
 * tables, post impressions from lib/club/post-stats.ts, and the views'
 * discovery sources.
 */
export async function profileAnalytics(profileId: string, range: AnalyticsRangeKey | number, executor: Executor = db, now: Date = new Date()): Promise<Analytics> {
  const key: AnalyticsRangeKey = range === "all" ? "all" : (String(range) as AnalyticsRangeKey);
  const all = key === "all";
  const days = all ? null : Number(key);
  let buckets: string[];
  let from: Date | null;
  if (all) {
    const [profile] = await executor.select({ createdAt: clubProfiles.createdAt }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
    buckets = monthList(profile?.createdAt ?? now, now);
    from = null;
  } else {
    buckets = dayList(days! * 2, now);
    from = new Date(`${buckets[0]}T00:00:00Z`);
  }
  const bucketOf = all ? (column: unknown) => sql<string>`to_char(${column}, 'YYYY-MM')` : (column: unknown) => sql<string>`to_char(${column}, 'YYYY-MM-DD')`;
  const stats = await executor
    .select({
      bucket: bucketOf(clubProfileStats.day),
      views: sql<number>`sum(${clubProfileStats.views})::int`,
      clicks: sql<number>`sum(${clubProfileStats.clicks})::int`,
      explore: sql<number>`sum(${clubProfileStats.viewsExplore})::int`,
      feed: sql<number>`sum(${clubProfileStats.viewsFeed})::int`,
      direct: sql<number>`sum(${clubProfileStats.viewsDirect})::int`,
      search: sql<number>`sum(${clubProfileStats.viewsSearch})::int`,
    })
    .from(clubProfileStats)
    .where(from ? and(eq(clubProfileStats.profileId, profileId), gte(clubProfileStats.day, buckets[0])) : eq(clubProfileStats.profileId, profileId))
    .groupBy(sql`1`);
  const upvotes = await executor
    .select({ bucket: bucketOf(clubProfileUpvotes.createdAt), n: sql<number>`count(*)::int` })
    .from(clubProfileUpvotes)
    .where(from ? and(eq(clubProfileUpvotes.profileId, profileId), gte(clubProfileUpvotes.createdAt, from)) : eq(clubProfileUpvotes.profileId, profileId))
    .groupBy(sql`1`);
  const followers = await executor
    .select({ bucket: bucketOf(clubFollows.createdAt), n: sql<number>`count(*)::int` })
    .from(clubFollows)
    .where(from ? and(eq(clubFollows.followedProfileId, profileId), gte(clubFollows.createdAt, from)) : eq(clubFollows.followedProfileId, profileId))
    .groupBy(sql`1`);
  const [followerTotal] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubFollows).where(eq(clubFollows.followedProfileId, profileId));
  const byBucket = new Map(buckets.map((day) => [day, { day, ...ZERO } as DayPoint]));
  const current = new Set(all ? buckets : buckets.slice(days!));
  const sources: Record<ViewSource, number> = { explore: 0, feed: 0, direct: 0, search: 0 };
  for (const row of stats) {
    const point = byBucket.get(String(row.bucket));
    if (!point) continue;
    point.views = Number(row.views);
    point.clicks = Number(row.clicks);
    if (current.has(point.day)) for (const source of VIEW_SOURCES) sources[source] += Number(row[source] ?? 0);
  }
  for (const row of upvotes) {
    const point = byBucket.get(row.bucket);
    if (point) point.upvotes = Number(row.n);
  }
  for (const row of followers) {
    const point = byBucket.get(row.bucket);
    if (point) point.followers = Number(row.n);
  }
  const points = buckets.map((day) => byBucket.get(day)!);
  const series = all ? points : points.slice(days!);
  const totals = sum(series);
  const previous = all ? null : sum(points.slice(0, days!));
  const followersTotal = Number(followerTotal?.n ?? 0);
  const rangeStart = all ? null : new Date(`${series[0].day}T00:00:00Z`);
  const [impressions, impressionsBefore] = await Promise.all([
    profileImpressions(profileId, rangeStart, now).catch(() => 0),
    all ? Promise.resolve(null) : profileImpressions(profileId, from, rangeStart!).catch(() => 0),
  ]);
  return {
    range: key,
    days,
    series,
    totals,
    previous,
    followersTotal,
    followersBefore: Math.max(0, followersTotal - totals.followers),
    impressions,
    impressionsBefore,
    sources,
  };
}

/** Percent change against the previous period; null when there was nothing before. */
export function changePercent(now: number, before: number): number | null {
  if (before <= 0) return null;
  return Math.round(((now - before) / before) * 100);
}

/** The profile's posts by upvotes (the "Top-performing content" table): impressions, upvotes, comments. */
export async function topPosts(profileId: string, limit = 5, executor: Executor = db) {
  const upvotes = sql<number>`(select count(*)::int from ${clubPostUpvotes} u where u.post_id = "club_posts"."id")`;
  const comments = sql<number>`(select count(*)::int from ${clubComments} c where c.post_id = "club_posts"."id" and c.removed_at is null and c.deleted_at is null)`;
  const rows = await executor
    .select({ id: clubPosts.id, body: clubPosts.body, createdAt: clubPosts.createdAt, upvotes, comments })
    .from(clubPosts)
    .where(and(eq(clubPosts.profileId, profileId), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), lt(clubPosts.createdAt, new Date(Date.now() + DAY_MS))))
    .orderBy(desc(upvotes), desc(clubPosts.createdAt))
    .limit(limit);
  const impressions = await postImpressions(rows.map((row) => row.id)).catch(() => new Map<string, number>());
  return rows.map((row) => ({ ...row, upvotes: Number(row.upvotes), comments: Number(row.comments), impressions: impressions.get(row.id) ?? 0 }));
}

export type ReferralAnalytics = { signups: number; validated: number; pending: number; credits: number; reputation: number };

/**
 * Referral analytics (design proFeatures "Advanced visibility and referral
 * analytics", Network Pro): sign-ups through the profile's invitation link,
 * how many were validated or are still pending, and what they earned - the
 * promo credits (club_promo_ledger, the referral grants) and Reputation.
 */
export async function referralAnalytics(profileId: string, executor: Executor = db): Promise<ReferralAnalytics> {
  const [counts] = await executor
    .select({
      signups: sql<number>`count(*) filter (where ${clubReferrals.rejectedReason} is null)::int`,
      validated: sql<number>`count(*) filter (where ${clubReferrals.validatedAt} is not null)::int`,
      pending: sql<number>`count(*) filter (where ${clubReferrals.validatedAt} is null and ${clubReferrals.rejectedReason} is null)::int`,
    })
    .from(clubReferrals)
    .where(eq(clubReferrals.referrerProfileId, profileId));
  const [credits] = await executor
    .select({ n: sql<number>`coalesce(sum(${clubPromoLedger.amount}), 0)::int` })
    .from(clubPromoLedger)
    .where(and(eq(clubPromoLedger.profileId, profileId), like(clubPromoLedger.idempotencyKey, "club-referral:%")));
  const [reputation] = await executor
    .select({ n: sql<number>`coalesce(sum(${clubRpEvents.amount}), 0)::int` })
    .from(clubRpEvents)
    .where(and(eq(clubRpEvents.profileId, profileId), eq(clubRpEvents.kind, "referral")));
  return {
    signups: Number(counts?.signups ?? 0),
    validated: Number(counts?.validated ?? 0),
    pending: Number(counts?.pending ?? 0),
    credits: Number(credits?.n ?? 0),
    reputation: Number(reputation?.n ?? 0),
  };
}
