import { inngest } from "@/inngest/client";
import { alertTeamFirstPlanGaveUp } from "@/lib/keywords/first-plan-alert";
import { firstPlanCandidates, planFirstIfDue, type FirstPlanOutcome } from "@/lib/keywords/first-plan";
import { startFreeAutomatically } from "@/lib/plans/auto-free";

/**
 * Builds the first content plan of every new website that has a plan and was
 * never planned (lib/keywords/first-plan.ts): the safety net behind the
 * starts at the end of the analysis and at Free, and the start for a new
 * paid subscription, whose webhook arrives on its own time.
 *
 * A website with no plan at all starts Free here too (lib/plans/auto-free.ts,
 * setting auto_free): one analysed while that was off, or whose start at the
 * end of the analysis failed. And one whose research gave up is reported to
 * the team once (first-plan-alert.ts), instead of waiting to be noticed.
 *
 * Every 10 minutes: a customer who has just paid should not wait an hour for
 * their first article. Most runs find nothing - the candidates are only
 * websites added in the last two weeks with no keywords - and each check is a
 * few reads; a site is researched once, ever.
 */
const CHUNK = 25;

export const firstContentPlan = inngest.createFunction(
  { id: "first-content-plan", retries: 1, concurrency: { limit: 1 }, triggers: [{ cron: "*/10 * * * *" }] },
  async ({ step, logger }) => {
    const candidates = await step.run("select-websites", () => firstPlanCandidates());

    const counts: Partial<Record<FirstPlanOutcome | "free_started" | "team_alerted", number>> = {};
    for (let start = 0; start < candidates.length; start += CHUNK) {
      const chunk = candidates.slice(start, start + CHUNK);
      const outcomes = await step.run(`plan-${start / CHUNK}`, async () => {
        const result: { websiteId: string; outcome: FirstPlanOutcome; freeStarted?: boolean; alerted?: boolean }[] = [];
        for (const websiteId of chunk) {
          let outcome = await planFirstIfDue(websiteId);
          let freeStarted = false;
          if (outcome === "not_entitled") {
            // Never fails the sweep: the next one tries again.
            freeStarted = (await startFreeAutomatically(websiteId).catch(() => "failed")) === "started";
            if (freeStarted) outcome = await planFirstIfDue(websiteId);
          }
          const alerted = outcome === "gave_up" ? await alertTeamFirstPlanGaveUp(websiteId).catch(() => false) : false;
          result.push({ websiteId, outcome, freeStarted, alerted });
        }
        return result;
      });
      for (const { websiteId, outcome, freeStarted, alerted } of outcomes) {
        counts[outcome] = (counts[outcome] ?? 0) + 1;
        if (freeStarted) counts.free_started = (counts.free_started ?? 0) + 1;
        if (alerted) counts.team_alerted = (counts.team_alerted ?? 0) + 1;
        if (outcome === "queued" || outcome === "limited" || freeStarted || alerted) {
          logger.info({ step: "plan", websiteId, outcome, freeStarted, alerted }, "First content plan");
        }
      }
    }

    logger.info({ step: "done", candidates: candidates.length, ...counts }, "First content plan check complete");
    return { candidates: candidates.length, ...counts };
  },
);
