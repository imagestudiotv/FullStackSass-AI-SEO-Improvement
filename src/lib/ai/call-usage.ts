import type { CallTokens, OnUsage } from "@/lib/ai/tokens";
import { PRICING, track } from "@/lib/usage";

/**
 * Recording what a model call really used. The setup calls (profile, seeds,
 * topics, content plan) were recorded from a fixed guess; each now tells its
 * tokens through `onUsage` as soon as the answer is there, so an answer that
 * could not be used is counted too, and a call that was not made is not.
 */
/** Runs `call` and records the tokens it told, once, whether it succeeded or not. A lost row never fails the work or pays for it twice. */
export async function recordedCall<T>(
  organizationId: string,
  event: { websiteId: string; model: string; purpose: string; metadata?: Record<string, unknown> },
  call: (onUsage: OnUsage) => Promise<T>,
  /** What to keep of the result besides the cost; null: the call failed. After `call`, so its type is the call's. */
  details?: (result: T | null) => Record<string, unknown>,
): Promise<T> {
  const used: CallTokens = { inputTokens: 0, outputTokens: 0 };
  const save = async (result: T | null) => {
    const tokens = used.inputTokens + used.outputTokens;
    if (tokens === 0) return;
    const price = PRICING.llm[event.model as keyof typeof PRICING.llm];
    try {
      await track(organizationId, {
        kind: "llm", websiteId: event.websiteId, provider: "anthropic", model: event.model, quantity: tokens,
        costUsd: price ? (used.inputTokens / 1000) * price.inputPer1k + (used.outputTokens / 1000) * price.outputPer1k : undefined,
        metadata: { ...event.metadata, ...details?.(result), purpose: event.purpose, ...used, costBasis: price ? "usage_estimate" : "unknown" },
      });
    } catch (error) {
      console.error(`[usage] could not record ${event.purpose}`, error instanceof Error ? error.message : error);
    }
  };
  let result: T;
  try {
    result = await call((tokens) => {
      used.inputTokens += tokens.inputTokens;
      used.outputTokens += tokens.outputTokens;
    });
  } catch (error) {
    await save(null);
    throw error;
  }
  await save(result);
  return result;
}
