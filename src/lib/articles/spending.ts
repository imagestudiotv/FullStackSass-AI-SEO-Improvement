import { requireEntitledForSpend } from "@/lib/billing/entitled";
import {
  consumeHeldReservation,
  holdReservation,
  paidCall,
  QuotaExhaustedError,
  releaseUnspent,
  type Reservation,
} from "@/lib/billing/spend-quota";
import type { Executor } from "@/lib/db/types";
import { articleAllowanceKey } from "@/lib/usage";

/**
 * How one article run pays its providers and uses its customer's article
 * slot: the one place the generation job (inngest/functions/generate-article.ts)
 * spends money through.
 *
 * A run carries the reservations its admission took. Two kinds, kept apart:
 *
 *  - THE ARTICLE SLOT (`articles:<websiteId>`): one of the customer's monthly
 *    articles. Used up ONLY when the article is delivered - saved, complete,
 *    there for the customer to open (owner, 5 Dec 2026: research, an outline
 *    or a placeholder is not a delivered article). Until then it is held: it
 *    still counts against the allowance, so concurrent requests cannot go
 *    over it, and each paid call checks it is still held first. If the run
 *    fails for good before delivering, onFailure gives it back.
 *  - RepGet's COST LIMITS (the free articles started per day, the rewrites
 *    and automatic retries per website per day): not an article the customer
 *    is owed but a bound on what RepGet spends, so used up as before by the
 *    first paid call that is paid, or may have been (paidCall).
 *
 * Every paid call asks the same question first: is the website still entitled
 * to spend on its articles - at the moment of the call, so a retry after a
 * cancellation cannot replay an earlier step's cached "yes". A refusal is a
 * NonRetriableError.
 *
 * What a provider call cost is recorded by the call itself (the job's meter,
 * usage events); giving a slot back changes none of it.
 */
export function articleSpending(websiteId: string, reservations: Reservation[] | undefined) {
  const slots = (reservations ?? []).filter(isArticleSlot);
  const costLimits = (reservations ?? []).filter((r) => !isArticleSlot(r));

  const requireEntitled = () => requireEntitledForSpend(websiteId, { freeArticles: true });
  /** The slot is still held; one given back meanwhile is re-taken, or refused when the month has filled. */
  const holdSlots = async () => {
    for (const slot of slots) {
      if (!(await holdReservation(slot.id))) throw new QuotaExhaustedError();
    }
  };

  return {
    /** The entitlement check on its own, for a step that asks before it starts work leading to a paid call. */
    requireEntitled,
    /**
     * Pays for one provider call within the run's limits: entitled, the
     * article slot still held (never used up here), the cost limits used up
     * by the call as paidCall does.
     */
    withinLimits: <T>(call: () => Promise<T>): Promise<T> =>
      paidCall(costLimits, call, {
        beforeSpend: async () => {
          await requireEntitled();
          await holdSlots();
        },
      }),
    /**
     * Pays for one call outside every reservation: entitled, nothing held or
     * used up. Only the article format's search and classification pay this
     * way (see the "article-format" step), as before the owner's decision.
     */
    outsideLimits: <T>(call: () => Promise<T>): Promise<T> =>
      paidCall(undefined, call, { beforeSpend: requireEntitled }),
    /** Before the delivery's transaction: the slot is still held (re-taken or refused). */
    holdSlots,
    /**
     * The article is delivered: uses up its slot, inside the transaction that
     * saves it, so the two commit together. Once only: a repeated save finds it
     * used. A slot given back between holdSlots and here rolls the save back
     * (the step is retried, and holds again).
     */
    async deliver(tx: Executor): Promise<void> {
      for (const slot of slots) {
        const outcome = await consumeHeldReservation(slot.id, "delivered", tx);
        if (outcome === "released") throw new QuotaExhaustedError("The article's slot was given back before it was saved.");
      }
    },
  };
}

/**
 * onFailure: the run failed for good. An article slot not used up (the
 * article was never delivered) goes back to the customer, however much was
 * spent; a slot already used up stays used. The cost limits go back only if
 * nothing was spent on them (releaseUnspent). Safe to run again: each release
 * is a guarded update on one row.
 */
export async function returnUndelivered(reservations: Reservation[] | undefined): Promise<void> {
  const all = reservations ?? [];
  await releaseUnspent(all.filter(isArticleSlot), "article_not_delivered");
  await releaseUnspent(all.filter((r) => !isArticleSlot(r)), "job_failed_before_spend");
}

function isArticleSlot(reservation: Reservation): boolean {
  return reservation.key.startsWith(articleAllowanceKey(""));
}
