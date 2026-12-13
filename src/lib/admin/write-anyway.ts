"use server";

import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requeueArticle } from "@/inngest/functions/generate-article";
import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { isUuid } from "@/lib/blog/engagement";
import { db } from "@/lib/db";
import { articles, websites } from "@/lib/db/schema";
import { FREE_PLAN_PAUSED, FREE_PLAN_PAUSED_TODAY } from "@/lib/plans/free-plan";
import {
  FREE_CAP_OVERRIDE_EXTRA_CENTS,
  freeCapOverrideUntilCents,
  freePlanCostLimits,
  freePlanMonthSpendCents,
  grantFreeCapOverride,
  isFreePlanWebsite,
} from "@/lib/plans/free-plan-server";

/**
 * "Write anyway" (Daniel, 12 Dec 2026): an administrator lets ONE Free
 * website past its AI limits for the rest of the UTC day, with
 * FREE_CAP_OVERRIDE_EXTRA_CENTS of extra budget (lib/plans/free-plan-server.ts
 * grantFreeCapOverride), and writes its failed article again. Administrators
 * only; the admin log is written before anything is queued.
 */

type Answer<T> = { ok: true; data: T } | { ok: false; error: string };

export type WriteAnywayPreview = {
  domain: string;
  /** This UTC month's recorded AI cost, in US cents. */
  monthCents: number;
  /** FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS. */
  capCents: number;
  extraCents: number;
  /** Today's ceiling already set, if the button was pressed before today. */
  forcedUntilCents: number | null;
};

/** How long ago a Free-limit failure is still offered again from the website's menu. */
const RECENT_FAILURE_DAYS = 14;

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

async function siteOf(websiteId: string) {
  if (!isUuid(websiteId)) return null;
  const [site] = await db
    .select({ id: websites.id, domain: websites.domain, organizationId: websites.organizationId })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  return site ?? null;
}

/** Why "Write anyway" cannot help this website, or null when it can. */
async function refusal(websiteId: string): Promise<string | null> {
  if (freePlanCostLimits().dailyBudgetCents === 0) {
    return "All Free generation is stopped (FREE_PLAN_DAILY_AI_BUDGET_CENTS is 0 in Vercel). Write anyway does not pass that emergency stop.";
  }
  if (!(await isFreePlanWebsite(websiteId))) return "This website is not on the Free plan, so the Free AI limit does not apply to it.";
  return null;
}

function refresh() {
  revalidatePath("/admin/articles");
  revalidatePath("/admin/websites");
}

/** What the confirmation shows: this month's spend against the cap, and what pressing adds. */
export async function writeAnywayPreview(websiteId: string): Promise<Answer<WriteAnywayPreview>> {
  await requireAdmin();
  const site = await siteOf(websiteId);
  if (!site) return { ok: false, error: "This website no longer exists." };
  const refused = await refusal(site.id);
  if (refused) return { ok: false, error: refused };
  const [monthCents, forcedUntilCents] = await Promise.all([freePlanMonthSpendCents(site.id), freeCapOverrideUntilCents(site.id)]);
  return {
    ok: true,
    data: {
      domain: site.domain,
      monthCents,
      capCents: freePlanCostLimits().monthlyCapCents,
      extraCents: FREE_CAP_OVERRIDE_EXTRA_CENTS,
      forcedUntilCents,
    },
  };
}

/**
 * Today's extra budget for the website, then its failed article written
 * again through the same path as the customer's own "Try again"
 * (requeueArticle): the month's Free article allowance still applies, and is
 * the one refusal left - said in full, with the budget kept for today.
 */
async function grantAndRetry(
  admin: { email: string },
  site: { id: string; domain: string; organizationId: string },
  article: { id: string; title: string | null } | null,
): Promise<Answer<{ untilCents: number; queued: boolean; articleId: string | null }>> {
  const refused = await refusal(site.id);
  if (refused) return { ok: false, error: refused };

  const { monthCents, untilCents } = await grantFreeCapOverride(site.id, admin.email);
  await recordAdminAction({
    actorEmail: admin.email,
    action: article ? "article.write_anyway" : "website.free_budget_granted",
    targetType: article ? "article" : "website",
    targetId: article ? article.id : site.id,
    organizationId: site.organizationId,
    summary: article
      ? `Write anyway: "${article.title || "Untitled article"}" on ${site.domain} - extra AI budget today up to ${usd(untilCents)} (spent ${usd(monthCents)} this month)`
      : `Extra Free AI budget today for ${site.domain}: up to ${usd(untilCents)} (spent ${usd(monthCents)} this month)`,
    detail: { websiteId: site.id, monthCents, untilCents, extraCents: FREE_CAP_OVERRIDE_EXTRA_CENTS },
  });

  if (!article) {
    refresh();
    return { ok: true, data: { untilCents, queued: false, articleId: null } };
  }
  const queued = await requeueArticle({ websiteId: site.id, articleId: article.id, status: "queued" });
  refresh();
  if (!queued.ok) {
    return {
      ok: false,
      error: `The extra budget for today is set (up to ${usd(untilCents)}), but the article could not be queued: ${queued.error}`,
    };
  }
  return { ok: true, data: { untilCents, queued: true, articleId: article.id } };
}

/** "Write anyway" on a failed article (Admin -> Articles). */
export async function writeArticleAnyway(articleId: string): Promise<Answer<{ untilCents: number; queued: boolean; articleId: string | null }>> {
  const admin = await requireAdmin();
  if (!isUuid(articleId)) return { ok: false, error: "Article not found." };
  const [article] = await db
    .select({ id: articles.id, title: articles.title, status: articles.status, websiteId: articles.websiteId })
    .from(articles)
    .where(eq(articles.id, articleId))
    .limit(1);
  if (!article) return { ok: false, error: "Article not found." };
  if (article.status !== "failed") return { ok: false, error: `This article has not failed (it is ${article.status}).` };
  const site = await siteOf(article.websiteId);
  if (!site) return { ok: false, error: "This website no longer exists." };
  return grantAndRetry(admin, site, article);
}

/**
 * "Write anyway (today)" from the website's menu (Admin -> Websites): the
 * same extra budget, and its newest article that failed on a Free limit in
 * the last RECENT_FAILURE_DAYS written again. With none, the budget alone:
 * what the schedule writes today goes ahead.
 */
export async function writeWebsiteAnyway(websiteId: string): Promise<Answer<{ untilCents: number; queued: boolean; articleId: string | null }>> {
  const admin = await requireAdmin();
  const site = await siteOf(websiteId);
  if (!site) return { ok: false, error: "This website no longer exists." };
  const [failed] = await db
    .select({ id: articles.id, title: articles.title })
    .from(articles)
    .where(
      and(
        eq(articles.websiteId, site.id),
        eq(articles.status, "failed"),
        inArray(articles.error, [FREE_PLAN_PAUSED, FREE_PLAN_PAUSED_TODAY]),
        gte(articles.updatedAt, new Date(Date.now() - RECENT_FAILURE_DAYS * 24 * 3_600_000)),
      ),
    )
    .orderBy(desc(articles.updatedAt))
    .limit(1);
  return grantAndRetry(admin, site, failed ?? null);
}
