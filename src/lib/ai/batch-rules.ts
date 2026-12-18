/**
 * "Half-price daily articles" (lib/articles/batch-articles.ts): the expensive
 * Claude calls of an article RepGet starts by itself are sent through Claude's
 * Message Batches API, which bills every token of them (input, output and
 * cache) at half price and answers within hours instead of a minute. Every
 * number of that is here, so the job (lib/ai/batch.ts), the estimate
 * (lib/articles/article-budget.ts) and Admin > Spending say the same.
 *
 * Pure: no server code, so the Admin page's client part can show them.
 */

/** What a batched call costs, as a share of the same call made normally. */
export const BATCH_PRICE_FACTOR = 0.5;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/** A call whose batch has not finished by then is cancelled and made normally, at full price. */
export const BATCH_CALL_MAX_WAIT_MS = 2 * HOUR_MS;
/** From the article's first batch: after this every remaining call is made normally. */
export const BATCH_RUN_MAX_WAIT_MS = 8 * HOUR_MS;
/** The first check after a batch is sent, and the longest pause between two checks. */
export const BATCH_FIRST_CHECK_MS = 2 * MINUTE_MS;
export const BATCH_LONGEST_CHECK_MS = 15 * MINUTE_MS;
/**
 * A safety net under the two waits above, for one step of the job: past this
 * many checks its calls are made normally. Never reached while the clock is
 * right (the waits end first).
 */
export const BATCH_MAX_CHECKS_PER_STEP = 100;

/**
 * Reckoned, not recorded yet: the share of batched calls that end up made
 * normally (a batch that expired, failed or waited too long). A batch that
 * gives no answer is not billed, so such a call costs its full price once.
 */
export const BATCH_FALLBACK_SHARE = 0.1;

/**
 * The pause before the next check of a call that has waited `waitedMs`: half
 * of that wait, between BATCH_FIRST_CHECK_MS and BATCH_LONGEST_CHECK_MS. So
 * 2, 2, 2, 3, 4.5, 6.75, 10, 15, 15... minutes. Shorter than the 30 minutes
 * after which a silent article may be taken over (generate-article.ts).
 */
export function batchCheckDelayMs(waitedMs: number): number {
  return Math.min(BATCH_LONGEST_CHECK_MS, Math.max(BATCH_FIRST_CHECK_MS, Math.round(Math.max(0, waitedMs) / 2)));
}

/** A batched call's expected cost as a share of its full price, fall-backs included. */
export const BATCH_EXPECTED_FACTOR = BATCH_PRICE_FACTOR * (1 - BATCH_FALLBACK_SHARE) + BATCH_FALLBACK_SHARE;
