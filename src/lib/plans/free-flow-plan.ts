import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

import { QUALITY_WRITER_MODEL } from "@/lib/ai/article-tasks";
import { MODELS } from "@/lib/ai/client";
import { isEntitledToSpend } from "@/lib/billing/entitled";
import { db } from "@/lib/db";
import { articles, calendarItems, clusters, freePlanEvents, keywords, websites } from "@/lib/db/schema";
import { DAYS_PER_MONTH } from "@/lib/keywords/cadence";
import { planCalendar, scheduleDates, type TitleCheck } from "@/lib/keywords/calendar";
import type { KeywordCluster } from "@/lib/keywords/cluster";
import { LEAD_TOPICS, leadWithOffers, type TermFacts } from "@/lib/keywords/first-topics";
import { articlesToPlan, planSchedule } from "@/lib/keywords/replan";
import { inferSiteType } from "@/lib/keywords/site-type";
import { trackTitleRetry } from "@/lib/keywords/title-retry-cost";
import { businessScope } from "@/lib/keywords/topic-fit";
import { normalizeTerm } from "@/lib/keywords/variants";
import { businessFactsFor } from "@/lib/quality/facts";
import { isQualityV2 } from "@/lib/quality/switch";
import { coveredTopics } from "@/lib/sites/covered";
import { PRICING, track } from "@/lib/usage";

import { FREE_FLOW_PLANNED_TOPICS } from "./free-flow";
import { inFreeFlow } from "./free-flow-server";

/**
 * THE FLOW'S PLAN FOR A WEBSITE PLANNED BEFORE THE SWITCH (review, 12 Dec 2026).
 *
 * A Free website planned before the "Free 3-article flow" switch went on has
 * Free's four topics a week apart. The flow wants about thirty, a day apart:
 * three free, the rest shown locked. Once per website, the first time the
 * flow's cron sees it: its unstarted topics are moved to one a day from
 * today, and ONE planCalendar call adds the rest after them, from the
 * keywords research already stored - no new research. Within the Free AI
 * caps (isEntitledToSpend), and recorded as AI spend so they count it.
 *
 * Tried once: a free_plan_events row (kind FLOW_PLAN_EVENT, source the
 * website id) is written before the call, so a failure is not retried every
 * three hours. A website paused by the caps is tried again on a later run.
 */

/** free_plan_events.kind of a website whose plan the flow extended (source: the website id). */
export const FLOW_PLAN_EVENT = "free_flow_plan";

/** Fewer topics than this in all (started or not): planned before the switch. */
export const FLOW_PLAN_BELOW = 10;

export type FlowPlanOutcome =
  | { status: "extended"; redated: number; added: number }
  | { status: "skipped"; reason: "not_in_flow" | "planned" | "already_tried" | "paused" | "no_keywords" };

/** Unstarted planned topics, the way replan.ts counts them (articles.id written out: see free-flow-server.ts). */
const unstarted = sql`(${calendarItems.status} = 'planned' and not exists (select 1 from articles ua where ua.calendar_item_id = calendar_items.id))`;

