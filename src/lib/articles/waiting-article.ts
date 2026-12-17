import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import type { Reservation } from "@/lib/billing/spend-quota";
import { db } from "@/lib/db";
import { articles, spendReservations } from "@/lib/db/schema";
import type { PauseNote } from "@/lib/spending/pause-scope";
import { ARTICLE_WAITING_STEP } from "@/lib/spending/services";
import type { WaitingOptions } from "@/lib/spending/waiting-step";

/**
 * An article whose writing waits because a service takes no paid call now
 * (lib/spending/waiting-step.ts). It stays "generating", with this step, and
 * keeps its slot.
 */
export const WAITING_STEP = ARTICLE_WAITING_STEP;

/**
 * How long a waiting article may be silent before a press of "Try again" may
 * start another job: longer than its longest wait (four hours), shorter than
 * the six hours after which any silent article counts as dead.
 */
export const WAITING_STALE_MS = 5 * 60 * 60 * 1000;

/**
 * Which refusals an article waits for. RepGet's own limit: always. The
 * provider's own limit: where the article cannot be written without it. A
 * picture it refuses is left out as before, because the text is ready and a
 * cover can be added later.
 */
export function articleWaitsFor({ service, reason }: PauseNote): boolean {
  return reason === "limit" || service === "anthropic" || service === "dataforseo";
}

/**
 * Keeps a waiting article alive: the jobs that look for dead ones read
 * articles.updated_at, and the sweep that hands abandoned slots back reads
 * spend_reservations.created_at (lib/billing/spend-quota.ts).
 */
export function waitingArticle(articleId: string, reservations: Reservation[] | undefined): WaitingOptions {
  return {
    waitsFor: articleWaitsFor,
    async onPause() {
      const now = new Date();
      const [row] = await db.select({ step: articles.generationStep }).from(articles).where(eq(articles.id, articleId)).limit(1);
      await db
        .update(articles)
        .set({ generationStep: WAITING_STEP, updatedAt: now })
        .where(and(eq(articles.id, articleId), inArray(articles.status, ["queued", "generating"])));
      const ids = (reservations ?? []).map((reservation) => reservation.id);
      if (ids.length) {
        await db.update(spendReservations).set({ createdAt: now, updatedAt: now }).where(and(inArray(spendReservations.id, ids), eq(spendReservations.state, "reserved")));
      }
      return row?.step && row.step !== WAITING_STEP ? row.step : null;
    },
    async onResume(step) {
      await db
        .update(articles)
        .set({ generationStep: typeof step === "string" ? step : "outline", updatedAt: new Date() })
        .where(and(eq(articles.id, articleId), eq(articles.generationStep, WAITING_STEP)));
    },
  };
}
