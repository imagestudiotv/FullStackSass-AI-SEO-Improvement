import { inngest } from "@/inngest/client";
import { outdatedTranslations, replaceOutdatedTranslation, translateLiveArticle, translationsDue } from "@/lib/articles/translations";
import { nudgePluginIfDue } from "@/lib/plugin/sync";

/**
 * Live articles in their website's other languages (lib/articles/
 * translations.ts; client, 2026-10-20). Every 20 minutes: the originals
 * still missing a chosen language, one translation per step - so a retry
 * never pays for one twice - then each website's plugin is asked to check
 * at once rather than at its next hourly check.
 */
export const translateLiveArticles = inngest.createFunction(
  {
    id: "translate-live-articles",
    retries: 1,
    concurrency: { limit: 1 },
    triggers: [{ cron: "*/20 * * * *" }],
  },
  async ({ step, logger }) => {
    const due = await step.run("select-translations", () => translationsDue());
    // Never sent, and their original was edited since: a new translation takes their place, or the team decides.
    const outdated = await step.run("select-outdated-translations", () => outdatedTranslations());
    const items = [
      ...due.map((item) => ({ ...item, id: `translate-${item.articleId}-${item.language}`, run: () => translateLiveArticle(item) })),
      ...outdated.map((item) => ({ ...item, id: `replace-${item.translationId}`, run: () => replaceOutdatedTranslation(item) })),
    ];
    const websites = new Set<string>();
    let made = 0;
    let held = 0;
    let failed = 0;
    for (const item of items) {
      // One that cannot run (the database away) leaves the others, and the websites to nudge, as they are.
      const outcome = await step
        .run(item.id, item.run)
        .catch((error: unknown) => ({ status: "failed" as const, error: error instanceof Error ? error.message : "The step failed.", costUsd: 0 }));
      logger.info({ step: "translate", articleId: item.articleId, websiteId: item.websiteId, language: item.language, ...outcome }, "Article translation");
      if (outcome.status === "made") {
        made += 1;
        websites.add(item.websiteId);
      } else if (outcome.status === "held") held += 1;
      else if (outcome.status === "failed") failed += 1;
    }
    for (const websiteId of websites) {
      await step.run(`nudge-${websiteId}`, () => nudgePluginIfDue(websiteId).catch(() => "unreachable" as const));
    }
    return { due: due.length, outdated: outdated.length, made, held, failed };
  },
);
