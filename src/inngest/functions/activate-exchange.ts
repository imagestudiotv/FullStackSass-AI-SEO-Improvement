import { inngest } from "@/inngest/client";
import { enrolDueWebsites } from "@/lib/backlinks/enrol";
import { matchWaitingRequests, releaseStalledRequests, returnLinksFromHostsSwitchedOff } from "@/lib/backlinks/stalled";

/**
 * The daily Backlink Exchange run.
 *
 * First it enrols websites in the Partner Network on their third day - paying
 * ones three days after they subscribed, Free plan ones three days after they
 * started Free (lib/backlinks/enrol.ts, which says why there is a delay and
 * why it never overrides a choice).
 *
 * Then it looks after the automatic links (lib/backlinks/stalled.ts).
 */
export const activateExchange = inngest.createFunction(
  {
    id: "activate-exchange",
    /*
      Daily, an hour after the article scheduler. Nothing here is urgent to
      the minute — "the third day" is a business rule, not a deadline — and
      running after articles means a site that published overnight is already
      worth linking to when it joins.
    */
    triggers: [{ cron: "0 7 * * *" }],
  },
  async ({ step, logger }) => {
    const activated = await step.run("activate-due-websites", async () => {
      const enrolled = await enrolDueWebsites();
      if (enrolled.length === 0) {
        logger.info({ step: "activate-due-websites", activated: 0 }, "Nothing due");
        return 0;
      }
      logger.info(
        { step: "activate-due-websites", activated: enrolled.length, websiteIds: enrolled.slice(0, 8) },
        "Backlink exchange activated on day three",
      );
      return enrolled.length;
    });

    /*
      The Backlink Exchange is ON unless a host switched it off
      (lib/backlinks/exchange-switch.ts): nothing may stall with its credits
      held for good (lib/backlinks/stalled.ts). The RepGet team's own
      placements are not touched. Each its own step, so a retry repeats none
      of the others; each is safe to repeat anyway.
    */
    const returned = await step.run("return-links-from-hosts-switched-off", () => returnLinksFromHostsSwitchedOff());
    const matched = await step.run("match-waiting-requests", () => matchWaitingRequests());
    const released = await step.run("release-stalled-requests", () => releaseStalledRequests());
    logger.info({ step: "stalled-requests", returned, matched, released }, "Waiting backlink requests looked after");

    return { activated, returned, matched, released };
  },
);
