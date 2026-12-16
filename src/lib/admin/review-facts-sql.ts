import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { TRIAL_NEAR_HOURS } from "@/lib/admin/review-facts";
import { liveOnSiteAs, reviewHashSql } from "@/lib/articles/review";
import { articles, calendarItems, subscriptions } from "@/lib/db/schema";
import { onFreePlan } from "@/lib/plans/free-plan-server";

/**
 * The SQL half of the review facts (lib/admin/review-facts.ts), for selects
 * that join `articles` (the review article and the queue), so its columns
 * stay qualified.
 */

/** Its place among its website's articles, oldest first: 1 for the first one written. */
export const articleSequenceSql: SQL<number> = sql<number>`(
  select count(*)::int from articles seq
  where seq.website_id = ${articles.websiteId}
    and (seq.created_at, seq.id) <= (${articles.createdAt}, ${articles.id})
)`;

/** How many of its website's articles are published: marked published, or found live at an address. */
export const websitePublishedSql: SQL<number> = sql<number>`(
  select count(*)::int from articles pub
  where pub.website_id = ${articles.websiteId}
    and ${liveOnSiteAs("pub")}
)`;

/** The website's current subscription (active first, then newest), as Free's gate reads one. */
const currentSubscription = (column: "status" | "name") => sql<string | null>`(
  select ${sql.raw(column === "status" ? "s.status" : "p.name")} from subscriptions s
  join plans p on p.id = s.plan_id
  where s.website_id = ${articles.websiteId}
    and s.status in ('active', 'trialing', 'past_due')
  order by (s.status = 'active') desc, s.created_at desc, s.id
  limit 1
)`;

/** The columns a select adds for these facts. */
export function reviewFactColumns() {
  return {
    sequence: articleSequenceSql,
    sitePublished: websitePublishedSql,
    subscriptionStatus: currentSubscription("status"),
    planName: currentSubscription("name"),
    onFree: sql<boolean>`${onFreePlan(articles.websiteId)}`,
    /** The planned delivery moment (the calendar's scheduled_for); null with no plan row. */
    dueAt: calendarItems.scheduledFor,
  };
}

/** When the website's free trial ends; null when it is on none, or has a paid plan beside it. */
const trialEndsAtSql = sql<Date | null>`(
  select s.current_period_end from subscriptions s
  where s.website_id = ${articles.websiteId} and s.status = 'trialing'
    and not exists (select 1 from subscriptions paid where paid.website_id = s.website_id and paid.status = 'active')
  order by s.created_at desc, s.id
  limit 1
)`.mapWith(subscriptions.currentPeriodEnd);

/**
 * The trial's end when it is near (TRIAL_NEAR_HOURS), else null. First key of
 * the review queue's order, ascending: articles of a trial about to end come
 * first, the soonest end on top, and every other article keeps its place.
 */
export const trialDeadlineSql: SQL<Date | null> = sql<Date | null>`(
  select ending.at from (select ${trialEndsAtSql} as at) ending
  where ending.at between timezone('utc', now()) and timezone('utc', now()) + make_interval(hours => ${sql.raw(String(TRIAL_NEAR_HOURS))})
)`;

/** What queueFacts (review-facts.ts) reads for one row of the queue. The checks' comparison data is not selected. */
export function queueFactColumns() {
  return {
    trialEndsAt: trialEndsAtSql,
    assessed: sql<boolean>`${articles.assessment} is not null`,
    checks: sql<unknown>`${articles.assessment} -> 'checks'`,
    checksCurrent: sql<boolean>`coalesce(${articles.assessment} ->> 'revision' = ${reviewHashSql}, false)`,
  };
}
