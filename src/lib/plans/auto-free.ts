import "server-only";

import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { member, user } from "@/lib/db/auth-tables";
import { agencyWorkspaces, billingCheckouts, freePlanAccounts, freePlanEvents, subscriptions, websites } from "@/lib/db/schema";
import { firstArticleSettingOn } from "@/lib/onboarding/first-article-settings";
import { FREE_PLAN_CLOSED } from "@/lib/plans/free-plan";
import { countFreePlanAccounts, freePlanDomain, hasFreePlanAccount, readFreePlanCap, startFreePlan, type StartFreePlanRefusal } from "@/lib/plans/free-plan-server";
import { isPlatformDomain } from "@/lib/websites/platform-domains";

/**
 * A new website starts the Free plan by itself (owner, 2026-12-02; setting
 * auto_free in lib/onboarding/first-article-settings.ts, on unless switched
 * off).
 *
 * CLOSED for new customers since 2026-12-19 (free-plan.ts FREE_PLAN_CLOSED):
 * a website of a workspace that never had Free waits for a paid plan, its
 * free trial included ("closed"). What follows is for the workspaces that
 * have Free - a deleted Free website's successor - and for the day it opens.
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
 * ONLY ONCE SIGN-UP IS FINISHED (owner, 2026-12-08, option b). An article
 * was written for an abandoned sign-up - email never confirmed, plan step
 * never reached - and for shopify.com. Free starts by itself only when
 * somebody in the workspace has confirmed their email (code, Google, code
 * sign-in), or the website reached the plan step and a plan was chosen there
 * (a checkout opened and left: the "paying" wait above, then Free). Until
 * then the analysis ends without it ("sign_up_unfinished") and the
 * every-10-minutes sweep (first-content-plan.ts), which calls this for every
 * new website with no plan, starts it once the email is confirmed - whichever
 * way it was confirmed. Pressing "Start Free" starts it at once
 * (free-plan-actions.ts). And never for a platform's own domain or an
 * address a platform hosts (lib/websites/platform-domains.ts).
 *
 * A plan bought later wins as always (lib/usage.ts resolvePlan), and the plan
 * step keeps offering the paid plans to a website whose Free started this way
 * (autoStartedFree).
 *
 * BY AN ADMINISTRATOR (owner + Daniel, 2026-12-10). A real business that
 * could not finish the email step waited with nothing written. Admin ->
 * Websites "Start Free now" (lib/admin/start-free.ts) calls this with
 * byAdmin: only the finished-sign-up check and the auto_free switch are
 * skipped. Every other rule above stays, and so do the Free rules.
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
  /** Nobody in the workspace confirmed an email and no plan was chosen: the sweep starts it once one is. */
  | "sign_up_unfinished"
  /** shopify.com, facebook.com, <store>.myshopify.com...: never started by RepGet itself. */
  | "platform_domain"
  | StartFreePlanRefusal;

export async function startFreeAutomatically(
  websiteId: string,
  now: Date = new Date(),
  options: { byAdmin?: boolean } = {},
): Promise<AutoFreeOutcome> {
  if (!options.byAdmin && !(await firstArticleSettingOn("auto_free"))) return "off";

  const [site] = await db
    .select({ id: websites.id, organizationId: websites.organizationId, status: websites.status, domain: websites.domain })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site) return "not_found";
  if (isPlatformDomain(site.domain)) return "platform_domain";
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
  if (await closedFor(site.organizationId)) return "closed";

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
  if (!options.byAdmin && !(await signUpFinished(site.organizationId, site.id))) return "sign_up_unfinished";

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

/** Free is closed for this workspace: it never had it (free-plan.ts FREE_PLAN_CLOSED). */
async function closedFor(organizationId: string): Promise<boolean> {
  return FREE_PLAN_CLOSED && !(await hasFreePlanAccount(organizationId));
}

/**
 * Whether the person who added this website finished signing up: somebody in
 * its workspace confirmed their email address (the code, Google, a code
 * sign-in: Better Auth's user.email_verified), or a plan was chosen for the
 * website at the plan step (a checkout was opened for it). An abandoned
 * sign-up - an unconfirmed address that never chose anything - is neither.
 */
export async function signUpFinished(organizationId: string, websiteId: string): Promise<boolean> {
  const [row] = await db
    .select({
      verified: sql<boolean>`exists (
        select 1 from ${member} m inner join ${user} u on u.id = m.user_id
        where m.organization_id = ${organizationId} and u.email_verified = true
      )`,
      chose: sql<boolean>`exists (select 1 from ${billingCheckouts} c where c.website_id = ${websiteId}::uuid)`,
    })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  return Boolean(row?.verified || row?.chose);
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

export type AutoFreeBlocker =
  | "off"
  | "other_website"
  | "domain_taken"
  | "closed"
  | "full"
  | "agency"
  | "has_subscription"
  | "platform_domain"
  | "sign_up_unfinished";

/**
 * Why the automatic Free start would NOT start this website, without starting
 * anything (the admin's "No article yet" line, lib/articles/first-article-status.ts);
 * null when it will, on the next sweep at the latest.
 */
export async function autoFreeBlocker(websiteId: string): Promise<AutoFreeBlocker | null> {
  const [site] = await db
    .select({ organizationId: websites.organizationId, domain: websites.domain })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site) return null;
  const closed = await closedFor(site.organizationId);
  if (!closed && !(await firstArticleSettingOn("auto_free"))) return "off";
  if (!closed && isPlatformDomain(site.domain)) return "platform_domain";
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
  if (closed) return "closed";
  if (state?.otherWebsite) return "other_website";
  if (state?.domainTaken) return "domain_taken";
  const [cap, used] = await Promise.all([readFreePlanCap(), countFreePlanAccounts()]);
  if (used >= cap) return "full";
  if (!(await signUpFinished(site.organizationId, websiteId))) return "sign_up_unfinished";
  return null;
}
