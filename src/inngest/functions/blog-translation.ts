import { inngest } from "@/inngest/client";
import { runTranslationJob, TRANSLATION_EVENT } from "@/lib/blog/translation-jobs";

/**
 * One language's AI draft of an English blog post, started from the
 * translations panel's "Draft selected with AI" (Admin -> Blog; client,
 * 22 Dec 2026; lib/blog/translation-jobs.ts). One job per language, so the
 * administrator can leave the page while they are written.
 *
 * NO RETRIES: the draft is one paid AI call. A failure is recorded on the
 * job with the reason (runTranslationJob never throws for it) and the
 * administrator presses "Draft with AI" again. A second delivery of the
 * same event finds the job already taken and does nothing; the event id is
 * per job (the outbox), and the idempotency key too.
 *
 * At most two at once, so five languages do not all ask the AI together.
 */
export const blogTranslationDraft = inngest.createFunction(
  {
    id: "blog-translation-draft",
    retries: 0,
    concurrency: { limit: 2 },
    idempotency: "event.data.jobId",
    triggers: [{ event: TRANSLATION_EVENT }],
  },
  async ({ event, step }) => {
    const jobId = String(event.data.jobId ?? "");
    if (!jobId) return { outcome: "skipped" as const };
    const outcome = await step.run("draft", () => runTranslationJob(jobId));
    return { outcome };
  },
);
