import { eq } from "drizzle-orm";

import { inngest } from "@/inngest/client";
import { SpentError } from "@/lib/blog/autopilot/model";
import { noteCost } from "@/lib/blog/autopilot/run";
import { loadWriterContext, type WriterContext } from "@/lib/blog/autopilot/write";
import { blogLocale, blogPath } from "@/lib/blog/locale";
import { BlogPostError } from "@/lib/blog/post-fields";
import { REWRITE_ESTIMATE_USD } from "@/lib/blog/rewrite/fields";
import { endBatch, loadBatch, markBatchItem, REWRITE_EVENT, rewriteSource, saveRewrite, type RewriteSource } from "@/lib/blog/rewrite/store";
import { blogLinkTargets } from "@/lib/blog/translation-links";
import { splitBlocks } from "@/lib/blog/writer-v2/blocks";
import { finishDraftV2, fixDraftV2, planArticleV2, qualityWarnings, withFirstPass, writeBodyV2, type ArticlePlanV2, type RewriteOf, type WriterV2Options } from "@/lib/blog/writer-v2/write";
import { db } from "@/lib/db";
import { blogAutopilotRuns } from "@/lib/db/schema";

/**
 * Rewrites a batch of RepGet's own blog posts with the new blog writer
 * (Admin -> Blog -> Rewrite posts; Daniel, 2026-12-12). Started only by an
 * administrator (lib/blog/rewrite/store.ts startRewriteBatch): nothing here
 * runs by itself.
 *
 * One post after another, one batch at a time (concurrency 1). For each:
 *
 *   gate  -> stopped? over the cost cap? (then the rest are skipped)
 *   read  -> the post as it stands
 *   plan  -> body -> check -> (one targeted rewrite when the check failed)
 *   save  -> kept as a rewrite WAITING for the administrator, the live post
 *            unchanged; put on the post at once only when the batch said
 *            "publish when the check passes", the check passed and the post is
 *            in English (a rewrite in another language waits for a person:
 *            the blog's translations need a native speaker's read)
 *
 * Every model call is its own step, kept once it succeeds; a post that still
 * fails on its last try is marked failed with the reason and the batch goes
 * on with the next one. What each step cost is noted on the batch (its
 * spend is shown on the page, and checked against the cap before each post).
 */
