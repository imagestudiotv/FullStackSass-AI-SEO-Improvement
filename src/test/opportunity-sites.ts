import { randomUUID } from "node:crypto";

import { organization, user } from "@/lib/db/auth-tables";
import { crawls, freePlanAccounts, pages, plans, subscriptions, websites } from "@/lib/db/schema";
import type { Database } from "@/lib/db/types";

/** A made-up website for the opportunity tests (PGlite and Postgres): its plan, age and Website Health check. */
export async function seedOpportunitySite(
  db: Pick<Database, "insert">,
  options: { plan?: "free" | "trial" | "paid" | "none"; ageDays?: number; crawl?: "completed" | "running" | null; domain?: string } = {},
) {
  const now = new Date();
  const orgId = `org_${randomUUID()}`;
  const domain = options.domain ?? `${orgId.replace("_", "-")}.test`;
  await db.insert(organization).values({ id: orgId, name: "Test workspace", slug: orgId, createdAt: now });
  const [site] = await db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, status: "ready", createdAt: new Date(now.getTime() - (options.ageDays ?? 10) * 86_400_000) })
    .returning({ id: websites.id });
  const plan = options.plan ?? "free";
  if (plan === "free") {
    const userId = `user_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Test owner", email: `${userId}@example.test`, emailVerified: true });
    await db.insert(freePlanAccounts).values({ organizationId: orgId, websiteId: site.id, domain, userId });
  } else if (plan !== "none") {
    const [row] = await db
      .insert(plans)
      .values({ name: "Test plan", tier: `test_${randomUUID()}`, priceCents: 1000, articleLimit: 30, keywordLimit: 100, siteLimit: 1, monthlyCredits: 0 })
      .returning({ id: plans.id });
    await db.insert(subscriptions).values({ organizationId: orgId, websiteId: site.id, planId: row.id, status: plan === "paid" ? "active" : "trialing", currentPeriodStart: now });
  }
  if (options.crawl) {
    await db.insert(crawls).values({ websiteId: site.id, status: options.crawl, pagesFound: 2, pagesCrawled: 2, startedAt: now, finishedAt: options.crawl === "completed" ? now : null });
    await db.insert(pages).values([
      { websiteId: site.id, url: `https://${domain}/`, statusCode: 200 },
      { websiteId: site.id, url: `https://${domain}/services`, title: "Services", statusCode: 200 },
    ]);
  }
  return { orgId, websiteId: site.id, domain };
}