export async function extendFlowPlan(site: { websiteId: string; organizationId: string }, now: Date = new Date()): Promise<FlowPlanOutcome> {
  const { websiteId, organizationId } = site;
  if (!(await inFreeFlow(websiteId))) return { status: "skipped", reason: "not_in_flow" };

  const [{ n: topics } = { n: 0 }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(calendarItems)
    .where(eq(calendarItems.websiteId, websiteId));
  if (Number(topics) >= FLOW_PLAN_BELOW) return { status: "skipped", reason: "planned" };

  const [tried] = await db
    .select({ id: freePlanEvents.id })
    .from(freePlanEvents)
    .where(and(eq(freePlanEvents.organizationId, organizationId), eq(freePlanEvents.kind, FLOW_PLAN_EVENT), eq(freePlanEvents.source, websiteId)))
    .limit(1);
  if (tried) return { status: "skipped", reason: "already_tried" };

  // The Free AI caps: paused this month or today, the next run tries again.
  const entitled = await isEntitledToSpend(websiteId, { freeArticles: true });
  if (!entitled.ok) return { status: "skipped", reason: "paused" };

  // Claimed before the AI call: one attempt per website.
  await db.insert(freePlanEvents).values({ organizationId, userId: null, kind: FLOW_PLAN_EVENT, source: websiteId, createdAt: now });

  // 1. The topics already planned move to one a day, from today, in their order.
  const layout = await planSchedule(websiteId, now);
  const kept = await db
    .select({ id: calendarItems.id })
    .from(calendarItems)
    .where(and(eq(calendarItems.websiteId, websiteId), unstarted))
    .orderBy(sql`${calendarItems.scheduledFor} asc nulls last`, asc(calendarItems.createdAt));
  const keptDates = scheduleDates(kept.length, now, { perMonth: DAYS_PER_MONTH, everyDays: 1, notBefore: layout.notBefore, perDay: 1 });
  for (const [index, item] of kept.entries()) {
    await db.update(calendarItems).set({ scheduledFor: keptDates[index], updatedAt: now }).where(eq(calendarItems.id, item.id));
  }

  // 2. The rest of the thirty, in one planning call.
  const { count } = await articlesToPlan(websiteId);
  const wanted = Math.min(count, FREE_FLOW_PLANNED_TOPICS) - kept.length;
  if (wanted <= 0) return { status: "extended", redated: kept.length, added: 0 };

  const stored = await db
    .select({ term: keywords.term, intent: keywords.intent, score: keywords.priorityScore, source: keywords.source, cluster: clusters.name, pillar: clusters.pillarKeyword })
    .from(keywords)
    .innerJoin(clusters, eq(clusters.id, keywords.clusterId))
    .where(eq(keywords.websiteId, websiteId))
    .orderBy(sql`${keywords.priorityScore} desc nulls last`);
  const byCluster = new Map<string, KeywordCluster>();
  for (const row of stored) {
    const cluster = byCluster.get(row.cluster) ?? { name: row.cluster, pillarKeyword: row.pillar ?? row.term, terms: [] };
    cluster.terms.push(row.term);
    byCluster.set(row.cluster, cluster);
  }
  const grouped = [...byCluster.values()];
  if (grouped.length === 0) return { status: "skipped", reason: "no_keywords" };
  const intents = new Map(stored.filter((row) => row.intent).map((row) => [row.term, row.intent as string]));

  const [website] = await db.select().from(websites).where(eq(websites.id, websiteId)).limit(1);
  const model = isQualityV2({ id: websiteId, createdAt: website?.createdAt ?? null }) ? QUALITY_WRITER_MODEL : MODELS.GENERATION;
  const covered = await coveredTopics(websiteId);
  const planTitles = await db.select({ title: calendarItems.title }).from(calendarItems).where(eq(calendarItems.websiteId, websiteId));
  const written = await db.select({ title: articles.title }).from(articles).where(eq(articles.websiteId, websiteId));

  /*
    The topics already planned come first and stay as the customer sees them,
    so only where there are fewer than three do the new ones still begin with
    what the business sells (lib/keywords/first-topics.ts).
  */
  const firstLeft = LEAD_TOPICS - Number(topics);
  let leading = grouped;
  if (website && firstLeft > 0) {
    const scope = businessScope(website, await businessFactsFor(websiteId));
    const facts: TermFacts = new Map(stored.map((row) => [normalizeTerm(row.term), { intent: row.intent, score: row.score, manual: row.source === "manual" }]));
    leading = leadWithOffers(grouped, firstLeft, { scope, siteType: inferSiteType(scope), facts });
  }

  const titleChecks: TitleCheck[] = [];
  const planned = await planCalendar(leading, wanted, intents, {
    ...layout,
    perMonth: DAYS_PER_MONTH,
    everyDays: 1,
    occupied: keptDates,
    repeatKeywords: true,
    existingTitles: [...covered.siteTitles, ...covered.writtenTitles, ...planTitles.map((row) => row.title), ...written.map((row) => row.title)],
    language: website?.language ?? null,
    brandName: website?.brandName ?? null,
    onTitleCheck: (check) => titleChecks.push(check),
    model,
  });
  await trackTitleRetry(organizationId, websiteId, model, titleChecks[0] ?? null);

  const price = PRICING.llm[model as keyof typeof PRICING.llm];
  if (price) {
    await track(organizationId, {
      kind: "llm",
      websiteId,
      provider: "anthropic",
      model,
      costUsd: 0.5 * price.inputPer1k + 0.5 * price.outputPer1k,
      metadata: { purpose: "calendar_planning", articles: planned.length, freeFlow: true },
    });
  }

  const keep = planned.slice(0, wanted);
  if (keep.length > 0) {
    const ids = new Map((await db.select({ id: clusters.id, name: clusters.name }).from(clusters).where(eq(clusters.websiteId, websiteId))).map((row) => [row.name, row.id]));
    await db.insert(calendarItems).values(
      keep.map((article) => ({
        websiteId,
        clusterId: ids.get(article.clusterName) ?? null,
        title: article.title,
        targetKeyword: article.targetKeyword,
        intent: article.intent,
        scheduledFor: article.scheduledFor,
        status: "planned",
      })),
    );
  }
  return { status: "extended", redated: kept.length, added: keep.length };
}
