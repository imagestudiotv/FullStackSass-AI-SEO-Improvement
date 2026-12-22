/**
 * What the translations panel shows for one language's background AI draft
 * (lib/blog/translation-jobs.ts): queued -> writing -> ready, or failed.
 * Pure, so the rule is tested without a database.
 */

export type TranslationJobStatus = "queued" | "writing" | "ready" | "failed";

export type TranslationJob = {
  id: string;
  locale: string;
  status: TranslationJobStatus;
  /** Why it failed, for the administrator. */
  error: string | null;
  /** The draft it made (or found), once ready. */
  translationId: string | null;
  startedAt: string;
};

/**
 * A job still queued or writing after this long has stopped for good (a
 * draft takes a minute or two; the job's time limit is under 15 minutes): it
 * shows as failed, and "Draft with AI" may start the language again.
 */
export const TRANSLATION_STALE_MINUTES = 30;

export function jobState(
  row: { id: string; status: string; error: string | null; detail: Record<string, unknown>; startedAt: Date },
  now: Date,
): TranslationJob {
  const base = {
    id: row.id,
    locale: String(row.detail.locale ?? ""),
    translationId: typeof row.detail.translationId === "string" ? row.detail.translationId : null,
    startedAt: row.startedAt.toISOString(),
  };
  if (row.status === "done") return { ...base, status: "ready", error: null };
  if (row.status === "failed") return { ...base, status: "failed", error: row.error ?? "The draft could not be written. Try again." };
  if (now.getTime() - row.startedAt.getTime() > TRANSLATION_STALE_MINUTES * 60_000) {
    return { ...base, status: "failed", error: "The draft stopped without finishing. Try again." };
  }
  return { ...base, status: row.detail.phase === "writing" ? "writing" : "queued", error: null };
}
