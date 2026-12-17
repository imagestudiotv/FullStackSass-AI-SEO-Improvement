import { db } from "@/lib/db";
import { platformUsageEvents } from "@/lib/db/schema";
import { noteSpend } from "@/lib/spending/limits";
import type { UsageKind } from "@/lib/usage";

/**
 * What RepGet itself paid for, with no customer behind it: its own blog, the
 * free tools, visitors' chats, website rankings. (usage_events, track(),
 * needs an organization.) costUsd null: the service told no cost, and the
 * page says so instead of showing $0. Never throws: a ledger row never costs
 * a visitor their answer or the blog its post.
 */
export async function trackPlatform(event: {
  kind: UsageKind;
  provider: string;
  model?: string | null;
  purpose: string;
  quantity?: number;
  costUsd: number | null | undefined;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const cost = typeof event.costUsd === "number" && Number.isFinite(event.costUsd) ? event.costUsd : null;
  try {
    noteSpend(event.provider, event.kind, cost);
    await db.insert(platformUsageEvents).values({
      kind: event.kind, provider: event.provider, model: event.model ?? null, purpose: event.purpose,
      quantity: event.quantity ?? 1, costUsd: cost === null ? null : cost.toFixed(6), metadata: event.metadata ?? null,
    });
  } catch (error) {
    console.error(`[spending] could not record ${event.purpose}`, error instanceof Error ? error.message : error);
  }
}
