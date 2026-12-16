import type { TitleCheck } from "@/lib/keywords/calendar";
import { PRICING, track } from "@/lib/usage";

/** Records the one extra call of a plan whose titles were not all in the website's language (calendar.ts). Nothing when none was made. */
export async function trackTitleRetry(organizationId: string, websiteId: string, model: string, check: TitleCheck | null): Promise<void> {
  const tokens = check ? check.usage.inputTokens + check.usage.outputTokens : 0;
  const price = PRICING.llm[model as keyof typeof PRICING.llm];
  if (!check || tokens === 0 || !price) return;
  await track(organizationId, {
    kind: "llm",
    websiteId,
    provider: "anthropic",
    model,
    quantity: tokens,
    costUsd: (check.usage.inputTokens / 1000) * price.inputPer1k + (check.usage.outputTokens / 1000) * price.outputPer1k,
    metadata: { purpose: "title_language_retry", language: check.language, retried: check.retried, replaced: check.replaced },
  });
}
