import "server-only";

import { and, eq, inArray, isNotNull, or } from "drizzle-orm";

import { getSession } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { member, subscriptions, websites } from "@/lib/db/schema";

import type { AuditViewer } from "./types";

/** Statuses that mean a website pays (lib/plans/free-plan-server.ts PAYING_STATUSES). */
const PAYING_STATUSES = ["active", "trialing", "past_due"];

/**
 * Who is looking at an interactive audit report, for the free/locked split:
 *
 *  - anonymous: the top findings, the rest locked behind sign-up;
 *  - free: signed in without a paid plan (Free, or no plan yet): the same
 *    split, the lock leading to the plans;
 *  - paid: any website of theirs on a paid plan (a trial counts): everything,
 *    plus the branded print/PDF view.
 *
 * `websiteId` is their own website with the audited domain, when they have
 * one, so "Fix it with RepGet" can open its in-app pages. `hasWebsite` says
 * whether a free account has any website at all: without one, Billing has
 * nothing to sell a plan for, so "Unlock" leads to adding the website first
 * (report-model.ts unlockHref). `trialUsed` keeps the page from offering a
 * trial to an account that has had one. Never throws: a
 * session or database problem reads as anonymous, which shows less, never more.
 */
export async function resolveAuditViewer(domain: string): Promise<AuditViewer> {
  try {
    const session = await getSession();
    if (!session) return { kind: "anonymous" };
    const memberships = await db.select({ orgId: member.organizationId }).from(member).where(eq(member.userId, session.user.id));
    const orgIds = memberships.map((row) => row.orgId);
    if (orgIds.length === 0) return { kind: "free", websiteId: null, hasWebsite: false };

    const [paying, site, anySite, anySubscription] = await Promise.all([
      db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(inArray(subscriptions.organizationId, orgIds), inArray(subscriptions.status, PAYING_STATUSES), isNotNull(subscriptions.planId)))
        .limit(1),
      db
        .select({ id: websites.id })
        .from(websites)
        .where(and(inArray(websites.organizationId, orgIds), eq(websites.domain, domain.toLowerCase())))
        .limit(1),
      db.select({ id: websites.id }).from(websites).where(inArray(websites.organizationId, orgIds)).limit(1),
      db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(inArray(subscriptions.organizationId, orgIds), or(isNotNull(subscriptions.stripeSubscriptionId), isNotNull(subscriptions.paypalSubscriptionId))))
        .limit(1),
    ]);
    const websiteId = site[0]?.id ?? null;
    return paying.length > 0 ? { kind: "paid", websiteId } : { kind: "free", websiteId, hasWebsite: anySite.length > 0, trialUsed: anySubscription.length > 0 };
  } catch (error) {
    console.error("[audit] could not resolve the report's viewer", error);
    return { kind: "anonymous" };
  }
}
