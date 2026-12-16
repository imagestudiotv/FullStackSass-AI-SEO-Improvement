import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

import { DROPPED_TOPIC_STATUS } from "@/lib/admin/draft-deletion-rules.mjs";
import { QUALITY_WRITER_MODEL } from "@/lib/ai/article-tasks";
import { MODELS } from "@/lib/ai/client";
import { articleGuardOn } from "@/lib/articles/article-guard";
import { isEntitledToSpend } from "@/lib/billing/entitled";
import { db } from "@/lib/db";
import { articles, calendarItems, clusters, freePlanEvents, keywords, websites } from "@/lib/db/schema";
import { DAYS_PER_MONTH } from "@/lib/keywords/cadence";
import { planCalendar, scheduleDates, type TitleCheck } from "@/lib/keywords/calendar";
import type { KeywordCluster } from "@/lib/keywords/cluster";
import { LEAD_TOPICS, leadWithOffers, type TermFacts } from "@/lib/keywords/first-topics";
import { articlesToPlan, lockPlan, planSchedule } from "@/lib/keywords/replan";
import { inferSiteType } from "@/lib/keywords/site-type";
import { trackTitleRetry } from "@/lib/keywords/title-retry-cost";
import { admitTopics, businessScope, checkFit, scopeIsKnown, topicItems, topicTitles, type BusinessScope } from "@/lib/keywords/topic-fit";
import { normalizeTerm } from "@/lib/keywords/variants";
import { recordPipelineEvent, type PipelineEvent } from "@/lib/pipeline-events";
import { businessFactsFor } from "@/lib/quality/facts";
import { isQualityV2 } from "@/lib/quality/switch";
import { coveredTopics } from "@/lib/sites/covered";
import { withoutCovered } from "@/lib/sites/covered-match";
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
 *
 * ON THE SAFER ARTICLE RULES (lib/articles/article-guard.ts) the stored
 * keywords pass the same check as a new plan's, in one check before anything
 * is moved: only what fits the business is planned, and nothing the
 * website's own articles cover. Fewer than thirty is then the right answer.
 * A check that could not be made and cost nothing is tried again later.
 */

/** free_plan_events.kind of a website whose plan the flow extended (source: the website id). */
export const FLOW_PLAN_EVENT = "free_flow_plan";

/** Fewer topics than this in all (started or not): planned before the switch. */
export const FLOW_PLAN_BELOW = 10;

export type FlowPlanOutcome =
  | { status: "extended"; redated: number; added: number }
  | { status: "skipped"; reason: "not_in_flow" | "planned" | "already_tried" | "paused" | "no_keywords" | "not_checked" | "no_fit" };

/** Unstarted planned topics, the way replan.ts counts them (articles.id written out: see free-flow-server.ts). */
const unstarted = sql`(${calendarItems.status} = 'planned' and not exists (select 1 from articles ua where ua.calendar_item_id = calendar_items.id))`;

