import { inngest } from "@/inngest/client";
import { housekeeping, scanWebsite, websitesToScan } from "@/lib/opportunities/run";

/**
 * Website improvement opportunities (12 Dec ticket; lib/opportunities).
 *
 * opportunities-daily (06:20 UTC): the housekeeping (snoozes over, offers
 * expired, the monthly re-check that marks fixed problems) and today's
 * websites - eligible ones, up to the administrators' daily number - each
 * sent as its own event. Nothing is picked while Admin -> Opportunities is
 * switched off or the screenshot / AI keys are missing.
 *
 * opportunities-scan: one website, two at a time across the platform (each
 * run takes a few screenshots and one AI call). "opportunities/website.scan"
 * with { websiteId, trigger } - the daily job, or an administrator's
 * "regenerate".
 */

export const OPPORTUNITY_SCAN_EVENT = "opportunities/website.scan";

export const opportunitiesDaily = inngest.createFunction(
  { id: "opportunities-daily", retries: 1, concurrency: { limit: 1 }, triggers: [{ cron: "20 6 * * *" }] },
  async ({ step, logger }) => {
    const kept = await step.run("housekeeping", () => housekeeping());
    logger.info(kept, "Website opportunities housekeeping");
    const websites = await step.run("select-websites", () => websitesToScan());
    if (websites.length > 0) {
      const day = new Date().toISOString().slice(0, 10);
      await step.sendEvent(
        "queue-scans",
        websites.map((websiteId) => ({ id: `opportunity-scan:${websiteId}:${day}`, name: OPPORTUNITY_SCAN_EVENT, data: { websiteId, trigger: "cron" } })),
      );
    }
    return { ...kept, queued: websites.length };
  },
);

export const opportunitiesScan = inngest.createFunction(
  { id: "opportunities-scan", retries: 1, concurrency: { limit: 2 }, triggers: [{ event: OPPORTUNITY_SCAN_EVENT }] },
  async ({ event, step, logger }) => {
    const data = (event?.data ?? {}) as { websiteId?: unknown; trigger?: unknown };
    if (typeof data.websiteId !== "string") return { outcome: "invalid" };
    const websiteId = data.websiteId;
    const trigger = data.trigger === "admin" ? "admin" : data.trigger === "cron" ? "cron" : "event";
    const result = await step.run("scan", () => scanWebsite(websiteId, { trigger }));
    logger.info({ websiteId, ...result }, "Website opportunities scan");
    return result;
  },
);
