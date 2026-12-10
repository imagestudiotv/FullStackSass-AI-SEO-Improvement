import "server-only";

import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { articles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { isFreePlanWebsite } from "@/lib/plans/free-plan-server";

/**
 * FREE WRITES WHILE ITS ARTICLES ARE USED (Daniel, 10 Dec 2026: "for free
 * users if after 2 articles no one is published to stop the article writing
 * ... to spend less but still giving strong contribute").
 *
 * A Free website keeps at most FREE_WAITING_LIMIT written articles waiting to
 * be published. With that many waiting, no new article is started - not by
 * the daily run (inngest/functions/scheduled-articles.ts), not by a press of
 * Write, not as a second try of one whose writing failed. Publishing any one
 * of them frees the place, so the plan carries on by itself: a website that
 * publishes what it gets keeps its 4 articles a month, one that never does
 * stops after 2.
 *
 * "Published" is what the app already shows as published
 * (lib/articles/publishing-queue-state.ts): sent live by RepGet, or found
 * live on the customer's own website - by the daily live-article check, which
 * reads every website, Free and unconnected ones included
 * (lib/indexing/live-check.ts), or because the customer pasted the link on
 * the article page. A copy edited beyond recognition, or a website that
 * blocks visitors, is found only through the pasted link; the notice and the
 * email say so.
 *
 * Counted from the articles as they are now: a deleted article no longer
 * waits. That does not give writing back for nothing - the month's 4 are a
 * ledger a deletion does not refund (lib/usage.ts) - it only means a customer
 * who does not want an article can make room for the next one.
 *
 * Free only. Paid plans and their free trial are never held, and the hold
 * ends the moment a website starts paying (isFreePlanWebsite).
 */
export const FREE_WAITING_LIMIT = 2;

/** Written, the customer's own (not a translation), and not live. */
const waiting = and(
  isNotNull(articles.bodyHtml),
  isNull(articles.translationOf),
  sql`not (${articles.status} = 'published' or (${articles.publishedUrl} is not null and ${articles.firstLiveAt} is not null))`,
);

export type FreePublishHold =
  | { held: false }
  | {
      held: true;
      /** Written articles not live yet (at least FREE_WAITING_LIMIT). */
      waiting: number;
      /** The newest of them: one hold, one email (a new hold needs a new article, so a publish in between). */
      newestArticleId: string;
    };

export async function freePublishHold(websiteId: string, executor: Pick<Executor, "select"> = db): Promise<FreePublishHold> {
  if (!(await isFreePlanWebsite(websiteId, executor))) return { held: false };
  const rows = await executor
    .select({ id: articles.id })
    .from(articles)
    .where(and(eq(articles.websiteId, websiteId), waiting))
    .orderBy(desc(articles.createdAt))
    .limit(50);
  if (rows.length < FREE_WAITING_LIMIT) return { held: false };
  return { held: true, waiting: rows.length, newestArticleId: rows[0].id };
}
