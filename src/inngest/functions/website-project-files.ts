import { inngest } from "@/inngest/client";
import { deleteExpiredProjectFiles } from "@/lib/website-projects/service";

/**
 * Website project files are deleted six months after the project ends
 * (client, 2026-12-08; lib/website-projects/service.ts deleteExpiredProjectFiles),
 * and uploads that never finished after a day. Daily, at a quiet hour.
 */
export const websiteProjectFilesCleanup = inngest.createFunction(
  { id: "website-project-files-cleanup", retries: 1, concurrency: { limit: 1 }, triggers: [{ cron: "50 3 * * *" }] },
  async ({ step, logger }) => {
    const result = await step.run("delete-expired-files", () => deleteExpiredProjectFiles());
    logger.info(result, "Expired website project files deleted");
    return result;
  },
);
