import "server-only";

import { db } from "@/lib/db";
import { pipelineEvents } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * What went wrong, or was skipped, while a website was read, its topics were
 * chosen or an article was written, as a fixed code and counts. Before this
 * such a step left one log line and the work went on (problem J2).
 *
 * PRIVATE AND SMALL: a code, numbers and short fixed words. Never page text,
 * prompts, addresses, customer details or raw error messages. Read by
 * Admin -> Content performance only.
 */
export type PipelineStage = "analysis" | "topics" | "research" | "writing" | "checks" | "media" | "links" | "saving" | "review" | "delivery" | "planning" | "budget" | "translation";

export type PipelineEvent = {
  stage: PipelineStage;
  /** lower_snake_case, from a fixed set in the calling module. */
  code: string;
  level: "info" | "warning" | "error";
  websiteId?: string | null;
  articleId?: string | null;
  /** Counts and fixed words only. */
  detail?: Record<string, string | number | boolean | null>;
  /** The same key is recorded once: "<run or day>:<stage>:<code>". Absent: always recorded. */
  dedupeKey?: string;
};

/** Records one event. Never throws: counting a problem must not cause one. */
export async function recordPipelineEvent(event: PipelineEvent, executor: Pick<Executor, "insert"> = db): Promise<void> {
  try {
    await executor
      .insert(pipelineEvents)
      .values({
        stage: event.stage, code: event.code.slice(0, 80), level: event.level,
        websiteId: event.websiteId ?? null, articleId: event.articleId ?? null,
        detail: event.detail ?? null, dedupeKey: event.dedupeKey?.slice(0, 300) ?? null,
      })
      .onConflictDoNothing({ target: pipelineEvents.dedupeKey });
  } catch (error) {
    console.error("[pipeline] an event could not be recorded", event.stage, event.code, error instanceof Error ? error.name : "unknown");
  }
}
