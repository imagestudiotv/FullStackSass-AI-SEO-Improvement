import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { articles, calendarItems } from "@/lib/db/schema";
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
    and (pub.status = 'published' or (pub.published_url is not null and pub.first_live_at is not null))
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
