import { inngest } from "@/inngest/client";
import { proCandidates } from "@/lib/club/pro";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { grantProAllowances } from "@/lib/club/promo-credits";
import { applyPendingRewardGrants } from "@/lib/club/reward-grants";

/**
 * The Network's paid side, daily (docs/network.md, "Jobs"): Network Pro's
 * monthly promo credits for every Pro profile (once per UTC month each; the
 * credits page grants it too when a member opens it first). Promotions need
 * no job - every read only takes the ones running now - and the bought
 * dofollow's end is re-checked by club-daily's syncDofollow. Also applies
 * any engagement reward grant still unapplied (club_reward_grants,
 * lib/club/reward-grants.ts), e.g. one earned before the profile existed.
 *
 * Tolerates the tables not existing yet (migration 0110 not applied).
 */
export const clubPayDaily = inngest.createFunction(
  { id: "club-pay-daily", retries: 2, concurrency: { limit: 1 }, triggers: [{ cron: "40 8 * * *" }] },
  async ({ step, logger }) => {
    const granted = await step.run("pro-allowances", async () => {
      try {
        return await grantProAllowances(await proCandidates());
      } catch (error) {
        if (isMissingClubSchema(error)) {
          console.warn("[club-pay] the Network payment tables do not exist yet (migration 0110)");
          return 0;
        }
        throw error;
      }
    });
    logger.info({ granted }, "Network Pro allowances");
    const rewards = await step.run("pending-reward-grants", async () => {
      try {
        return await applyPendingRewardGrants();
      } catch (error) {
        if (isMissingClubSchema(error)) return 0;
        throw error;
      }
    });
    logger.info({ rewards }, "Network reward grants applied");
    return { granted, rewards };
  },
);
