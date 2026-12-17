import "server-only";

import { and, eq, gte, isNotNull } from "drizzle-orm";

import { costBreakdown, optionalWorkFits, type CostBreakdown, type OptionalWork } from "@/lib/articles/article-budget";
import { QUALITY_WRITER_MODEL } from "@/lib/ai/article-tasks";
import { calendarMonth } from "@/lib/billing/entitlement-period";
import { db } from "@/lib/db";
import { articles, usageEvents } from "@/lib/db/schema";
import { recordPipelineEvent } from "@/lib/pipeline-events";
import { freePlanResetsAt, type FreePlanPauseReason } from "@/lib/plans/free-plan";
import { freePlanBudget, isFreePlanWebsite } from "@/lib/plans/free-plan-server";
import { PRICING } from "@/lib/usage";

/**
 * The AI budget of one website, read when a job is about to spend. The steps'
 * costs and the rule are lib/articles/article-budget.ts.
 */
export type WebsiteBudget =
  /** A paid plan: RepGet's cost caps are Free's only. */
  | { limited: false }
  | { limited: true; leftUsd: number; limit: FreePlanPauseReason; resetsAt: Date };

export async function budgetFor(websiteId: string, now: Date = new Date()): Promise<WebsiteBudget> {
  if (!(await isFreePlanWebsite(websiteId))) return { limited: false };
  const { leftCents, limit } = await freePlanBudget(websiteId, now);
  return { limited: true, leftUsd: leftCents / 100, limit, resetsAt: freePlanResetsAt(limit, now) };
}

/**
 * May this article pay for optional work? Asked inside the step that would
 * pay. False: leave the work out and go on - the article is complete without
 * it, and what is left is kept for its own steps and checks. Recorded once
 * per run and kind of work.
 *
 * Asked only for articles on the safer rules (brief.guarded): the others keep
 * spending as before. Throws when the budget cannot be read, so the step is
 * tried again.
 */
export async function optionalWorkAllowed(
  input: { websiteId: string; articleId: string; /** The run, as its other events are keyed (generationRunOf). */ runKey: string; work: OptionalWork; /** The article is on "Lower-cost articles": its steps cost less. */ lowerCost?: boolean },
  now: Date = new Date(),
): Promise<boolean> {
  const budget = await budgetFor(input.websiteId, now);
  if (!budget.limited) return true;
  if (optionalWorkFits(input.work, budget.leftUsd, { prices: PRICING.llm, model: QUALITY_WRITER_MODEL, lowerCost: input.lowerCost })) return true;
  await recordPipelineEvent({
    stage: "budget", code: "optional_work_skipped", level: "info",
    websiteId: input.websiteId, articleId: input.articleId,
    detail: { work: input.work, leftCents: Math.round(budget.leftUsd * 100), limit: budget.limit },
    dedupeKey: `${input.runKey}:budget:optional_work_skipped:${input.work}`,
  });
  return false;
}

/** A website's recorded costs this UTC month by stage (costBreakdown). */
export async function websiteCostBreakdown(websiteId: string, now: Date = new Date()): Promise<CostBreakdown> {
  const [rows, written] = await Promise.all([
    db
      .select({ costUsd: usageEvents.costUsd, metadata: usageEvents.metadata, at: usageEvents.createdAt })
      .from(usageEvents)
      .where(and(eq(usageEvents.websiteId, websiteId), gte(usageEvents.createdAt, calendarMonth(now).start))),
    db.select({ id: articles.id }).from(articles).where(and(eq(articles.websiteId, websiteId), isNotNull(articles.bodyHtml))),
  ]);
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  return costBreakdown(
    rows.map(({ costUsd, metadata, at }) => {
      const meta = (metadata ?? {}) as Record<string, unknown>;
      return {
        costUsd: costUsd === null ? null : Number(costUsd), at,
        purpose: text(meta.purpose), costBasis: text(meta.costBasis), outcome: text(meta.outcome), articleId: text(meta.articleId), runId: text(meta.runId),
      };
    }),
    new Set(written.map((article) => article.id)),
  );
}
