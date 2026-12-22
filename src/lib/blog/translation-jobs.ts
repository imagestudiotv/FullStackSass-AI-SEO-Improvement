import "server-only";

import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { recordAdminAction } from "@/lib/admin/audit";
import { isAiConfigured } from "@/lib/ai/client";
import { TRANSLATION_TRIGGER, utcDay } from "@/lib/blog/autopilot/run";
import { blogLocale, isBlogLocale, LANGUAGE_NAMES_EN } from "@/lib/blog/locale";
import { db } from "@/lib/db";
import { blogAutopilotRuns, blogPosts } from "@/lib/db/schema";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { deliverNow, enqueueJob } from "@/lib/jobs/outbox";

import { draftBlogTranslation } from "./translation-draft";
import { jobState, type TranslationJob } from "./translation-jobs-state";

export { jobState, TRANSLATION_STALE_MINUTES, type TranslationJob, type TranslationJobStatus } from "./translation-jobs-state";

/**
 * "Draft selected with AI" (Admin -> Blog -> a post's translations panel;
 * client, 22 Dec 2026: "make possible to click more Draft with AI at a
 * time... selecting all at the same time will save time").
 *
 * Each chosen language is its OWN background job (inngest/functions/
 * blog-translation.ts), so the administrator can leave the page; the panel
 * reads each language's state (translationJobs) and refreshes while any is
 * queued or writing. The draft itself is made exactly like one "Draft with
 * AI" click (lib/blog/translation-draft.ts), its AI cost recorded the same
 * way (lib/blog/translate.ts).
 *
 * NO MIGRATION: a job is a row of blog_autopilot_runs (trigger
 * "translation", post_id = the English post, detail = { kind, locale,
 * phase, requestedBy, translationId }), like the rewrite tool's
 * (lib/blog/rewrite/store.ts); the autopilot's page leaves them out.
 *
 * NO DOUBLE DRAFTS, however often it is clicked: queueing locks the English
 * post's row, so two clicks queue one after the other; a language that
 * already has a translation, or a job still queued or writing, is skipped.
 * The job checks again before it calls the AI, and the unique index on
 * (translation_of, locale) refuses a second draft in any case.
 */

export const TRANSLATION_EVENT = "blog/translation.draft";

export type QueueResult = {
  /** Languages whose job was started now. */
  queued: string[];
  /** Languages left alone: a translation already there, or a job still running. */
  skipped: { locale: string; reason: "exists" | "running" }[];
};

export class TranslationQueueError extends Error {}

/** Starts one background AI draft for each language given that has neither a translation nor a running job. */
export async function queueBlogTranslations(input: { sourceId: string; locales: string[]; requestedBy: string }, now: Date = new Date()): Promise<QueueResult> {
  const locales = [...new Set(input.locales)];
  if (locales.length === 0) throw new TranslationQueueError("Choose at least one language");
  if (!locales.every((locale) => isBlogLocale(locale) && locale !== DEFAULT_LOCALE)) throw new TranslationQueueError("Choose languages to translate into");
  if (!isAiConfigured()) throw new TranslationQueueError("AI is not set up on this server (ANTHROPIC_API_KEY). Draft the posts manually instead.");

  const { result, events } = await db.transaction(async (tx) => {
    // One queueing at a time per post: a second click waits here, then finds the first one's jobs.
    const [source] = await tx
      .select({ id: blogPosts.id, title: blogPosts.title, locale: blogPosts.locale, translationOf: blogPosts.translationOf })
      .from(blogPosts)
      .where(eq(blogPosts.id, input.sourceId))
      .for("update");
    if (!source) throw new TranslationQueueError("Post not found");
    if (source.translationOf || blogLocale(source.locale) !== DEFAULT_LOCALE) throw new TranslationQueueError("Translations are made from the English post");

    const translated = new Set(
      (await tx.select({ locale: blogPosts.locale }).from(blogPosts).where(and(eq(blogPosts.translationOf, source.id), inArray(blogPosts.locale, locales)))).map((row) => row.locale),
    );
    const jobs = await jobRows(tx, source.id);
    const running = new Set(
      locales.filter((locale) => {
        const latest = jobs.find((job) => job.detail.locale === locale);
        if (!latest) return false;
        const state = jobState(latest, now).status;
        return state === "queued" || state === "writing";
      }),
    );

    const skipped: QueueResult["skipped"] = [];
    const queued: string[] = [];
    const events: string[] = [];
    for (const locale of locales) {
      if (translated.has(locale)) {
        skipped.push({ locale, reason: "exists" });
        continue;
      }
      if (running.has(locale)) {
        skipped.push({ locale, reason: "running" });
        continue;
      }
      const [row] = await tx
        .insert(blogAutopilotRuns)
        .values({
          runDate: utcDay(now),
          trigger: TRANSLATION_TRIGGER,
          slot: 1,
          status: "running",
          postId: source.id,
          detail: { kind: "translation", locale, phase: "queued", requestedBy: input.requestedBy },
          startedAt: now,
        })
        .returning({ id: blogAutopilotRuns.id });
      const eventId = `${TRANSLATION_EVENT}:${row.id}`;
      await enqueueJob(tx, { id: eventId, name: TRANSLATION_EVENT, data: { jobId: row.id } });
      queued.push(locale);
      events.push(eventId);
    }
    if (queued.length) {
      await recordAdminAction(
        {
          actorEmail: input.requestedBy,
          action: "blog.translations_queued",
          targetType: "blog_post",
          targetId: source.id,
          summary: `Queued AI drafts of "${source.title}" in ${queued.map((locale) => LANGUAGE_NAMES_EN[locale as Locale] ?? locale).join(", ")}`,
          detail: { locales: queued, skipped },
        },
        tx,
      );
    }
    return { result: { queued, skipped }, events };
  });
  // Sent once committed; one that does not go out now is retried by the outbox (lib/jobs/outbox.ts).
  for (const eventId of events) await deliverNow(eventId).catch(() => false);
  return result;
}

