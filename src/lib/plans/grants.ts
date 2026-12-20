import "server-only";

import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, ne, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

import { agencyLimits } from "@/lib/agency/core";
import { recordCredit } from "@/lib/backlinks/credits";
import { calendarMonth } from "@/lib/billing/entitlement-period";
import { db } from "@/lib/db";
import { creditSettings, planGrants, plans, subscriptions, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { ENDING_SOON_MS, GIFT_DAYS_MAX, GRANT_TIER, GROW_WEEKS_DEFAULT, GROW_WEEKS_KEY, grantAllowance, grantEnd, grantWeeks } from "./grant-rules";

/**
 * Free Grow periods (19 December 2026 ticket; docs/points.md): a website has
 * Grow for some days without a card, because its owner spent points on it
 * (lib/points/redeem.ts) or because RepGet gave it (Admin -> Free Grow).
 *
 * WHAT IT IS NOT. Never a subscription and never "paid": it writes no
 * subscriptions row, so whatever asks about payment - the Business mark, the
 * dofollow a plan brings, the referral rewards, partner commissions, revenue
 * numbers, the monthly credits - does not see it. Only the questions "may
 * this website use Grow now, and how much of it" read plan_grants, through
 * the functions below.
 *
 * ONE SOURCE. lib/usage.ts resolvePlan asks grantedPlan(); every other place
 * asks activeGrant() or, for many websites in one query, grantActiveSql().
 * A subscription that grants access always wins over a period.
 *
 * NOTHING ENDS IT BUT TIME. There is no job to switch it off: past ends_at
 * (or once stopped) the same questions answer no, the tools lock again and
 * what was made stays.
 */

type Reader = Pick<Executor, "select">;

const PAYING = ["active", "trialing", "past_due"];

export type ActiveGrant = { id: string; websiteId: string; source: "points" | "admin"; days: number; startsAt: Date; endsAt: Date };

const running = (now: Date) => and(isNull(planGrants.stoppedAt), lte(planGrants.startsAt, now), gt(planGrants.endsAt, now));

/**
 * A period that is not over yet, as SQL: what stands in the way of another
 * one. It does NOT ask whether it started: two requests at the same moment
 * each took their own time before they waited for the lock, so the first one's
 * period can begin some milliseconds after the second one's "now", and would
 * look like it had not started.
 */
const notOverSql = (websiteId: AnyColumn | SQL, now: Date): SQL => sql`exists (
    select 1 from plan_grants pg_held
    where pg_held.website_id = ${websiteId} and pg_held.stopped_at is null and pg_held.ends_at > ${now.toISOString()}::timestamp
  )`;

/** The website's running period, or null. */
export async function activeGrant(websiteId: string, executor: Reader = db, now: Date = new Date()): Promise<ActiveGrant | null> {
  const [row] = await executor
    .select({ id: planGrants.id, websiteId: planGrants.websiteId, source: planGrants.source, days: planGrants.days, startsAt: planGrants.startsAt, endsAt: planGrants.endsAt })
    .from(planGrants)
    .where(and(eq(planGrants.websiteId, websiteId), running(now)))
    .orderBy(desc(planGrants.endsAt))
    .limit(1);
  return row ? { ...row, websiteId, source: row.source === "admin" ? "admin" : "points" } : null;
}

/** Whether a website has a running period, as SQL, for a query over many of them. */
export function grantActiveSql(websiteId: AnyColumn | SQL, now: Date = new Date()): SQL {
  const at = sql`${now.toISOString()}::timestamp`;
  return sql`exists (
    select 1 from plan_grants pg_now
    where pg_now.website_id = ${websiteId} and pg_now.stopped_at is null and pg_now.starts_at <= ${at} and pg_now.ends_at > ${at}
  )`;
}

/** Whether any website of the workspace has a running period (daily credits, the workspace's Copilot allowance). */
export async function workspaceHasGrant(organizationId: string, executor: Reader = db, now: Date = new Date()): Promise<boolean> {
  const [row] = await executor
    .select({ id: planGrants.id })
    .from(planGrants)
    .innerJoin(websites, eq(websites.id, planGrants.websiteId))
    .where(and(eq(websites.organizationId, organizationId), running(now)))
    .limit(1);
  return Boolean(row);
}

/** The plan row a period gives: Grow as it is sold by the month. Null when there is none (then nothing is given). */
export async function grantPlanRow(executor: Reader = db) {
  const [row] = await executor
    .select({ id: plans.id, name: plans.name, tier: plans.tier, articleLimit: plans.articleLimit, keywordLimit: plans.keywordLimit, monthlyCredits: plans.monthlyCredits })
    .from(plans)
    .where(and(eq(plans.tier, GRANT_TIER), eq(plans.interval, "month")))
    .orderBy(desc(plans.isActive), desc(plans.catalogVersion))
    .limit(1);
  return row ?? null;
}

/**
 * THE HOOK of lib/usage.ts resolvePlan: what a running period allows. Its
 * monthly articles are pro-rated to its days, the way the free trial does it
 * (a week of Grow: 7 of the month's 30), counted from its start; the search
 * terms are not a monthly count and stay the plan's.
 */
export async function grantedPlan(
  websiteId: string,
  executor: Reader = db,
  now: Date = new Date(),
): Promise<{ articles: number; keywords: number; monthlyArticles: number; from: Date; endsAt: Date } | null> {
  const grant = await activeGrant(websiteId, executor, now);
  if (!grant) return null;
  const plan = await grantPlanRow(executor);
  if (!plan) return null;
  return { articles: grantAllowance(plan.articleLimit, grant.days), keywords: plan.keywordLimit, monthlyArticles: plan.articleLimit, from: grant.startsAt, endsAt: grant.endsAt };
}

/**
 * Where the Free plan's count of the month starts after a period: at its end,
 * so a Free website that had a week of Grow is not told that Grow's articles
 * used up its Free ones.
 */
export async function afterGrants(websiteId: string, from: Date, executor: Reader = db, now: Date = new Date()): Promise<Date> {
  const [row] = await executor
    .select({ endsAt: planGrants.endsAt, stoppedAt: planGrants.stoppedAt })
    .from(planGrants)
    .where(and(eq(planGrants.websiteId, websiteId), or(lte(planGrants.endsAt, now), isNotNull(planGrants.stoppedAt))))
    .orderBy(desc(sql`coalesce(${planGrants.stoppedAt}, ${planGrants.endsAt})`))
    .limit(1);
  const ended = row ? (row.stoppedAt ?? row.endsAt) : null;
  return ended && ended > from ? ended : from;
}

/** Whether this website ever had a period (its dashboard stays, locked, when the last one ends). */
export async function hadGrant(websiteId: string, executor: Reader = db): Promise<boolean> {
  const [row] = await executor.select({ id: planGrants.id }).from(planGrants).where(eq(planGrants.websiteId, websiteId)).limit(1);
  return Boolean(row);
}

/* ------------------------------------------------------------------------- */
/* Giving one                                                                 */
/* ------------------------------------------------------------------------- */

export type GrantBlock =
  /** Not this workspace's website. */
  | "not_found"
  /** One of RepGet's own workspaces: it needs no plan. */
  | "agency"
  /** It pays for a plan. */
  | "paid"
  /** Its free trial is running. */
  | "trial"
  /** A period is already running on it. */
  | "running"
  /** The same domain has a plan or a period in another account. */
  | "domain"
  /** Grow has no plan row to give. */
  | "unavailable";

const bareDomain = (column: AnyColumn | SQL) => sql`regexp_replace(lower(${column}), '^www\\.', '')`;

/** Why a website cannot have a period now; null when it can. */
export async function grantBlock(input: { websiteId: string; organizationId?: string }, executor: Reader = db, now: Date = new Date()): Promise<GrantBlock | null> {
  const [site] = await executor
    .select({ id: websites.id, domain: websites.domain, organizationId: websites.organizationId, held: sql<boolean>`${notOverSql(websites.id, now)}` })
    .from(websites)
    .where(eq(websites.id, input.websiteId))
    .limit(1);
  if (!site || (input.organizationId !== undefined && site.organizationId !== input.organizationId)) return "not_found";
  if (await agencyLimits(site.organizationId, executor)) return "agency";
  const [sub] = await executor
    .select({ status: subscriptions.status })
    .from(subscriptions)
    .where(and(eq(subscriptions.websiteId, site.id), inArray(subscriptions.status, PAYING)))
    .limit(1);
  if (sub) return sub.status === "trialing" ? "trial" : "paid";
  if (site.held) return "running";
  const domain = site.domain.trim().toLowerCase().replace(/^www\./, "");
  const [elsewhere] = await executor
    .select({ id: websites.id })
    .from(websites)
    .where(
      and(
        ne(websites.id, site.id),
        sql`${bareDomain(websites.domain)} = ${domain}`,
        or(notOverSql(websites.id, now), sql`exists (select 1 from subscriptions ds where ds.website_id = ${websites.id} and ds.status in ('active', 'trialing', 'past_due'))`),
      ),
    )
    .limit(1);
  if (elsewhere) return "domain";
  return (await grantPlanRow(executor)) ? null : "unavailable";
}

export async function readGrowWeeksLimit(executor: Reader = db): Promise<number> {
  const [row] = await executor.select({ value: creditSettings.value }).from(creditSettings).where(eq(creditSettings.key, GROW_WEEKS_KEY)).limit(1);
  return row?.value ?? GROW_WEEKS_DEFAULT;
}

/**
 * The weeks given in this UTC month, by where they came from. The monthly
 * limit is about the points ones: a gift is an administrator's own decision
 * each time. A period stopped early still counts, as its points do.
 */
export async function growWeeksThisMonth(executor: Reader = db, now: Date = new Date()): Promise<{ points: number; admin: number }> {
  const month = calendarMonth(now);
  const rows = await executor
    .select({ source: planGrants.source, days: planGrants.days })
    .from(planGrants)
    .where(and(gte(planGrants.createdAt, month.start), sql`${planGrants.createdAt} < ${month.end.toISOString()}::timestamp`));
  const total = { points: 0, admin: 0 };
  for (const row of rows) total[row.source === "admin" ? "admin" : "points"] += grantWeeks(row.days);
  return total;
}

/** One lock for every period given, so two at the last free week are counted one after the other. */
export async function lockGrants(tx: Executor): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('plan-grants'))`);
}

/**
 * Writes a period that starts now. Call inside a transaction that holds
 * lockGrants and has asked grantBlock. The plan's monthly credits are given
 * once, pro-rated to the days, as the articles are; the daily ones come with
 * the check-in (lib/credits/daily.ts).
 */
export async function insertGrant(
  tx: Executor,
  input: { websiteId: string; days: number; source: "points" | "admin"; pointsSpent?: number; userId?: string | null; grantedBy?: string | null; note?: string | null; now?: Date },
): Promise<{ id: string; endsAt: Date }> {
  const now = input.now ?? new Date();
  const days = Math.trunc(input.days);
  if (!(days >= 1 && days <= GIFT_DAYS_MAX)) throw new Error("A free Grow period is 1 to 366 days");
  const [site] = await tx.select({ organizationId: websites.organizationId, domain: websites.domain }).from(websites).where(eq(websites.id, input.websiteId)).limit(1);
  if (!site) throw new Error("No such website");
  const plan = await grantPlanRow(tx);
  if (!plan) throw new Error("There is no Grow plan to give");
  const endsAt = grantEnd(now, days);
  const [row] = await tx
    .insert(planGrants)
    .values({
      organizationId: site.organizationId,
      websiteId: input.websiteId,
      domain: site.domain,
      tier: GRANT_TIER,
      source: input.source,
      days,
      startsAt: now,
      endsAt,
      pointsSpent: input.pointsSpent ?? 0,
      userId: input.userId ?? null,
      grantedBy: input.grantedBy ?? null,
      note: input.note?.trim().slice(0, 300) || null,
      createdAt: now,
    })
    .returning({ id: planGrants.id });
  if (plan.monthlyCredits > 0) {
    await recordCredit(
      site.organizationId,
      { type: "plan_grant", amount: grantAllowance(plan.monthlyCredits, days), idempotencyKey: `grow_period:${row.id}`, referenceId: `grow_period:${row.id}`, note: `${plan.name}: ${days} days free` },
      tx,
    );
  }
  return { id: row.id, endsAt };
}

/** Ends a running period at once. Nothing is deleted and no points come back. */
export async function stopGrant(tx: Executor, grantId: string, by: string, now: Date = new Date()): Promise<{ domain: string; websiteId: string | null } | null> {
  const rows = await tx
    .update(planGrants)
    .set({ stoppedAt: now, stoppedBy: by })
    .where(and(eq(planGrants.id, grantId), isNull(planGrants.stoppedAt), gt(planGrants.endsAt, now)))
    .returning({ domain: planGrants.domain, websiteId: planGrants.websiteId });
  return rows[0] ?? null;
}

/** Running periods that end within two days and were not reminded about yet; marks them, so each is told once. */
export async function takeEndingGrants(executor: Executor = db, now: Date = new Date(), limit = 200): Promise<{ id: string; websiteId: string; endsAt: Date }[]> {
  const due = await executor
    .select({ id: planGrants.id })
    .from(planGrants)
    .where(and(running(now), isNull(planGrants.remindedAt), isNotNull(planGrants.websiteId), lte(planGrants.endsAt, new Date(now.getTime() + ENDING_SOON_MS))))
    .orderBy(planGrants.endsAt)
    .limit(limit);
  if (due.length === 0) return [];
  const rows = await executor
    .update(planGrants)
    .set({ remindedAt: now })
    .where(and(inArray(planGrants.id, due.map((row) => row.id)), isNull(planGrants.remindedAt)))
    .returning({ id: planGrants.id, websiteId: planGrants.websiteId, endsAt: planGrants.endsAt });
  return rows.filter((row): row is { id: string; websiteId: string; endsAt: Date } => row.websiteId !== null);
}
