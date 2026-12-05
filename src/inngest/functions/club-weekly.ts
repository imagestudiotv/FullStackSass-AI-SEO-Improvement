import { inngest } from "@/inngest/client";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { sendWeeklyReports } from "@/lib/club/weekly-report";

/**
 * The Network's weekly visibility report (design notification "Your weekly
 * visibility report"), Mondays 08:50 UTC: a notification to every visible
 * profile with views or website clicks in the last 7 days
 * (lib/club/weekly-report.ts; once per profile per week).
 *
 * Tolerates the tables not existing yet (migration 0110 not applied).
 */
export const clubWeeklyReport = inngest.createFunction(
  { id: "club-weekly-report", retries: 2, concurrency: { limit: 1 }, triggers: [{ cron: "50 8 * * 1" }] },
  async ({ step, logger }) => {
    const sent = await step.run("weekly-visibility-reports", async () => {
      try {
        return await sendWeeklyReports();
      } catch (error) {
        if (isMissingClubSchema(error)) return 0;
        throw error;
      }
    });
    logger.info({ sent }, "Network weekly visibility reports");
    return { sent };
  },
);
