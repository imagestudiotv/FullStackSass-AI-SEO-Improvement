import "server-only";

import { max, sql } from "drizzle-orm";

import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { rewardedAdViews } from "@/lib/db/schema";

import { rewardedAdsConfig, type RewardedAdsConfig, type RewardedAdsProblem } from "./rewarded-ads-config";

/**
 * How the tries of "Watch an ad to earn credits" ended, for Admin -> Earn
 * Credits (client, 19 Dec 2026: "0 videos have loaded since launching").
 * Counts only: no member, no workspace.
 */

export type AdTryResult = {
  /** The attempt's reason, or its status when it has none ("granted", "started", "expired"). */
  result: string;
  week: number;
  month: number;
  all: number;
};

export type AdTries = {
  /** Why the card is off on this deployment; null when it is on. */
  problem: RewardedAdsProblem | null;
  adUnitPath: string | null;
  testMode: boolean;
  results: AdTryResult[];
  totals: { week: number; month: number; all: number };
  lastTryAt: Date | null;
  /** Google answered "no ad" at least once and has never had one: the ad unit has nothing to show. */
  neverFilled: boolean;
};

const DAY = 86_400_000;

export async function loadAdTries(now: Date = new Date(), config: RewardedAdsConfig = rewardedAdsConfig()): Promise<AdTries> {
  await requireAdmin();
  const since = (days: number) => new Date(now.getTime() - days * DAY).toISOString().slice(0, 10);
  const outcome = sql<string>`case when ${rewardedAdViews.status} in ('cancelled', 'rejected') then coalesce(${rewardedAdViews.reason}, ${rewardedAdViews.status}) else ${rewardedAdViews.status} end`;
  const rows = await db
    .select({
      result: outcome,
      week: sql<number>`count(*) filter (where ${rewardedAdViews.day} > ${since(7)}::date)::int`,
      month: sql<number>`count(*) filter (where ${rewardedAdViews.day} > ${since(30)}::date)::int`,
      all: sql<number>`count(*)::int`,
      last: max(rewardedAdViews.startedAt),
    })
    .from(rewardedAdViews)
    .groupBy(outcome);

  const results = rows.map(({ result, week, month, all }) => ({ result, week, month, all })).sort((a, b) => Number(b.result === "granted") - Number(a.result === "granted") || b.all - a.all || a.result.localeCompare(b.result));
  const sum = (key: "week" | "month" | "all") => results.reduce((total, row) => total + row[key], 0);
  const of = (name: string) => results.find((row) => row.result === name)?.all ?? 0;
  const last = rows.map((row) => row.last).filter((at): at is Date => at !== null);
  return {
    problem: config.problem,
    adUnitPath: config.adUnitPath,
    testMode: config.testMode,
    results,
    totals: { week: sum("week"), month: sum("month"), all: sum("all") },
    lastTryAt: last.length > 0 ? new Date(Math.max(...last.map((at) => at.getTime()))) : null,
    // An ad that was watched, closed early or could not open was still an ad Google sent.
    neverFilled: of("no_fill") > 0 && of("granted") + of("not_shown") + of("too_early") === 0,
  };
}
