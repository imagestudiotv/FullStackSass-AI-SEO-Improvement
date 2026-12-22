import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";

import { costBreakdown, SETUP_PURPOSES, type RecordedCost, type StageCost } from "@/lib/articles/article-budget";
import { articleCost, type ArticleCost } from "@/lib/articles/article-cost";
import { bannerWordsReused } from "@/lib/articles/blocks/banner-reuse-store";
import { db } from "@/lib/db";
import { usageEvents } from "@/lib/db/schema";

const text = (value: unknown) => (typeof value === "string" ? value : null);

export type CostedArticle = { id: string; status: string; hasText: boolean };

/**
 * The recorded cost of each article of one page, in ONE query. Call it only
 * after requireAdmin (the pages' own reads do that). An article without an
 * entry has nothing recorded.
 */
export async function articleCosts(articles: CostedArticle[], reused: ReadonlySet<string> = new Set()): Promise<Map<string, ArticleCost>> {
  if (articles.length === 0) return new Map();
  const articleId = sql<string>`${usageEvents.metadata}->>'articleId'`;
  const rows = await db
    .select({ costUsd: usageEvents.costUsd, metadata: usageEvents.metadata, at: usageEvents.createdAt })
    .from(usageEvents)
    .where(inArray(articleId, articles.map((article) => article.id)));
  const byArticle = new Map<string, RecordedCost[]>();
  for (const { costUsd, metadata, at } of rows) {
    const meta = (metadata ?? {}) as Record<string, unknown>;
    const id = text(meta.articleId);
    if (!id) continue;
    const row: RecordedCost = {
      costUsd: costUsd === null ? null : Number(costUsd),
      at,
      purpose: text(meta.purpose),
      costBasis: text(meta.costBasis),
      outcome: text(meta.outcome),
      articleId: id,
      runId: text(meta.runId),
    };
    byArticle.set(id, [...(byArticle.get(id) ?? []), row]);
  }
  const costs = new Map<string, ArticleCost>();
  for (const article of articles) {
    const current = article.hasText || article.status === "generating" || article.status === "queued";
    const cost = articleCost(byArticle.get(article.id) ?? [], { id: article.id, current, bannerWordsReused: reused.has(article.id) });
    if (cost) costs.set(article.id, cost);
  }
  return costs;
}

/** For a page that must open even when the costs cannot be read: null says so. */
export async function articleCostsOrNull(articles: CostedArticle[], reused?: ReadonlySet<string>): Promise<Map<string, ArticleCost> | null> {
  try {
    return await articleCosts(articles, reused);
  } catch (error) {
    console.error("[admin] the articles' costs could not be read", error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * What one article cost, for its own page. Undefined: it could not be read; null: nothing is recorded.
 * With whether its banners use saved words ("Reuse article banners"), which no recorded call can tell.
 */
export async function oneArticleCost(article: CostedArticle): Promise<ArticleCost | null | undefined> {
  const reused = (await bannerWordsReused(article.id)) ? new Set([article.id]) : new Set<string>();
  const costs = await articleCostsOrNull([article], reused);
  return costs ? (costs.get(article.id) ?? null) : undefined;
}

/** What analysing a website and planning its topics cost since it was added. Null: it could not be read. */
export async function websiteSetupCost(websiteId: string): Promise<StageCost | null> {
  try {
    const purpose = sql<string>`${usageEvents.metadata}->>'purpose'`;
    const rows = await db
      .select({ costUsd: usageEvents.costUsd, purpose, costBasis: sql<string | null>`${usageEvents.metadata}->>'costBasis'`, at: usageEvents.createdAt })
      .from(usageEvents)
      .where(and(eq(usageEvents.websiteId, websiteId), inArray(purpose, SETUP_PURPOSES)));
    const { stages } = costBreakdown(rows.map((row) => ({ ...row, costUsd: row.costUsd === null ? null : Number(row.costUsd) })), new Set());
    return stages.setup ?? { measuredUsd: 0, estimatedUsd: 0, unknownCalls: 0 };
  } catch (error) {
    console.error("[admin] the website's setup cost could not be read", error instanceof Error ? error.message : error);
    return null;
  }
}
