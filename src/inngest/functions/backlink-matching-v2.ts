import { inngest } from "@/inngest/client";
import { PROFILES_EVENT, RECHECK_EVENT } from "@/lib/backlinks/v2/events";
import { networkWebsiteIds, refreshProfile } from "@/lib/backlinks/v2/profiles";
import { placementsForRecheck, recordRecheck, type RecheckOutcome, type RecheckPlacement } from "@/lib/backlinks/v2/recheck";
import { matchingV2Enabled } from "@/lib/backlinks/v2/settings";
import { checkLinks } from "@/lib/backlinks/verify";

/**
 * Backlink matching v2's background jobs (Dec 12 ticket). Both do nothing on
 * their schedule while the "Backlink matching v2" switch is off.
 *
 *  - Profiles, weekly (Monday 03:00 UTC): every Partner Network website's
 *    topics, quality and eligibility (lib/backlinks/v2/profiles.ts). An
 *    administrator's "Recompute profiles" runs it at once, switch on or off,
 *    so profiles can be looked at before the switch is turned on.
 *  - Re-check, monthly (the 1st, 04:00 UTC): every verified partner link,
 *    its host page fetched once per page, PAGES_PER_STEP pages per step (a
 *    run stays far under Inngest's step limit); a link gone on checks at
 *    least a week apart is marked removed and a replacement queued
 *    (lib/backlinks/v2/recheck.ts - which is also why a step retried after a
 *    partial failure cannot mark anything removed).
 */

/** Websites per step: each is a handful of reads. */
const PROFILE_BATCH = 25;
/** Links re-checked per run - all of them for a network of this size; the rest wait for the next run. */
const RECHECK_LIMIT = 2000;
/** Host pages fetched per step: 2000 links on 2000 pages is 134 steps (Inngest allows 1000 per run); at the 20 s fetch timeout a step stays near 5 minutes, under /api/inngest maxDuration 800. */
const PAGES_PER_STEP = 15;

export const backlinkProfilesWeekly = inngest.createFunction(
  {
    id: "backlink-v2-profiles",
    retries: 1,
    concurrency: { limit: 1 },
    triggers: [{ event: PROFILES_EVENT }, { cron: "0 3 * * 1" }],
  },
  async ({ event, step, logger }) => {
    const scheduled = !event || event.name !== PROFILES_EVENT;
    if (scheduled && !(await step.run("switch", () => matchingV2Enabled()))) {
      logger.info({ step: "switch" }, "Backlink matching v2 is off - profiles not recomputed");
      return { computed: 0, skipped: true };
    }
    const ids = await step.run("websites", () => networkWebsiteIds());
    let computed = 0;
    let eligible = 0;
    for (let start = 0; start < ids.length; start += PROFILE_BATCH) {
      const batch = ids.slice(start, start + PROFILE_BATCH);
      const done = await step.run(`profiles-${start}`, async () => {
        let ok = 0;
        let yes = 0;
        for (const id of batch) {
          try {
            const profile = await refreshProfile(id);
            if (profile) {
              ok += 1;
              if (profile.eligible) yes += 1;
            }
          } catch (error) {
            // One website's bad data must not stop the others.
            logger.error({ step: "profile", websiteId: id, error: error instanceof Error ? error.message : String(error) }, "Profile not computed");
          }
        }
        return { ok, yes };
      });
      computed += done.ok;
      eligible += done.yes;
    }
    logger.info({ step: "done", computed, eligible }, "Backlink site profiles recomputed");
    return { computed, eligible };
  },
);

export const backlinkRecheckMonthly = inngest.createFunction(
  {
    id: "backlink-v2-recheck",
    retries: 1,
    concurrency: { limit: 1 },
    triggers: [{ event: RECHECK_EVENT }, { cron: "0 4 1 * *" }],
  },
  async ({ step, logger }) => {
    if (!(await step.run("switch", () => matchingV2Enabled()))) {
      logger.info({ step: "switch" }, "Backlink matching v2 is off - no re-check");
      return { checked: 0, skipped: true };
    }
    const due = await step.run("select", () => placementsForRecheck(RECHECK_LIMIT));
    const byPage = new Map<string, RecheckPlacement[]>();
    for (const placement of due) {
      const row = { ...placement, removedDetectedAt: placement.removedDetectedAt ? new Date(placement.removedDetectedAt) : null };
      byPage.set(row.liveUrl, [...(byPage.get(row.liveUrl) ?? []), row]);
    }
    const groups = [...byPage.values()];
    const outcomes: RecheckOutcome[] = [];
    for (let start = 0; start < groups.length; start += PAGES_PER_STEP) {
      const batch = groups.slice(start, start + PAGES_PER_STEP);
      const done = await step.run(`pages-${start}`, async () => {
        const out: RecheckOutcome[] = [];
        for (const group of batch) {
          const results = await checkLinks(group[0].liveUrl, group.map((placement) => placement.targetUrl));
          for (const [index, placement] of group.entries()) out.push(await recordRecheck(placement, results[index]));
          // Spaced out: these are requests to customers' servers.
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
        return out;
      });
      outcomes.push(...done);
    }
    const count = (outcome: RecheckOutcome) => outcomes.filter((o) => o === outcome).length;
    const summary = {
      checked: outcomes.length,
      kept: count("kept"),
      nofollow: count("nofollow"),
      markedRemoved: count("marked_removed"),
      missingOnce: count("missing_once"),
      cameBack: count("came_back"),
      unreachable: count("unreachable"),
    };
    logger.info({ step: "done", ...summary }, "Monthly partner link re-check complete");
    return summary;
  },
);
