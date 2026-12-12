import { and, eq, gte, inArray, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { articles, creditSettings } from "@/lib/db/schema";

/**
 * Failed articles the administrators still have to look at (client,
 * 2026-12-12: Admin -> Articles kept its "1" for a failed article - "Free
 * monthly AI limit reached" - with no way to clear it).
 *
 * The failed-analysis pattern exactly (lib/admin/failed-analysis.ts): a
 * failure counts until the article is generated again, deleted, or an
 * administrator DISMISSES it. A dismissal is one credit_settings row
 * `failed_article_dismissed:<articleId>`, value 1, its updated_at the moment
 * of the dismissal. It covers the failure it was given for only: an article
 * that fails again later (articles.updated_at moves past the dismissal)
 * counts again. No migration.
 */
export const FAILED_ARTICLE_DISMISSED_PREFIX = "failed_article_dismissed:";

export const failedArticleDismissedKey = (articleId: string) => `${FAILED_ARTICLE_DISMISSED_PREFIX}${articleId}`;

/** The badge notice line these are counted in (lib/admin/badges.ts), where its Dismiss button sits. */
export const FAILED_ARTICLES_WHAT = "failed in the last 30 days";

/** How far back the menu badge counts failures (the overview counts them all). */
export const FAILED_ARTICLE_DAYS = 30;

/**
 * Which failures a "Dismiss all" covers, so it clears exactly what its line
 * counts: "recent" the menu badge's (and the Articles notice's) last 30
 * days, "all" the overview's every open failure.
 */
export type FailedArticleScope = "recent" | "all";

/** The start of the badge's window: failures updated since then count in the menu. */
export function recentFailureSince(now: Date = new Date()): Date {
  return new Date(now.getTime() - FAILED_ARTICLE_DAYS * 86_400_000);
}

/** True for an article whose current failure an administrator dismissed. */
function dismissedSql(): SQL<boolean> {
  return sql<boolean>`exists (
    select 1 from ${creditSettings} cs
    where cs.key = ${FAILED_ARTICLE_DISMISSED_PREFIX} || ${articles.id}::text
      and cs.value > 0
      and cs.updated_at >= ${articles.updatedAt}
  )`;
}

/**
 * Failed articles nobody dismissed: what the admin overview counts, and,
 * with `since`, the menu badge.
 */
export function openFailedArticleSql(since?: Date): SQL | undefined {
  return and(eq(articles.status, "failed"), since ? gte(articles.updatedAt, since) : undefined, sql`not ${dismissedSql()}`);
}

/** Of these articles, the failed ones whose failure was dismissed (the Articles list marks them). */
export async function dismissedFailedArticles(articleIds: string[]): Promise<Set<string>> {
  if (articleIds.length === 0) return new Set();
  const rows = await db
    .select({ id: articles.id })
    .from(articles)
    .where(and(inArray(articles.id, articleIds), eq(articles.status, "failed"), dismissedSql()));
  return new Set(rows.map((row) => row.id));
}

/** The open failed articles in a scope, newest failure first (Dismiss all). */
export async function openFailedArticles(
  limit = 500,
  scope: FailedArticleScope = "all",
  now: Date = new Date(),
): Promise<{ id: string; title: string; websiteId: string }[]> {
  return db
    .select({ id: articles.id, title: articles.title, websiteId: articles.websiteId })
    .from(articles)
    .where(openFailedArticleSql(scope === "recent" ? recentFailureSince(now) : undefined))
    .orderBy(sql`${articles.updatedAt} desc`)
    .limit(limit);
}
