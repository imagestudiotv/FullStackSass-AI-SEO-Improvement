import { inngest } from "@/inngest/client";
import { whyNone } from "@/lib/opportunities/eligibility";
import { emailsDue, sendNextEmail } from "@/lib/opportunities/series";
import { dueForRecheck, housekeeping, OPPORTUNITY_SCAN_EVENT, recheckOne, scanWebsite, selectToday, todaysScanEvent } from "@/lib/opportunities/run";

/**
 * Website improvement opportunities (12 Dec ticket; lib/opportunities).
 *
 * opportunities-daily (06:20 UTC): today's websites - eligible ones, up to
 * the administrators' daily number - each sent as its own event; then the
 * weekly emails about problems found earlier (lib/opportunities/series.ts),
 * one step per website; then the housekeeping (snoozes over, offers expired, half-made ones removed) and
 * the monthly re-check that marks fixed problems, one step per opportunity.
 * Nothing is picked and nothing is emailed while Admin -> Opportunities, or
 * its "Automatic scans for customers", is switched off; nothing is picked
 * while the screenshot / AI keys are missing. A day without a pick says why, in the
 * log and in the run's result (reason, why).
 *
 * opportunities-scan: one website, two at a time across the platform (each
 * run takes a few screenshots and one AI call). "opportunities/website.scan"
 * with { websiteId, trigger } - the daily job, or an administrator's
 * "regenerate", "look now" or "test only" (trigger "test": nobody is told).
 */

export const opportunitiesDaily = inngest.createFunction(
  { id: "opportunities-daily", retries: 1, concurrency: { limit: 1 }, triggers: [{ cron: "20 6 * * *" }] },
  async ({ step, logger }) => {
    // Today's websites first, so a slow re-check never delays them.
    const { websiteIds, ...selection } = await step.run("select-websites", () => selectToday());
    const picked = { queued: websiteIds.length, ...selection, why: whyNone(selection) };
    if (websiteIds.length > 0) {
      await step.sendEvent("queue-scans", websiteIds.map((websiteId) => todaysScanEvent(websiteId, "cron")));
      logger.info(picked, "Website opportunities: today's websites");
    } else if (selection.reason === "missing_keys") {
      logger.warn(picked, "Website opportunities: nobody picked today");
    } else {
      logger.info(picked, "Website opportunities: nobody picked today");
    }
    // Today's scans send their own first email: those websites are left to them.
    const due = (await step.run("emails-select", () => emailsDue())).filter((item) => !websiteIds.includes(item.websiteId));
    let emailed = 0;
    for (const { websiteId, opportunityId, fresh } of due) {
      const outcome = await step.run(`email-${opportunityId}`, async () => {
        // A week later the owner may have repaired it: looked at again first. A missing
        // button at the top was the AI's finding: the rules cannot look for it ("undecidable").
        const check = fresh ? "still" : await recheckOne(opportunityId).catch(() => "unreadable" as const);
        if (check !== "still" && check !== "undecidable") return check;
        return sendNextEmail(websiteId, [opportunityId]);
      });
      if (outcome === "sent") emailed += 1;
    }
    const kept = await step.run("housekeeping", () => housekeeping());
    logger.info(kept, "Website opportunities housekeeping");
    // The monthly re-check: one step per opportunity (each reads a website).
    const unseen = await step.run("recheck-select", () => dueForRecheck());
    let fixed = 0;
    for (const id of unseen) {
      const result = await step.run(`recheck-${id}`, () => recheckOne(id).catch(() => "unknown" as const));
      if (result === "fixed") fixed += 1;
    }
    return { ...picked, ...kept, emailsDue: due.length, emailed, rechecked: unseen.length, fixed };
  },
);

export const opportunitiesScan = inngest.createFunction(
  { id: "opportunities-scan", retries: 1, concurrency: { limit: 2 }, triggers: [{ event: OPPORTUNITY_SCAN_EVENT }] },
  async ({ event, step, logger }) => {
    const data = (event?.data ?? {}) as { websiteId?: unknown; trigger?: unknown };
    if (typeof data.websiteId !== "string") return { outcome: "invalid" };
    const websiteId = data.websiteId;
    const trigger = data.trigger === "admin" || data.trigger === "cron" || data.trigger === "test" ? data.trigger : "event";
    const result = await step.run("scan", () => scanWebsite(websiteId, { trigger }));
    logger.info({ websiteId, ...result }, "Website opportunities scan");
    return result;
  },
);