export const blogRewriteBatch = inngest.createFunction(
  {
    id: "blog-rewrite-batch",
    retries: 2,
    concurrency: { limit: 1 },
    triggers: [{ event: REWRITE_EVENT }],
    onFailure: async ({ event, error, logger }) => {
      const batchId = event.data.event.data.batchId as string;
      logger.error({ step: "on-failure", batchId, reason: error.message }, "Blog rewrite batch failed after all retries - batch ended");
      await endBatch(batchId, { status: "failed", error: error.message, skipReason: "The batch stopped before this post" });
    },
  },
  async ({ event, step, logger, attempt, maxAttempts }) => {
    const batchId = String(event.data.batchId ?? "");
    const lastTry = attempt + 1 >= (maxAttempts ?? 3);

    const batch = await step.run("load-batch", async () => {
      const found = await loadBatch(batchId);
      return found && found.status === "running" ? { startedAt: found.startedAt.toISOString(), detail: found.detail } : null;
    });
    if (!batch) {
      logger.info({ step: "load-batch", batchId }, "Blog rewrite batch is not running; nothing to do");
      return { rewritten: 0 };
    }
    const asOf = new Date(batch.startedAt);
    const { publishWhenPasses, costCapUsd, requestedBy } = batch.detail;
    let rewritten = 0;

    for (const [index, item] of batch.detail.items.entries()) {
      const n = index + 1;
      if (item.status !== "queued" && item.status !== "writing") continue;

      // Stopped, or no room left under the cap for one more post: the rest are skipped.
      const gate = await step.run(`gate-${n}`, async () => {
        const state = await loadBatch(batchId);
        if (!state || state.status !== "running") return { go: false as const, reason: "stopped" };
        if (state.spentUsd + REWRITE_ESTIMATE_USD > costCapUsd) return { go: false as const, reason: "cap", spentUsd: state.spentUsd };
        await markBatchItem(batchId, item.postId, { status: "writing" });
        return { go: true as const };
      });
      if (!gate.go) {
        if (gate.reason === "cap") {
          await step.run("cost-cap", () =>
            endBatch(batchId, {
              status: "done",
              error: `Stopped at the cost cap: $${("spentUsd" in gate ? gate.spentUsd : 0).toFixed(2)} of $${costCapUsd.toFixed(2)} spent`,
              skipReason: "Not started: the cost cap was reached",
            }),
          );
        }
        logger.info({ step: `gate-${n}`, batchId, reason: gate.reason }, "Blog rewrite batch stops here");
        return { rewritten, stopped: gate.reason };
      }

      /**
       * A post's step: retried like any other, and on its last try the post
       * is marked failed with the reason - the batch goes on with the next.
       * Paid-for answers that were refused are counted on the batch.
       */
      const failed = async (error: unknown): Promise<null> => {
        if (error instanceof SpentError) await noteCost(batchId, `${n}-refused-${attempt + 1}`, error.usage.costUsd).catch(() => undefined);
        const giveUp = error instanceof BlogPostError || (error instanceof SpentError && error.final);
        if (!lastTry && !giveUp) throw error;
        const reason = (error instanceof Error ? error.message : "no answer").slice(0, 300);
        await markBatchItem(batchId, item.postId, { status: "failed", error: reason, costUsd: await postCost(batchId, n) });
        logger.warn({ batchId, postId: item.postId, reason }, "Blog rewrite of one post gave up; the batch goes on");
        return null;
      };

      const source = await step.run(`read-${n}`, async () => {
        const found = await rewriteSource(item.postId);
        if (!found) await markBatchItem(batchId, item.postId, { status: "failed", error: "The post was deleted" });
        return found;
      });
      if (!source) continue;
      const options = writerOptions(source);
      const claim = { topic: source.title, keyword: source.primaryKeyword, notes: null };

      const planned = await step.run(`plan-${n}`, async () => {
        try {
          const result = await planArticleV2(claim, await contextFor(asOf, source), options);
          await noteCost(batchId, `${n}-plan`, result.usage.costUsd);
          return result;
        } catch (error) {
          return failed(error);
        }
      });
      if (!planned) continue;
      const plan = planned.plan as ArticlePlanV2;

      const body = await step.run(`body-${n}`, async () => {
        try {
          const result = await writeBodyV2(claim, await contextFor(asOf, source), plan, options);
          await noteCost(batchId, `${n}-body`, result.usage.costUsd);
          return result;
        } catch (error) {
          return failed(error);
        }
      });
      if (!body) continue;

      const first = await step.run(`check-${n}`, async () => {
        const linkTargets = source.locale === "en" ? null : await blogLinkTargets(blogLocale(source.locale));
        return finishDraftV2(await contextFor(asOf, source), plan, body, planned.warnings, { ...options, linkTargets, now: new Date() });
      });
      let final: typeof first = first;
      if (!first.report.quality.passed) {
        const fixed = await step.run(`fix-${n}`, async () => {
          try {
            const context = await contextFor(asOf, source);
            const result = await fixDraftV2(claim, context, plan, first.draft, first.report.quality, options);
            await noteCost(batchId, `${n}-fix`, result.usage.costUsd);
            const linkTargets = source.locale === "en" ? null : await blogLinkTargets(blogLocale(source.locale));
            const again = finishDraftV2(context, plan, result, planned.warnings, { ...options, linkTargets, shortAnswer: result.shortAnswer, now: new Date() });
            return { ...again, report: { ...again.report, quality: withFirstPass(again.report.quality, first.report.quality) } };
          } catch (error) {
            // The fix is the one extra call: when it cannot be had, the first draft is kept as it is, still failing its check.
            if (error instanceof SpentError) await noteCost(batchId, `${n}-fix-refused-${attempt + 1}`, error.usage.costUsd).catch(() => undefined);
            if (!lastTry && !(error instanceof SpentError && error.final)) throw error;
            return null;
          }
        });
        if (fixed) final = fixed;
      }

      const saved = await step.run(`save-${n}`, async () => {
        try {
          const passed = final.report.quality.passed;
          // Put on the post at once only when asked, passed, and in English; anything else waits for the administrator.
          const apply = publishWhenPasses && passed && source.locale === "en";
          const costUsd = await postCost(batchId, n);
          const warnings = [...final.report.warnings, ...qualityWarnings(final.report.quality)];
          const result = await saveRewrite({ batchId, source, draft: final.draft, quality: final.report.quality, costUsd, warnings, apply, actor: requestedBy || "Blog rewrite" });
          await markBatchItem(batchId, item.postId, { status: "done", rewriteId: result.rewriteId, passed, applied: result.applied, costUsd });
          return result;
        } catch (error) {
          return failed(error);
        }
      });
      if (!saved) continue;
      rewritten += 1;
      logger.info({ batchId, postId: item.postId, rewriteId: saved.rewriteId, applied: saved.applied, passed: final.report.quality.passed }, "Blog post rewritten");
    }

    await step.run("finish-batch", () => endBatch(batchId, { status: "done" }));
    return { rewritten };
  },
);

/** The writer's options for a rewrite: the post's language, and what it keeps. */
function writerOptions(source: RewriteSource): WriterV2Options {
  const rewrite: RewriteOf = {
    title: source.title,
    seoTitle: source.seoTitle,
    primaryKeyword: source.primaryKeyword,
    category: source.category,
    slug: source.slug,
    author: source.author,
    headings: splitBlocks(source.text.bodyHtml)
      .map((block) => block.heading)
      .filter((heading): heading is string => Boolean(heading)),
    shortAnswer: source.text.shortAnswer,
  };
  return { locale: blogLocale(source.locale), rewrite };
}

/** The blog as the batch started, without the post itself (and its English original): it does not link to itself. */
async function contextFor(asOf: Date, source: Pick<RewriteSource, "slug" | "originalSlug">): Promise<WriterContext> {
  const context = await loadWriterContext(asOf);
  const own = new Set([source.slug, source.originalSlug].filter(Boolean).map((slug) => blogPath("en", slug as string)));
  return { ...context, posts: context.posts.filter((post) => !own.has(new URL(post.url).pathname)) };
}

/** What one post's steps cost so far: the batch's costs noted under its number. */
async function postCost(batchId: string, n: number): Promise<number> {
  const [row] = await db.select({ detail: blogAutopilotRuns.detail }).from(blogAutopilotRuns).where(eq(blogAutopilotRuns.id, batchId)).limit(1);
  const costs = (row?.detail.costs ?? {}) as Record<string, unknown>;
  const total = Object.entries(costs)
    .filter(([key]) => key.startsWith(`${n}-`))
    .reduce((sum, [, usd]) => sum + (Number(usd) || 0), 0);
  return Math.round(total * 10_000) / 10_000;
}

