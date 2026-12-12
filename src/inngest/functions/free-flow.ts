import { inngest } from "@/inngest/client";
import { freeFlowEnabled } from "@/lib/plans/free-flow-server";
import { freeFlowSites, runFreeFlowSite } from "@/lib/plans/free-flow-run";

/** Websites handled side by side in one step: different hosts, so each still sees one request at a time. */
export const FREE_FLOW_SITES_PER_STEP = 5;

/**
 * The Free 3-article flow, every three hours (lib/plans/free-flow-run.ts):
 * looks for Free articles that went live without RepGet being told, then
 * sends the flow's reminders - "ready to publish" while an article waits, and
 * "tomorrow's article, unlock to publish" once the free ones are written.
 *
 * Does nothing while the Admin switch "Free 3-article flow" is off. Each
 * batch of websites is its own step, so one slow website never repeats the
 * others, and every email and bell is deduplicated, so a retried step sends
 * nothing twice.
 */
export const freeFlow = inngest.createFunction(
  {
    id: "free-flow",
    retries: 1,
    concurrency: { limit: 1 },
    triggers: [{ cron: "15 */3 * * *" }],
  },
  async ({ step, logger }) => {
    const enabled = await step.run("switch", () => freeFlowEnabled());
    if (!enabled) {
      logger.info({ step: "switch" }, "Free 3-article flow is off - nothing to do");
      return { enabled: false };
    }
    const sites = await step.run("list-websites", () => freeFlowSites());
    const totals = { sites: sites.length, checked: 0, found: 0, requests: 0, emails: 0, bells: 0, planned: 0 };
    for (let i = 0; i < sites.length; i += FREE_FLOW_SITES_PER_STEP) {
      const batch = sites.slice(i, i + FREE_FLOW_SITES_PER_STEP);
      const results = await step.run(`sites-${i / FREE_FLOW_SITES_PER_STEP}`, () => Promise.all(batch.map((site) => runFreeFlowSite(site))));
      for (const result of results) {
        totals.checked += result.checked;
        totals.found += result.found;
        totals.requests += result.requests;
        totals.emails += result.emails;
        totals.bells += result.bells;
        totals.planned += result.planned;
      }
    }
    logger.info({ step: "done", ...totals }, "Free 3-article flow run finished");
    return { enabled: true, ...totals };
  },
);