/** The stored topics that may be planned on the safer rules, or null when the check could not be made and cost nothing. */
async function admitStored(
  site: { websiteId: string; organizationId: string },
  grouped: KeywordCluster[],
  scope: BusinessScope,
  typed: Set<string>,
): Promise<{ clusters: KeywordCluster[]; professional: Set<string> } | null> {
  const { websiteId, organizationId } = site;
  const note = (code: string, level: PipelineEvent["level"], detail: PipelineEvent["detail"]) =>
    recordPipelineEvent({ stage: "planning", code, level, websiteId, detail, dedupeKey: `${websiteId}:${FLOW_PLAN_EVENT}:${code}` });

  const check = await checkFit(scope, topicItems(grouped, new Set()), { strict: true, siteType: inferSiteType(scope) });
  const tokens = check.usage.inputTokens + check.usage.outputTokens;
  if (tokens > 0) {
    const price = PRICING.llm[MODELS.EXTRACTION as keyof typeof PRICING.llm];
    await track(organizationId, {
      kind: "llm",
      websiteId,
      provider: "anthropic",
      model: MODELS.EXTRACTION,
      quantity: tokens,
      costUsd: (check.usage.inputTokens / 1000) * price.inputPer1k + (check.usage.outputTokens / 1000) * price.outputPer1k,
      metadata: { purpose: "topic_fit", keywords: check.sentToModel, rejected: check.rejected.length, freeFlow: true },
    });
  }
  if (check.modelSkipped) {
    await note(check.sentToModel > 0 ? "fit_check_partial" : "fit_check_unavailable", "warning", { profileKnown: scopeIsKnown(scope), checked: check.sentToModel });
    if (tokens === 0 && scopeIsKnown(scope)) return null;
  }
  const admitted = admitTopics(grouped, check, typed);
  if (admitted.unchecked.length > 0) await note("topics_unchecked_dropped", "warning", { dropped: admitted.unchecked.length });
  if (admitted.clusters.length === 0) await note("no_topic_fits", "warning", { rejected: admitted.rejected.length, unchecked: admitted.unchecked.length });
  return { clusters: admitted.clusters, professional: new Set(check.professional.map(normalizeTerm).filter((term) => !typed.has(term))) };
}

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
  const [claim] = await db
    .insert(freePlanEvents)
    .values({ organizationId, userId: null, kind: FLOW_PLAN_EVENT, source: websiteId, createdAt: now })
    .returning({ id: freePlanEvents.id });

  const layout = await planSchedule(websiteId, now);
  const kept = await db
    .select({ id: calendarItems.id })
    .from(calendarItems)
    .where(and(eq(calendarItems.websiteId, websiteId), unstarted))
    .orderBy(sql`${calendarItems.scheduledFor} asc nulls last`, asc(calendarItems.createdAt));
  const { count } = await articlesToPlan(websiteId);
  const wanted = Math.min(count, FREE_FLOW_PLANNED_TOPICS) - kept.length;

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
  const [website] = await db.select().from(websites).where(eq(websites.id, websiteId)).limit(1);
  const scopeNow = async () => businessScope(website, await businessFactsFor(websiteId));

  // Checked before anything is moved: a check to try again later leaves the plan as it is.
  let guarded: { scope: BusinessScope; clusters: KeywordCluster[]; professional: Set<string> } | null = null;
  if (website && wanted > 0 && grouped.length > 0 && (await articleGuardOn(websiteId))) {
    const scope = await scopeNow();
    const typed = new Set(stored.filter((row) => row.source === "manual").map((row) => normalizeTerm(row.term)));
    const admitted = await admitStored(site, grouped, scope, typed);
    if (!admitted) {
      await db.delete(freePlanEvents).where(eq(freePlanEvents.id, claim.id));
      return { status: "skipped", reason: "not_checked" };
    }
    guarded = { scope, ...admitted };
  }

  // 1. The topics already planned move to one a day, from today, in their order.
  const keptDates = scheduleDates(kept.length, now, { perMonth: DAYS_PER_MONTH, everyDays: 1, notBefore: layout.notBefore, perDay: 1 });
  for (const [index, item] of kept.entries()) {
    await db.update(calendarItems).set({ scheduledFor: keptDates[index], updatedAt: now }).where(eq(calendarItems.id, item.id));
  }

  // 2. The rest of the thirty, in one planning call.
  if (wanted <= 0) return { status: "extended", redated: kept.length, added: 0 };
  if (grouped.length === 0) return { status: "skipped", reason: "no_keywords" };
  const intents = new Map(stored.filter((row) => row.intent).map((row) => [row.term, row.intent as string]));

  const model = isQualityV2({ id: websiteId, createdAt: website?.createdAt ?? null }) ? QUALITY_WRITER_MODEL : MODELS.GENERATION;
  const covered = await coveredTopics(websiteId);
  const planTitles = await db.select({ title: calendarItems.title, keyword: calendarItems.targetKeyword, status: calendarItems.status }).from(calendarItems).where(eq(calendarItems.websiteId, websiteId));
  const written = await db.select({ title: articles.title }).from(articles).where(eq(articles.websiteId, websiteId));

  /*
    The topics already planned come first and stay as the customer sees them,
    so only where there are fewer than three do the new ones still begin with
    what the business sells (lib/keywords/first-topics.ts).
  */
  const firstLeft = LEAD_TOPICS - Number(topics);
  let leading = grouped;
  if (guarded) {
    /*
      What RepGet wrote stays in: the flow gives a keyword several angles.
      What the website's own articles cover, and the topics the team dropped,
      do not come back.
    */
    const droppedTopics = planTitles.flatMap((row) => (row.status === DROPPED_TOPIC_STATUS && row.keyword ? [row.keyword] : []));
    leading = withoutCovered(guarded.clusters, { ...covered, writtenTitles: [], writtenKeywords: droppedTopics }).clusters;
    if (leading.length === 0) return { status: "skipped", reason: "no_fit" };
  }
  if (website && firstLeft > 0) {
    const scope = guarded?.scope ?? (await scopeNow());
    const facts: TermFacts = new Map(stored.map((row) => [normalizeTerm(row.term), { intent: row.intent, score: row.score, manual: row.source === "manual" }]));
    leading = leadWithOffers(leading, firstLeft, { scope, siteType: inferSiteType(scope), facts, ...(guarded ? { skip: guarded.professional } : {}) });
  }

  const titleChecks: TitleCheck[] = [];
  const titled = await planCalendar(leading, wanted, intents, {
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
    ...(guarded ? { guarded: true, professional: guarded.professional } : {}),
  });
  const planned = guarded ? topicTitles(titled, guarded.scope, website?.language ?? null) : titled;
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

  // Counted again under the plan's lock (replan.ts): research or the customer may have changed the calendar during the calls above.
  const added = await db.transaction(async (tx) => {
    await lockPlan(tx, websiteId);
    const now = await tx.select({ title: calendarItems.title, waiting: sql<boolean>`${unstarted}` }).from(calendarItems).where(eq(calendarItems.websiteId, websiteId));
    const taken = new Set(now.map((row) => normalizeTerm(row.title)));
    const left = Math.min((await articlesToPlan(websiteId, tx)).count, FREE_FLOW_PLANNED_TOPICS) - now.filter((row) => row.waiting).length;
    const keep = planned.filter((article) => !taken.has(normalizeTerm(article.title))).slice(0, Math.max(Math.min(left, wanted), 0));
    if (keep.length === 0) return 0;
    const ids = new Map((await tx.select({ id: clusters.id, name: clusters.name }).from(clusters).where(eq(clusters.websiteId, websiteId))).map((row) => [row.name, row.id]));
    await tx.insert(calendarItems).values(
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
    return keep.length;
  });
  return { status: "extended", redated: kept.length, added };
}
