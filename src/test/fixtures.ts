import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";

import {
  calendarItems,
  integrationKeys,
  plans,
  subscriptions,
  websites,
} from "@/lib/db/schema";
import { organization } from "@/lib/db/auth-tables";
import type { Database } from "@/lib/db/types";
import type { TestDb } from "@/test/db";

/**
 * Disposable tenants for tests: a workspace with one website and, unless
 * `status` is null, a subscription on a plan. Every id is random, so tests in
 * one database never see each other's rows.
 */
export async function seedWebsite(
  { db }: TestDb,
  options: { status?: string | null; articleLimit?: number } = {},
) {
  const orgId = `org_${randomUUID()}`;
  await db.insert(organization).values({
    id: orgId,
    name: "Test workspace",
    slug: orgId,
    createdAt: new Date(),
  });

  const [site] = await db
    .insert(websites)
    .values({
      organizationId: orgId,
      url: `https://${orgId}.example`,
      domain: `${orgId}.example`,
      status: "ready",
    })
    .returning({ id: websites.id });

  const status = options.status === undefined ? "active" : options.status;
  if (status !== null) {
    const [plan] = await db
      .insert(plans)
      .values({
        name: "Test plan",
        // Plans are unique per (tier, interval).
        tier: `test_${randomUUID()}`,
        priceCents: 1000,
        articleLimit: options.articleLimit ?? 30,
        keywordLimit: 100,
        siteLimit: 1,
        monthlyCredits: 0,
      })
      .returning({ id: plans.id });
    await db.insert(subscriptions).values({
      organizationId: orgId,
      websiteId: site.id,
      planId: plan.id,
      status,
      currentPeriodStart: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });
  }

  return { orgId, websiteId: site.id };
}

/** The RepGet plugin checking in with a live key: the website is connected (lib/publishing/website-connection.ts). */
export async function connectWebsite(db: Pick<Database, "insert">, websiteId: string) {
  await db.insert(integrationKeys).values({ websiteId, keyHash: randomUUID(), keyPrefix: "rg_test", lastUsedAt: new Date() });
}

export async function seedCalendarItem({ db }: TestDb, websiteId: string) {
  const [item] = await db
    .insert(calendarItems)
    .values({ websiteId, title: "How to test spend controls" })
    .returning({ id: calendarItems.id });
  return item.id;
}

/** Puts a seeded website's subscription on the Starter sold since 2026-12-19 (lib/plans/starter.ts), or another tier of that catalog. */
export async function putOnPlan({ db }: TestDb, websiteId: string, tier = "starter", limits: { articleLimit?: number; catalogVersion?: number } = {}) {
  const catalogVersion = limits.catalogVersion ?? 2;
  await db
    .insert(plans)
    .values({ name: tier, tier, interval: "month", priceCents: 1000, articleLimit: limits.articleLimit ?? 8, keywordLimit: 100, siteLimit: 1, monthlyCredits: 100, catalogVersion })
    .onConflictDoNothing();
  const [plan] = await db.select({ id: plans.id }).from(plans).where(and(eq(plans.tier, tier), eq(plans.catalogVersion, catalogVersion)));
  await db.update(subscriptions).set({ planId: plan.id }).where(eq(subscriptions.websiteId, websiteId));
  return plan.id;
}
