import { inngest } from "@/inngest/client";
import { checkSites, pendingLiveChecks } from "@/lib/indexing/live-check";

/** Websites checked side by side in one step: different hosts, so each site still sees one request at a time. */
export const SITES_PER_STEP = 5;

/**
 * Once a day: finds the delivered articles that went live without RepGet
 * being told - a WordPress draft the owner published by hand, an article a
 * Free user copied onto a site that is not connected - and records them as
 * live (lib/indexing/live-check.ts), so the index-articles job sends them to
 * Google and the customer hears "Google indexed ..." like any other.
 *
 * Runs whether or not SpeedyIndex is configured: knowing an article is live
 * is worth having on its own (the article page and the dashboard say so).
 * Each batch of websites is its own step, so a slow site never repeats the
 * others, and a step stays well within the platform's time limit (each
 * request is capped at 8 s, each website at about forty requests and two
 * minutes: LIVE_CHECK_LIMITS, LIVE_DISCOVERY_DAILY).
 */
export const findLiveArticles = inngest.createFunction(
  {
    id: "find-live-articles",
    retries: 1,
    concurrency: { limit: 1 },
    triggers: [{ cron: "40 4 * * *" }],
  },
  async ({ step, logger }) => {
    const sites = await step.run("list-websites", () => pendingLiveChecks());
    let found = 0;
    let requests = 0;
    for (let i = 0; i < sites.length; i += SITES_PER_STEP) {
      const batch = sites.slice(i, i + SITES_PER_STEP);
      const result = await step.run(`check-${i / SITES_PER_STEP}`, () => checkSites(batch));
      found += result.found;
      requests += result.requests;
    }
    logger.info({ step: "done", sites: sites.length, found, requests }, "Live article check finished");
    return { sites: sites.length, found, requests };
  },
);
