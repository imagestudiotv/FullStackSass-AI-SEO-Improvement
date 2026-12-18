/**
 * "Half-price daily articles" (client, 18 Dec 2026): which articles are
 * written through Claude's Message Batches API (lib/ai/batch.ts), at half
 * price and in hours instead of minutes. Pure, so the job, its tests and the
 * article page read the same rules.
 *
 * ONLY an article RepGet writes by itself on its daily schedule, and never a
 * website's first: nobody is waiting for it. Anything a person starts ("Write
 * now", "Write anyway", "Try again", a rewrite or refresh, an administrator's
 * action) stays fast, at the normal price. Same models, prompts and checks:
 * only the way the calls are sent changes.
 */

/** Shown while the article waits for its batch (articles.generation_step). */
export const BATCH_WAITING_STEP = "batch_waiting";

/**
 * Who started the run, from its event (generate-article.ts generationJob):
 * `automatic: true` only from the scheduler, and its own retry of a failed
 * article (retryFailedArticle). An event from before the switch has no field:
 * a person.
 */
export function startedBy(data: { automatic?: unknown }): "scheduler" | "person" {
  return data.automatic === true ? "scheduler" : "person";
}

export type BatchQuestion = {
  startedBy: "scheduler" | "person";
  /** The switch on Admin > Spending covers the website. */
  switchCovers: boolean;
  /** The website's first article (lib/articles/batch-articles.ts firstArticleForBatch). */
  firstArticle: boolean;
};

/** Decided once, at the start of the run, and kept for it. */
export function batchedRun({ startedBy: who, switchCovers, firstArticle }: BatchQuestion): boolean {
  return who === "scheduler" && switchCovers && !firstArticle;
}
