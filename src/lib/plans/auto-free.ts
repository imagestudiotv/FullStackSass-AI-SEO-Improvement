import "server-only";

import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { member } from "@/lib/db/auth-tables";
import { agencyWorkspaces, billingCheckouts, freePlanAccounts, freePlanEvents, subscriptions, websites } from "@/lib/db/schema";
import { firstArticleSettingOn } from "@/lib/onboarding/first-article-settings";
import { countFreePlanAccounts, freePlanDomain, readFreePlanCap, startFreePlan, type StartFreePlanRefusal } from "@/lib/plans/free-plan-server";

/**
 * A new website starts the Free plan by itself (owner, 2026-12-02; setting
 * auto_free in lib/onboarding/first-article-settings.ts, on unless switched
 * off).
 *
 * WHY. Nothing is researched or written for a website without a plan, and the
 * plan step waited for a press: a customer who closed the tab there - or a
 * workspace that added a second website, which needs its own plan - had an
 * analysed website and nothing else, for ever. Seven websites between 11 Nov
 * and 1 Dec ended exactly so (production check, 2026-12-02).
 *
 * WHEN. As soon as the website is analysed (inngest/functions/analyze-website.ts),
 * and on the every-10-minutes sweep for a website added in the last two weeks
 * (first-content-plan.ts), so one analysed while this was off, or whose start
 * failed, follows.
 *
 * NEVER OVER A CHOICE. Not for a website that has (or had) a subscription of
 * its own - paid, trial, cancelled -, one with a checkout opened in the last
 * hour (the customer is paying: the sweep looks again after), or an agency
 * workspace's. The Free rules themselves stay (startFreePlan): the launch cap,
 * one Free website per workspace, one Free account per domain. Only the email
 * confirmation is not asked: nobody is there to type the code.
 *
 * A plan bought later wins as always (lib/usage.ts resolvePlan), and the plan
 * step keeps offering the paid plans to a website whose Free started this way
 * (autoStartedFree).
 */

/** A checkout opened this recently means the customer is paying: wait. */
export const CHECKOUT_GRACE_MS = 60 * 60 * 1000;

/** free_plan_events.kind of a Free started by RepGet (source: the website id). */
export const AUTO_START_EVENT = "auto_start";

export type AutoFreeOutcome =
  | "started"
  | "already_free"
  | "off"
  | "not_found"
  | "not_ready"
  | "agency"
  | "has_subscription"
  | "paying"
  | StartFreePlanRefusal;

export async function startFreeAutomatically(websiteId: string, now: Date = new Date()): Promise<AutoFreeOutcome> {
  if (!(await firstArticleSettingOn("auto_free"))) return "off";

  const [site] = await db
    .select({ id: websites.id, organizationId: websites.organizationId, status: websites.status })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site) return "not_found";
  // Analysed: a website still being read, or whose analysis failed, is not started.
  if (site.status !== "ready" && site.status !== "researching") return "not_ready";

  const [state] = await db
    .select({
      free: sql<boolean>`exists (select 1 from ${freePlanAccounts} f where f.website_id = ${site.id})`,
      agency: sql<boolean>`exists (select 1 from ${agencyWorkspaces} a where a.organization_id = ${site.organizationId})`,
      subscribed: sql<boolean>`exists (select 1 from ${subscriptions} s where s.website_id = ${site.id})`,
    })
    .from(websites)
    .where(eq(websites.id, site.id));
  if (state?.free) return "already_free";
  if (state?.agency) return "agency";
  if (state?.subscribed) return "has_subscription";

  const [paying] = await db
    .select({ id: billingCheckouts.id })
    .from(billingCheckouts)
    .where(
      and(
        eq(billingCheckouts.websiteId, site.id),
        inArray(billingCheckouts.status, ["open", "unresolved", "completed"]),
        gte(billingCheckouts.createdAt, new Date(now.getTime() - CHECKOUT_GRACE_MS)),
      ),
    )
    .limit(1);
  if (paying) return "paying";

  // Recorded as the workspace's owner's start, as if they had pressed it.
  const [owner] = await db
    .select({ userId: member.userId })
    .from(member)
    .where(eq(member.organizationId, site.organizationId))
    .orderBy(sql`case when ${member.role} = 'owner' then 0 else 1 end`, asc(member.createdAt))
    .limit(1);

  const result = await startFreePlan({
    organizationId: site.organizationId,
    userId: owner?.userId ?? null,
    websiteId: site.id,
    emailVerified: false,
    automatic: true,
  });
  if (!result.ok) return result.reason;
  if (result.alreadyStarted) return "already_free";

  await db
    .insert(freePlanEvents)
    .values({ organizationId: site.organizationId, userId: owner?.userId ?? null, kind: AUTO_START_EVENT, source: site.id })
    .catch((error) => console.error("[auto-free] started, but the event was not recorded", error));
  return "started";
}

/**
 * True while the website's only plan is a Free that RepGet started by itself:
 * the plan step still shows the paid plans next to Free instead of sending
 * the customer on, so starting Free for them never takes the choice away.
 */
export async function autoStartedFree(websiteId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: freePlanEvents.id })
    .from(freePlanEvents)
    .innerJoin(freePlanAccounts, eq(freePlanAccounts.organizationId, freePlanEvents.organizationId))
    .where(
      and(
        eq(freePlanEvents.kind, AUTO_START_EVENT),
        eq(freePlanEvents.source, websiteId),
        eq(freePlanAccounts.websiteId, websiteId),
        sql`not exists (
          select 1 from ${subscriptions} s
          where s.website_id = ${websiteId}::uuid and s.status in ('active', 'trialing', 'past_due')
        )`,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export type AutoFreeBlocker = "off" | "other_website" | "domain_taken" | "full" | "agency" | "has_subscription";

/**
 * Why the automatic Free start would NOT start this website, without starting
 * anything (the admin's "No article yet" line, lib/articles/first-article-status.ts);
 * null when it will, on the next sweep at the latest.
 */
export async function autoFreeBlocker(websiteId: string): Promise<AutoFreeBlocker | null> {
  if (!(await firstArticleSettingOn("auto_free"))) return "off";
  const [site] = await db
    .select({ organizationId: websites.organizationId, domain: websites.domain })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site) return null;
  const [state] = await db
    .select({
      agency: sql<boolean>`exists (select 1 from ${agencyWorkspaces} a where a.organization_id = ${site.organizationId})`,
      subscribed: sql<boolean>`exists (select 1 from ${subscriptions} s where s.website_id = ${websiteId}::uuid)`,
      otherWebsite: sql<boolean>`exists (select 1 from ${freePlanAccounts} f where f.organization_id = ${site.organizationId} and f.website_id is not null and f.website_id <> ${websiteId}::uuid)`,
      domainTaken: sql<boolean>`exists (select 1 from ${freePlanAccounts} f where f.domain = ${freePlanDomain(site.domain)} and f.organization_id <> ${site.organizationId})`,
    })
    .from(websites)
    .where(eq(websites.id, websiteId));
  if (state?.agency) return "agency";
  if (state?.subscribed) return "has_subscription";
  if (state?.otherWebsite) return "other_website";
  if (state?.domainTaken) return "domain_taken";
  const [cap, used] = await Promise.all([readFreePlanCap(), countFreePlanAccounts()]);
  if (used >= cap) return "full";
  return null;
}