/** Each language's latest job for the post, newest first per language. */
export async function translationJobs(sourceId: string, now: Date = new Date()): Promise<TranslationJob[]> {
  const rows = await jobRows(db, sourceId);
  const seen = new Set<string>();
  const out: TranslationJob[] = [];
  for (const row of rows) {
    const locale = String(row.detail.locale ?? "");
    if (!locale || seen.has(locale) || !isBlogLocale(locale)) continue;
    seen.add(locale);
    out.push(jobState(row, now));
  }
  return out;
}

/**
 * The background job's work for one language (inngest/functions/
 * blog-translation.ts). Never throws for a failed draft: the job is marked
 * failed with the reason and "Draft with AI" can be pressed again. Returns
 * what became of it.
 */
export async function runTranslationJob(jobId: string): Promise<"done" | "failed" | "skipped"> {
  // Only a job still waiting is taken, once: a second delivery of the same event finds it writing or finished.
  const [taken] = await db
    .update(blogAutopilotRuns)
    .set({ detail: sql`${blogAutopilotRuns.detail} || '{"phase": "writing"}'::jsonb` })
    .where(
      and(
        eq(blogAutopilotRuns.id, jobId),
        eq(blogAutopilotRuns.trigger, TRANSLATION_TRIGGER),
        eq(blogAutopilotRuns.status, "running"),
        sql`${blogAutopilotRuns.detail}->>'phase' = 'queued'`,
      ),
    )
    .returning({ postId: blogAutopilotRuns.postId, detail: blogAutopilotRuns.detail });
  if (!taken) return "skipped";
  const locale = String(taken.detail.locale ?? "");
  const finish = async (values: { status: "done" | "failed"; error?: string; detail?: Record<string, unknown> }) => {
    await db
      .update(blogAutopilotRuns)
      .set({
        status: values.status,
        error: values.error ?? null,
        finishedAt: new Date(),
        detail: sql`${blogAutopilotRuns.detail} || ${JSON.stringify({ phase: values.status, ...(values.detail ?? {}) })}::jsonb`,
      })
      .where(and(eq(blogAutopilotRuns.id, jobId), eq(blogAutopilotRuns.status, "running")));
    return values.status;
  };
  if (!taken.postId) return finish({ status: "failed", error: "The English post was deleted" });
  try {
    const result = await draftBlogTranslation({ sourceId: taken.postId, locale, mode: "ai", actorEmail: String(taken.detail.requestedBy ?? "blog-translation") });
    if (!result.ok) return finish({ status: "failed", error: result.error.slice(0, 500) });
    return finish({ status: "done", detail: { translationId: result.data.id, existed: result.data.existed } });
  } catch (error) {
    console.error("[blog/translation] drafting failed", error);
    return finish({ status: "failed", error: `The ${LANGUAGE_NAMES_EN[locale as Locale] ?? locale} draft could not be saved. Try again.` });
  }
}

type JobRow = Pick<typeof blogAutopilotRuns.$inferSelect, "id" | "status" | "error" | "detail" | "startedAt" | "finishedAt">;

async function jobRows(executor: Pick<typeof db, "select">, sourceId: string): Promise<JobRow[]> {
  return executor
    .select({
      id: blogAutopilotRuns.id,
      status: blogAutopilotRuns.status,
      error: blogAutopilotRuns.error,
      detail: blogAutopilotRuns.detail,
      startedAt: blogAutopilotRuns.startedAt,
      finishedAt: blogAutopilotRuns.finishedAt,
    })
    .from(blogAutopilotRuns)
    .where(and(eq(blogAutopilotRuns.trigger, TRANSLATION_TRIGGER), eq(blogAutopilotRuns.postId, sourceId)))
    .orderBy(desc(blogAutopilotRuns.startedAt));
}
