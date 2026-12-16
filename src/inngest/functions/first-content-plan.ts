import { inngest } from "@/inngest/client";
import { reportWebsitesWithoutArticle } from "@/lib/keywords/first-plan-alert";
import { firstPlanCandidates, planFirstIfDue, type FirstPlanOutcome } from "@/lib/keywords/first-plan";
import { recordPipelineEvent } from "@/lib/pipeline-events";
import { alertRepeatedFailures } from "@/lib/pipeline-watch";
import { startFreeAutomatically } from "@/lib/plans/auto-free";

/**
 * Builds the first content plan of every new website that has a plan and was
 * never planned (lib/keywords/first-plan.ts): the safety net behind the
 * starts at the end of the analysis and at Free, and the start for a new
 * paid subscription, whose webhook arrives on its own time.
 *
 * A website with no plan at all starts Free here too (lib/plans/auto-free.ts,
 * setting auto_free): one analysed while that was off, or whose start at the
 * end of the analysis failed. And one RepGet will do nothing more for by itself
 * - its research gave up, or it grew too old for this sweep - is reported to
 * the team once (first-plan-alert.ts), in a step of its own, so a website
 * this sweep does not look at any more is reported too.
 *
 * One website's trouble never stops the others: it is recorded and looked at
 * again by the next sweep.
 *
 * Every 10 minutes: a customer who has just paid should not wait an hour for
 * their first article. Most runs find nothing - the candidates are only
 * websites added or subscribed in the last two weeks with no plan - and each
 * check is a few reads.
 */
const CHUNK = 25;

export const firstContentPlan = inngest.createFunction(
  { id: "first-content-plan", retries: 1, concurrency: { limit: 1 }, triggers: [{ cron: "*/10 * * * *" }] },
  async ({ step, logger }) => {
    const candidates = await step.run("select-websites", () => firstPlanCandidates());

    const counts: Partial<Record<FirstPlanOutcome | "failed" | "free_started" | "team_alerted", number>> = {};
    for (let start = 0; start < candidates.length; start += CHUNK) {
      const chunk = candidates.slice(start, start + CHUNK);
      const outcomes = await step.run(`plan-${start / CHUNK}`, async () => {
        const result: { websiteId: string; outcome: FirstPlanOutcome | "failed"; freeStarted: boolean }[] = [];
        for (const websiteId of chunk) {
          let freeStarted = false;
          try {
            let outcome = await planFirstIfDue(websiteId);
            if (outcome === "not_entitled") {
              // Never fails the sweep: the next one tries again.
              freeStarted = (await startFreeAutomatically(websiteId).catch(() => "failed")) === "started";
              if (freeStarted) outcome = await planFirstIfDue(websiteId);
            }
            result.push({ websiteId, outcome, freeStarted });
          } catch (error) {
            logger.error({ step: "plan", websiteId, error: String(error) }, "First content plan check failed for one website - the next sweep tries again");
            await recordPipelineEvent({
              stage: "planning", code: "first_plan_check_failed", level: "error", websiteId,
              dedupeKey: `${websiteId}:${new Date().toISOString().slice(0, 10)}:planning:first_plan_check_failed`,
            });
            result.push({ websiteId, outcome: "failed", freeStarted });
          }
        }
        return result;
      });
      for (const { websiteId, outcome, freeStarted } of outcomes) {
        counts[outcome] = (counts[outcome] ?? 0) + 1;
        if (freeStarted) counts.free_started = (counts.free_started ?? 0) + 1;
        if (outcome === "queued" || outcome === "limited" || freeStarted) {
          logger.info({ step: "plan", websiteId, outcome, freeStarted }, "First content plan");
        }
      }
    }

    const told = await step.run("report-stuck", () => reportWebsitesWithoutArticle());
    if (told.length > 0) {
      counts.team_alerted = told.length;
      logger.info({ step: "report-stuck", websites: told }, "Team told about websites without an article");
    }
    // The same step failing again and again, for all websites together: one email a day for each (lib/pipeline-watch.ts).
    await step.run("repeated-failures", () => alertRepeatedFailures());

    logger.info({ step: "done", candidates: candidates.length, ...counts }, "First content plan check complete");
    return { candidates: candidates.length, ...counts };
  },
);
