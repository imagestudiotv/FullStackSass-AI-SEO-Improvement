import "server-only";

import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubFollows, clubPostUpvotes, clubPosts, clubProfileStats, clubProfileUpvotes } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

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

async function bump(profileId: string, column: "views" | "clicks", executor: Executor, now: Date): Promise<void> {
  const day = utcDay(now);
  await executor
    .insert(clubProfileStats)
    .values({ profileId, day, views: column === "views" ? 1 : 0, clicks: column === "clicks" ? 1 : 0 })
    .onConflictDoUpdate({
      target: [clubProfileStats.profileId, clubProfileStats.day],
      set: column === "views" ? { views: sql`${clubProfileStats.views} + 1` } : { clicks: sql`${clubProfileStats.clicks} + 1` },
    });
}

export async function recordProfileView(profileId: string, executor: Executor = db, now: Date = new Date()): Promise<void> {
  await bump(profileId, "views", executor, now);
}

export async function recordProfileClick(profileId: string, executor: Executor = db, now: Date = new Date()): Promise<void> {
  await bump(profileId, "clicks", executor, now);
}

export type DayPoint = { day: string; views: number; clicks: number; upvotes: number; followers: number };

export type Analytics = {
  days: number;
  series: DayPoint[];
  totals: { views: number; clicks: number; upvotes: number; followers: number };
  previous: { views: number; clicks: number; upvotes: number; followers: number };
};

function dayList(days: number, now: Date): string[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: days }, (_, index) => new Date(today - (days - 1 - index) * DAY_MS).toISOString().slice(0, 10));
}

/** The last `days` UTC days (today included) and the same length before them, for the change. */
export async function profileAnalytics(profileId: string, days: number, executor: Executor = db, now: Date = new Date()): Promise<Analytics> {
  const list = dayList(days * 2, now);
  const from = list[0];
  const fromDate = new Date(`${from}T00:00:00Z`);
  const stats = await executor
    .select({ day: clubProfileStats.day, views: clubProfileStats.views, clicks: clubProfileStats.clicks })
    .from(clubProfileStats)
    .where(and(eq(clubProfileStats.profileId, profileId), gte(clubProfileStats.day, from)));
  const upvotes = await executor
    .select({ day: sql<string>`to_char(${clubProfileUpvotes.createdAt}, 'YYYY-MM-DD')`, n: sql<number>`count(*)::int` })
    .from(clubProfileUpvotes)
    .where(and(eq(clubProfileUpvotes.profileId, profileId), gte(clubProfileUpvotes.createdAt, fromDate)))
    .groupBy(sql`1`);
  const followers = await executor
    .select({ day: sql<string>`to_char(${clubFollows.createdAt}, 'YYYY-MM-DD')`, n: sql<number>`count(*)::int` })
    .from(clubFollows)
    .where(and(eq(clubFollows.followedProfileId, profileId), gte(clubFollows.createdAt, fromDate)))
    .groupBy(sql`1`);
  const byDay = new Map(list.map((day) => [day, { day, views: 0, clicks: 0, upvotes: 0, followers: 0 } as DayPoint]));
  for (const row of stats) {
    const point = byDay.get(String(row.day));
    if (point) {
      point.views = Number(row.views);
      point.clicks = Number(row.clicks);
    }
  }
  for (const row of upvotes) {
    const point = byDay.get(row.day);
    if (point) point.upvotes = Number(row.n);
  }
  for (const row of followers) {
    const point = byDay.get(row.day);
    if (point) point.followers = Number(row.n);
  }
  const all = list.map((day) => byDay.get(day)!);
  const sum = (points: DayPoint[]) =>
    points.reduce((total, point) => ({ views: total.views + point.views, clicks: total.clicks + point.clicks, upvotes: total.upvotes + point.upvotes, followers: total.followers + point.followers }), {
      views: 0,
      clicks: 0,
      upvotes: 0,
      followers: 0,
    });
  const series = all.slice(days);
  return { days, series, totals: sum(series), previous: sum(all.slice(0, days)) };
}

/** Percent change against the previous period; null when there was nothing before. */
export function changePercent(now: number, before: number): number | null {
  if (before <= 0) return null;
  return Math.round(((now - before) / before) * 100);
}

/** The profile's posts by upvotes (the "Top-performing content" table). */
export async function topPosts(profileId: string, limit = 5, executor: Executor = db) {
  const upvotes = sql<number>`(select count(*)::int from ${clubPostUpvotes} u where u.post_id = "club_posts"."id")`;
  return executor
    .select({ id: clubPosts.id, body: clubPosts.body, createdAt: clubPosts.createdAt, upvotes })
    .from(clubPosts)
    .where(and(eq(clubPosts.profileId, profileId), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), lt(clubPosts.createdAt, new Date(Date.now() + DAY_MS))))
    .orderBy(desc(upvotes), desc(clubPosts.createdAt))
    .limit(limit);
}
