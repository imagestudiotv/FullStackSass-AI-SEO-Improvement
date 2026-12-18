import { estimatedAiCost, type MeasureAi } from "@/lib/ai/article-tasks";
import { PRICING, type TrackInput } from "@/lib/usage";

/**
 * Records every model call made for one article on that article
 * (metadata.articleId), whoever asks for it: the writing job, a new cover
 * from the editor, a cover made at publishing. Admin > Articles adds these
 * up; a call without the article's id would be missing there.
 */
export function articleMeter(
  record: (event: TrackInput) => Promise<void>,
  article: { websiteId: string; articleId: string; /** The writing run; null outside one. */ runId: string | null; guarded: boolean },
): MeasureAi {
  return async (measurement) => {
    await record({
      kind: "llm", websiteId: article.websiteId, provider: "anthropic", model: measurement.model,
      quantity: measurement.inputTokens + measurement.outputTokens + measurement.cacheReadTokens + measurement.cacheWriteTokens,
      costUsd: estimatedAiCost(measurement, PRICING.llm),
      metadata: {
        ...measurement,
        ...(article.guarded && !measurement.promptVersion.endsWith("-safe1") ? { promptVersion: `${measurement.promptVersion}-safe1` } : {}),
        purpose: `article_${measurement.task}`, articleId: article.articleId, runId: article.runId,
        // "batch": real tokens at the Message Batches price (lib/ai/batch.ts).
        costBasis: measurement.usageKnown === false ? "unknown" : measurement.batch ? "batch" : "usage_estimate", priceVersion: "2026-10-20",
      },
    });
  };
}
