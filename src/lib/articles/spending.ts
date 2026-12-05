import { requireEntitledForSpend } from "@/lib/billing/entitled";
import { paidCall, type Reservation } from "@/lib/billing/spend-quota";

/**
 * How one article run pays its providers: the one place the generation job
 * (inngest/functions/generate-article.ts) spends money through.
 *
 * Built once per run, from the allowance the run was admitted under (the
 * reservations queueArticleForCalendarItem or requeueArticle took) and its
 * website. Every paid call goes through paidCall (lib/billing/spend-quota.ts)
 * with the same check first: the website must still be entitled to spend on
 * its articles, asked at the moment of each call, so a retry after a
 * cancellation cannot replay an earlier step's cached "yes". A refusal is a
 * NonRetriableError.
 *
 * Two ways to pay:
 *
 *  - fromAllowance: the run's reservations are held for the call, and the
 *    first call that is paid - or may have been - uses up every one of them
 *    (consumed is final). With research on that is the research, otherwise
 *    the outline. A provider's provable refusal uses up nothing. This is how
 *    the job behaved when the paying was gathered here (5 Dec 2026), kept as
 *    it was, not a decision: whether a failed article whose research was
 *    paid for keeps its slot used is an open question for the owner
 *    (docs/specs/article-allowance/issues/01-article-spending-in-one-place.md).
 *  - withoutAllowance: checked and paid the same way, but the run's
 *    reservations are left as they are. Only the article format's search and
 *    classification pay this way (see the "article-format" step); a new use
 *    changes what a failed article costs the customer.
 *
 * requireEntitled is the same check on its own, for a step that asks before
 * it starts work leading to a paid call.
 */
export function articleSpending(websiteId: string, reservations: Reservation[] | undefined) {
  const requireEntitled = () => requireEntitledForSpend(websiteId, { freeArticles: true });
  return {
    requireEntitled,
    fromAllowance: <T>(call: () => Promise<T>): Promise<T> =>
      paidCall(reservations, call, { beforeSpend: requireEntitled }),
    withoutAllowance: <T>(call: () => Promise<T>): Promise<T> =>
      paidCall(undefined, call, { beforeSpend: requireEntitled }),
  };
}
