import "server-only";

import { and, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";

import type { BatchRunOptions } from "@/lib/ai/batch";
import type { Reservation } from "@/lib/billing/spend-quota";
import { db } from "@/lib/db";
import { articles, spendReservations, usageEvents } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { deletedWrittenCount } from "@/lib/plans/free-flow-server";

import { BATCH_WAITING_STEP, batchedRun, startedBy } from "./batch-rules";
import { isWebsitesFirstArticle } from "./first-article-release";
import { readSwitch, switchKeys, switchOn } from "./website-switch";

/**
 * "Half-price daily articles" (lib/articles/batch-rules.ts): Off, chosen
 * websites, or all websites, set on Admin > Spending (lib/articles/
 * website-switch.ts). No row is Off, so it changes nothing until an
 * administrator turns it on.
 */
export const BATCH_ARTICLE_KEYS = switchKeys("batch_articles");

export const readBatchArticleSettings = (executor: Pick<Executor, "select"> = db) => readSwitch(BATCH_ARTICLE_KEYS, executor);

/** Off when it cannot be read: the article is then written the usual way. */
export async function batchArticlesOn(websiteId: string, executor: Pick<Executor, "select"> = db): Promise<boolean> {
  try {
    return await switchOn(BATCH_ARTICLE_KEYS, websiteId, executor);
  } catch (error) {
    console.error("[batch-articles] the setting could not be read; the article is written the usual way", error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * The website's first article, in the senses RepGet already uses: the one
 * the first-article release treats as first (lib/articles/first-article-
 * release.ts isWebsitesFirstArticle: its earliest article, nothing of the
 * website sent, published or approved), or any article of a website that
 * has none written yet, nor one written and deleted (Admin's "first article"
 * status, lib/articles/first-article-status.ts). Either way the customer is
 * still waiting for their first article, so it stays fast.
 */
export async function firstArticleForBatch(articleId: string, websiteId: string): Promise<boolean> {
  if (await isWebsitesFirstArticle(articleId)) return true;
  const [written] = await db
    .select({ id: articles.id })
    .from(articles)
    .where(and(eq(articles.websiteId, websiteId), ne(articles.id, articleId), isNull(articles.translationOf), isNotNull(articles.bodyHtml)))
    .limit(1);
  if (written) return false;
  return (await deletedWrittenCount(websiteId)) === 0;
}

/**
 * Whether this run is batched (batchedRun), asked once in the job's first
 * step. Only what the answer needs is read: nothing for a person's run.
 * Anything that cannot be read leaves the article fast.
 */
export async function batchedArticle(input: { articleId: string; websiteId: string; event: { automatic?: unknown } }): Promise<boolean> {
  const who = startedBy(input.event);
  if (who !== "scheduler") return false;
  const switchCovers = await batchArticlesOn(input.websiteId);
  if (!switchCovers) return false;
  try {
    return batchedRun({ startedBy: who, switchCovers, firstArticle: await firstArticleForBatch(input.articleId, input.websiteId) });
  } catch (error) {
    console.error("[batch-articles] the first article could not be told; the article is written the usual way", error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * What a batched run of the generation job needs (lib/ai/batch.ts):
 *  - onWaiting keeps a waiting article alive, as a paused one is kept
 *    (lib/articles/waiting-article.ts): articles.updated_at, read by the
 *    dead-job sweeps and "Try again", and the run's reservations'
 *    created_at, read by the abandoned-slot sweep. And it says so on the
 *    article (BATCH_WAITING_STEP);
 *  - recorded: whether this batch's answer is in usage_events already, found
 *    by the article's own index.
 */
export function articleBatchRun(input: { articleId: string; runKey: string; reservations: Reservation[] | undefined }): BatchRunOptions {
  const { articleId } = input;
  return {
    runKey: input.runKey,
    async onWaiting() {
      const now = new Date();
      await db
        .update(articles)
        .set({ generationStep: BATCH_WAITING_STEP, updatedAt: now })
        .where(and(eq(articles.id, articleId), inArray(articles.status, ["queued", "generating"])));
      const ids = (input.reservations ?? []).map((reservation) => reservation.id);
      if (ids.length) {
        await db.update(spendReservations).set({ createdAt: now, updatedAt: now }).where(and(inArray(spendReservations.id, ids), eq(spendReservations.state, "reserved")));
      }
    },
    async recorded(batchId) {
      try {
        const [row] = await db
          .select({ id: usageEvents.id })
          .from(usageEvents)
          .where(and(sql`${usageEvents.metadata} ->> 'articleId' = ${articleId}`, sql`${usageEvents.metadata} ->> 'batchId' = ${batchId}`))
          .limit(1);
        return Boolean(row);
      } catch (error) {
        // Recorded again rather than never: a cost counted twice shows; a missing one does not.
        console.error("[batch-articles] could not tell whether a batch was recorded", error instanceof Error ? error.message : error);
        return false;
      }
    },
  };
}
