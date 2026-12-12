import { NonRetriableError } from "inngest";

import { inngest } from "@/inngest/client";
import { isAiConfigured, MODELS } from "@/lib/ai/client";
import { checkComparisonEvidence, researchComparison, researchProvenance, researchShortfall } from "@/lib/blog/autopilot/comparison";
import { addUsage, SpentError } from "@/lib/blog/autopilot/model";
import { emailDraftsReady } from "@/lib/blog/autopilot/notify";
import { removeExternalLinks } from "@/lib/blog/autopilot/links";
import { canMakePictures, makePicture, placePictures } from "@/lib/blog/autopilot/pictures";
import {
  failAutopilotRun,
  failStaleRuns,
  finishAutopilotRun,
  loadClaim,
  loadDraft,
  noteCost,
  noteRun,
  recordEmptyDay,
  RUN_EVENT,
  runCost,
  saveAutopilotDraft,
  saveAutopilotTranslation,
  scheduledRunsToday,
  startAutopilotRun,
  utcDay,
} from "@/lib/blog/autopilot/run";
import { readAutopilotSettings } from "@/lib/blog/autopilot/settings";
import { queuedTopicCount, suggestTopics } from "@/lib/blog/autopilot/suggest";
import { bodySlices, swapPictures, translateBodyPart, translateFields, type TranslationSource } from "@/lib/blog/autopilot/translate";
import { bodyParts, finishDraft, loadWriterContext, planArticle, writePart, type TopicClaim, type WrittenPart } from "@/lib/blog/autopilot/write";
import { finishDraftV2, fixDraftV2, planArticleV2, qualityWarnings, withFirstPass, writeBodyV2, type ArticlePlanV2 } from "@/lib/blog/writer-v2/write";
import { LANGUAGE_NAMES_EN } from "@/lib/blog/locale";
import { blogSiteHosts, BlogPostError } from "@/lib/blog/post-fields";
import { blogLinkTargets, localizeLinks } from "@/lib/blog/translation-links";
import { siteUrl } from "@/lib/site-url";

/**
 * The blog autopilot writes one article (lib/blog/autopilot): the run and
 * its topic were taken when it was queued (startAutopilotRun), so this only
 * writes and saves.
 *
 *   (a comparison: research first; see lib/blog/autopilot/comparison.ts)
 *   plan -> body, part by part -> links and checks -> pictures -> English draft
 *   -> for each chosen language: fields, its links, body part by part, pictures, draft
 *   -> run closed -> email to the administrators
 *
 * Each model call and each picture is its own step, kept once it succeeds:
 * a failure retries that step alone, and never pays for what is already
 * done. Once the English draft is saved, nothing stops the run: a picture or
 * a language that still fails on its last try is listed on the run and in
 * the email, and the rest goes on. Everything is saved as a draft for an
 * administrator to read; translations also need the native speaker's tick.
 *
 * When every retry is spent before the English draft exists, the run is
 * marked failed with the reason, and "Try again" queues the topic again.
 */
export const blogAutopilotRun = inngest.createFunction(
  {
    id: "blog-autopilot-run",
    retries: 2,
    // One article at a time; the topic claim refuses a second one too.
    concurrency: { limit: 1 },
    triggers: [{ event: RUN_EVENT }],
    onFailure: async ({ event, error, logger }) => {
      const runId = event.data.event.data.runId as string;
      logger.error({ step: "on-failure", runId, reason: error.message }, "Blog autopilot run failed after all retries - run marked failed");
      await failAutopilotRun(runId, error.message);
    },
  },
  async ({ event, step, logger, attempt, maxAttempts }) => {
    const runId = String(event.data.runId ?? "");

    /**
     * For what must not stop the article: a failure is retried like any
     * other, and only on the step's last try becomes a note on the run.
     */
    const lastTry = attempt + 1 >= (maxAttempts ?? 3);
    async function settle<T>(id: string, work: () => Promise<T>): Promise<{ value: T } | { error: string }> {
      try {
        return { value: await work() };
      } catch (error) {
        if (!lastTry) throw error;
        const reason = (error instanceof Error ? error.message : "no answer").slice(0, 200);
        logger.warn({ step: id, runId, reason }, "Blog autopilot step gave up; noted on the run");
        return { error: reason };
      }
    }

    /**
     * A call that was answered - and paid for - but refused (cut off, the
     * wrong shape, a part missing sections, a translation that changed the
     * links) is noted on the run as "<step>-refused-<try>" before the failure
     * goes on, so the run's AI cost includes every try (2026-10-20: a failed
     * run showed $0.21, the plan alone, though three parts were paid for).
     */
    async function counted<T>(id: string, work: () => Promise<T>): Promise<T> {
      try {
        return await work();
      } catch (error) {
        if (error instanceof SpentError) await noteCost(runId, `${id}-refused-${attempt + 1}`, error.usage.costUsd).catch(() => undefined);
        throw error;
      }
    }

    const claim = await step.run("load-run", () => loadClaim(runId));
    if (!claim) {
      logger.info({ step: "load-run", runId }, "Blog autopilot run is not waiting to be written; nothing to do");
      return { written: false };
    }
    const asOf = new Date(claim.claimedAt);

    /* --- The English article -------------------------------------------- */

    /*
      A comparison starts from its sources, before anything is paid to a model.
      With too little to compare, the run fails here saying so, and "Try again"
      is there once better addresses are given: it never writes from memory.
    */
    if (claim.articleType === "comparison" && !claim.comparison) throw new NonRetriableError("This comparison has nothing to compare. Edit the topic, then try again.");
    const research = claim.comparison
      ? await step.run("research-comparison", async () => {
          const result = await researchComparison(claim.topic, claim.comparison!);
          await noteCost(runId, "research-comparison", result.costUsd);
          await noteRun(runId, { research: researchProvenance(result) });
          const shortfall = researchShortfall(result);
          if (shortfall) throw new NonRetriableError(shortfall);
          logger.info({ step: "research-comparison", runId, sources: result.sources.length, costUsd: result.costUsd }, "Comparison researched");
          return result;
        })
      : undefined;

    /*
      The new blog writer (lib/blog/writer-v2), when it was switched on as the
      topic was taken: a plan, the body in one call, the quality check and at
      most one targeted rewrite. A comparison keeps the house-style writer: the
      new one has no research step. Switched off, nothing below changes.
    */
    const v2 = claim.writer === "v2" && !claim.comparison;
    const planned = v2
      ? await step.run("plan-article-v2", async () => {
          const result = await counted("plan-article-v2", async () => planArticleV2(claim, await loadWriterContext(asOf))).catch((error: unknown) => {
            if (error instanceof SpentError && error.final) throw new NonRetriableError(error.message);
            throw error;
          });
          await noteCost(runId, "plan-article-v2", result.usage.costUsd);
          logger.info(
            { step: "plan-article-v2", runId, sections: result.plan.sections.length, words: result.plan.length.words, costUsd: result.usage.costUsd },
            "Blog article planned (new writer)",
          );
          return result;
        })
      : await step.run("plan-article", async () => {
          const result = await counted("plan-article", async () => planArticle(claim, await loadWriterContext(asOf), research)).catch((error: unknown) => {
            // Counted above; a refusal no retry can change (sources that do not support the comparison, an answer cut off at the ceiling) ends the run now.
            if (error instanceof SpentError && error.final) throw new NonRetriableError(error.message);
            throw error;
          });
          await noteCost(runId, "plan-article", result.usage.costUsd);
          logger.info(
            { step: "plan-article", runId, sections: result.plan.sections.length, warnings: result.warnings.length, costUsd: result.usage.costUsd },
            "Blog article planned",
          );
          return result;
        });

    /*
      The body, part after part from the first section not written yet. A part
      that came back short (its first sections, in order) is kept and the next
      one goes on from there (lib/blog/autopilot/write.ts writePart), so the
      number of parts can grow - bounded, in case a writer keeps stopping
      early. With nothing short, the parts and their step ids are as before.
    */
    const parts: WrittenPart[] = [];
    // The new writer writes its body in one call (below): no parts.
    const total = v2 ? 0 : planned.plan.sections.length;
    const maxParts = bodyParts(total).length + 4;
    for (let from = 0, number = 1; from < total; number += 1) {
      if (number > maxParts) throw new NonRetriableError(`The article stopped short in every part: ${from} of its ${total} sections were written. Try again.`);
      const written = parts.map((part) => part.html);
      const id = `write-part-${number}`;
      const start = from;
      const part = await step.run(id, async () => {
        const result = await counted(id, async () => writePart(claim, await loadWriterContext(asOf), planned.plan, { number, from: start }, written)).catch((error: unknown) => {
          // As the plan: an answer cut off at the ceiling would be cut off again, and paid for each time.
          if (error instanceof SpentError && error.final) throw new NonRetriableError(error.message);
          throw error;
        });
        await noteCost(runId, id, result.usage.costUsd);
        logger.info({ step: id, runId, htmlBytes: result.html.length, sections: result.sections, from: start, costUsd: result.usage.costUsd }, "Blog article part written");
        return result;
      });
      parts.push(part);
      from += part.sections;
    }

    /*
      The new writer's body, its quality check, and - only when the check
      failed - ONE targeted rewrite of what failed, checked again. The draft is
      saved whatever the second check says (it is a draft: a person reads it),
      with the check's findings among the run's warnings.
    */
    // The claim is passed in: a function declaration is hoisted, so the null check above does not reach inside it.
    async function writeV2(topic: TopicClaim) {
      const plan = planned.plan as ArticlePlanV2;
      const body = await step.run("write-body-v2", async () => {
        const result = await counted("write-body-v2", async () => writeBodyV2(topic, await loadWriterContext(asOf), plan)).catch((error: unknown) => {
          if (error instanceof SpentError && error.final) throw new NonRetriableError(error.message);
          throw error;
        });
        await noteCost(runId, "write-body-v2", result.usage.costUsd);
        logger.info({ step: "write-body-v2", runId, htmlBytes: result.html.length, costUsd: result.usage.costUsd }, "Blog article written (new writer)");
        return result;
      });
      const { author } = await step.run("author", async () => ({ author: (await readAutopilotSettings()).author }));
      const first = await step.run("check-article-v2", async () => finishDraftV2(await loadWriterContext(asOf), plan, body, planned.warnings, { author, now: new Date() }));
      let final = first;
      const usages = [planned.usage, body.usage];
      if (!first.report.quality.passed) {
        const fixed = await step.run("fix-article-v2", () =>
          settle("fix-article-v2", async () => {
            const context = await loadWriterContext(asOf);
            const result = await counted("fix-article-v2", () => fixDraftV2(topic, context, plan, first.draft, first.report.quality));
            await noteCost(runId, "fix-article-v2", result.usage.costUsd);
            const again = finishDraftV2(context, plan, result, planned.warnings, { author, shortAnswer: result.shortAnswer, now: new Date() });
            return { ...again, report: { ...again.report, quality: withFirstPass(again.report.quality, first.report.quality) }, usage: result.usage };
          }),
        );
        if ("value" in fixed) {
          final = fixed.value;
          usages.push(fixed.value.usage);
        } else {
          final = { ...first, report: { ...first.report, warnings: [...first.report.warnings, `The targeted rewrite could not run (${fixed.error}); the draft is as first written.`] } };
        }
      }
      const report = { ...final.report, warnings: [...final.report.warnings, ...qualityWarnings(final.report.quality)] };
      await step.run("check-article", async () => {
        await noteRun(runId, { model: MODELS.BLOG, translationModel: MODELS.BLOG_TRANSLATION, usage: addUsage(usages), ...report });
        logger.info(
          { step: "check-article", runId, words: report.words, passed: report.quality.passed, rewritten: Boolean(report.quality.firstPass), warnings: report.warnings.length },
          "Blog article checked (new writer)",
        );
      });
      return { draft: final.draft, report };
    }

    const finished = v2 ? await writeV2(claim) : await step.run("check-article", async () => {
      // Written as the author the settings name (Admin -> Blog -> Autopilot; Dumitru Culiuc by default).
      const { author } = await readAutopilotSettings();
      const result = await finishDraft(await loadWriterContext(asOf), planned.plan, parts, planned.warnings, author);
      const usage = addUsage([planned.usage, ...parts.map((part) => part.usage)]);
      // Kept with the run: the tokens, what fell short, and the picture ideas.
      await noteRun(runId, { model: MODELS.BLOG, translationModel: MODELS.BLOG_TRANSLATION, usage, ...result.report });
      logger.info(
        { step: "check-article", runId, words: result.report.words, linksRemoved: result.report.links.removed.length, warnings: result.report.warnings.length },
        "Blog article checked",
      );
      return result;
    });

    // The pictures, one step each. Without OpenAI images or storage the article has none, and says so.
    const warnings = [...finished.report.warnings];
    /*
      A comparison's second reading: what the draft says against its fact sheet.
      Reported, not refused, like every other check here. If it cannot run, the
      run says the draft was not checked this way.
    */
    if (planned.plan.comparison) {
      const comparison = planned.plan.comparison;
      const evidence = await step.run("check-evidence", () =>
        settle("check-evidence", async () => {
          const result = await counted("check-evidence", () => checkComparisonEvidence(finished.draft.bodyHtml, finished.draft.faqs.map((faq) => faq.answer), comparison));
          await noteCost(runId, "check-evidence", result.usage.costUsd);
          await noteRun(runId, { evidenceIssues: result.issues });
          return result.issues;
        }),
      );
      if ("value" in evidence) warnings.push(...evidence.value.map((issue) => `Evidence check: ${issue}`));
      else warnings.push(`The evidence check could not run (${evidence.error}), so nothing has compared this draft with its facts: check them by hand.`);
    }
    const pictures = await step.run("can-make-pictures", () => canMakePictures());
    const english: { idea: (typeof planned.plan.pictures)[number]; url: string; width: number; height: number; alt: string }[] = [];
    if (!pictures) {
      warnings.push("Pictures are not set up on this server (an OpenAI image key and image storage), so the articles have none.");
    } else {
      for (const [index, idea] of planned.plan.pictures.entries()) {
        const id = `picture-en-${index + 1}`;
        const made = await step.run(id, () =>
          settle(id, async () => {
            const picture = await makePicture(idea, "en");
            await noteCost(runId, id, picture.costUsd);
            return picture;
          }),
        );
        if ("value" in made) english.push({ idea, ...made.value });
        else warnings.push(`Picture ${index + 1} ("${idea.title}") could not be made: ${made.error}. Add one by hand if the section needs it.`);
      }
    }

    const saved = await step.run("save-draft", async () => {
      try {
        const bodyHtml = placePictures(
          finished.draft.bodyHtml,
          english.map((picture) => ({ ...picture, section: picture.idea.afterSection })),
        );
        return await saveAutopilotDraft(claim, { ...finished.draft, bodyHtml }, { warnings, picturesMade: english.length });
      } catch (error) {
        // A rule the article breaks breaks it again on every retry.
        if (error instanceof BlogPostError) throw new NonRetriableError(error.message);
        throw error;
      }
    });
    logger.info({ step: "save-draft", runId, postId: saved.postId, pictures: english.length }, "Blog autopilot draft saved");

    /* --- The translations ------------------------------------------------- */

    const languages = await step.run("languages", async () => (await readAutopilotSettings()).languages);
    const source = await step.run("english-source", async () => {
      const draft = await loadDraft(saved.postId);
      if (!draft) return null;
      const fields: TranslationSource = {
        title: draft.title,
        seoTitle: draft.seoTitle ?? "",
        description: draft.description,
        shortAnswer: draft.shortAnswer ?? "",
        tldr: draft.tldr,
        breadcrumbLabel: draft.breadcrumbLabel ?? "",
        primaryKeyword: draft.primaryKeyword ?? "",
        secondaryKeywords: draft.secondaryKeywords,
        faqs: draft.faqs,
        pictures: english.map((picture) => ({ title: picture.idea.title, labels: picture.idea.labels, alt: picture.alt })),
      };
      return { fields, slices: bodySlices(draft.bodyHtml) };
    });
    if (!source && languages.length > 0) warnings.push("The English draft was deleted before it could be translated.");

    const translations: { locale: (typeof languages)[number]; postId: string }[] = [];
    for (const locale of source ? languages : []) {
      const language = LANGUAGE_NAMES_EN[locale];
      const skip = (reason: string) => warnings.push(`The ${language} translation could not be made: ${reason}. Use "Translate" on the English draft to make it.`);

      const fieldsId = `translate-${locale}-fields`;
      const fields = await step.run(fieldsId, () =>
        settle(fieldsId, async () => {
          const result = await counted(fieldsId, () => translateFields(source!.fields, locale));
          await noteCost(runId, fieldsId, result.usage.costUsd);
          return result.fields;
        }),
      );
      if ("error" in fields) {
        skip(fields.error);
        continue;
      }

      // Its links lead to that language's pages, set before translating so the translator keeps them (client, 2026-10-20).
      const links = await step.run(`links-${locale}`, () => blogLinkTargets(locale));

      const body: string[] = [];
      let failed: string | null = null;
      for (const [index, slice] of source!.slices.entries()) {
        const id = `translate-${locale}-part-${index + 1}`;
        const part = await step.run(id, () =>
          settle(id, async () => {
            const result = await counted(id, () => translateBodyPart(localizeLinks(slice, locale, links), locale, fields.value));
            await noteCost(runId, id, result.usage.costUsd);
            return result.html;
          }),
        );
        if ("error" in part) {
          failed = part.error;
          break;
        }
        body.push(part.value);
      }
      if (failed) {
        skip(failed);
        continue;
      }

      // Its own pictures, with its words; one that cannot be made keeps the English one.
      const swaps: { from: string; to?: { url: string; width: number; height: number }; alt: string }[] = [];
      for (const [index, picture] of english.entries()) {
        const words = fields.value.pictures[index];
        const id = `picture-${locale}-${index + 1}`;
        const made = await step.run(id, () =>
          settle(id, async () => {
            const result = await makePicture({ idea: picture.idea.idea, title: words.title, labels: words.labels, alt: words.alt }, locale);
            await noteCost(runId, id, result.costUsd);
            return result;
          }),
        );
        if ("value" in made) swaps.push({ from: picture.url, to: made.value, alt: words.alt });
        else {
          swaps.push({ from: picture.url, alt: words.alt });
          warnings.push(`The ${language} picture "${words.title}" could not be made (${made.error}); the English one is used.`);
        }
      }

      const savedTranslation = await step.run(`save-${locale}`, async () => {
        try {
          const { title, slug, seoTitle, description, shortAnswer, tldr, breadcrumbLabel, primaryKeyword, secondaryKeywords } = fields.value;
          // The last check before it is saved (lib/blog/autopilot/links.ts): no links to other websites, whatever came back.
          const rules = { siteOrigin: new URL(siteUrl()).origin, siteHosts: blogSiteHosts() };
          const faqs = fields.value.faqs.map((faq) => ({ ...faq, answer: removeExternalLinks(localizeLinks(faq.answer, locale, links), rules).html }));
          const bodyHtml = removeExternalLinks(swapPictures(body.join(""), swaps), rules).html;
          const post = { title, slug, seoTitle, description, shortAnswer, tldr: tldr ?? [], breadcrumbLabel, primaryKeyword, secondaryKeywords, faqs, bodyHtml };
          return { value: await saveAutopilotTranslation(saved.postId, locale, post) };
        } catch (error) {
          if (error instanceof BlogPostError) return { error: error.message };
          throw error;
        }
      });
      if ("error" in savedTranslation) skip(savedTranslation.error);
      else translations.push({ locale, postId: savedTranslation.value.postId });
    }

    /* --- Done ------------------------------------------------------------- */

    await step.run("finish-run", () =>
      finishAutopilotRun(claim, { warnings, translations: Object.fromEntries(translations.map((translation) => [translation.locale, translation.postId])) }),
    );
    const emailed = await step.run("email-admins", async () => {
      const draft = await loadDraft(saved.postId);
      return emailDraftsReady({ title: draft?.title ?? planned.plan.title, englishPostId: saved.postId, translations, warnings, costUsd: await runCost(runId) });
    });
    logger.info({ step: "done", runId, postId: saved.postId, translations: translations.length, warnings: warnings.length, emailed: emailed.sent }, "Blog autopilot run finished");
    return { written: true, ...saved, translations: translations.length };
  },
);

/**
 * The daily articles (client's choice 1; more than one a day since
 * 2026-10-20), when the autopilot is switched on.
 *
 * Every hour at five past: once the day's hour (settings, UTC) has come, the
 * next topic is taken and written - one article an hour until the day has
 * its settings.articlesPerDay, each in its own slot, kept by the runs
 * table's one-run-per-day-and-slot index. On or AFTER the hour, so a tick
 * that Inngest delays or skips, or an article still being written, only
 * moves the next one an hour later.
 *
 * When the list is empty RepGet chooses topics first (client's choice 3);
 * when there is still nothing to write, the day is recorded with the reason
 * - shown on the autopilot page - and not tried again every hour.
 *
 * Also, every hour whether or not it is switched on: runs that stopped
 * without finishing are failed, so their topic can be tried again.
 */
export const blogAutopilotSchedule = inngest.createFunction(
  {
    id: "blog-autopilot-schedule",
    retries: 1,
    concurrency: { limit: 1 },
    triggers: [{ cron: "5 * * * *" }],
  },
  async ({ step, logger }) => {
    const stale = await step.run("fail-stale-runs", () => failStaleRuns());
    if (stale > 0) logger.warn({ step: "fail-stale-runs", stale }, "Blog autopilot runs stopped without finishing; marked failed");

    const settings = await step.run("settings", () => readAutopilotSettings());
    if (!settings.enabled) return { written: false, reason: "off" };
    const now = new Date(await step.run("now", () => new Date().toISOString()));
    if (now.getUTCHours() < settings.runHour) return { written: false, reason: "before-the-hour" };
    const day = utcDay(now);
    const today = await step.run("ran-today", () => scheduledRunsToday(day));
    if (today.stopped || today.count >= settings.articlesPerDay) return { written: false, reason: "done-today" };
    // The day's next article: 1 at the hour, then one an hour while it has more to write.
    const slot = today.count + 1;
    const nothing = slot === 1 ? "Nothing was written today" : `Only ${slot - 1} of today's ${settings.articlesPerDay} articles were written`;

    if (!isAiConfigured()) {
      await step.run("no-ai", () => recordEmptyDay(day, `${nothing}: the AI is not set up on this server (ANTHROPIC_API_KEY).`, now, slot));
      return { written: false, reason: "no-ai" };
    }

    if ((await step.run("queued", () => queuedTopicCount())) === 0) {
      const suggested = await step.run("suggest-topics", async () => {
        try {
          return { added: (await suggestTopics()).added };
        } catch (error) {
          return { error: error instanceof Error ? error.message : "RepGet could not choose topics." };
        }
      });
      if ("error" in suggested) {
        await step.run("empty-day", () => recordEmptyDay(day, `${nothing}: the topic list is empty. ${suggested.error}`, now, slot));
        return { written: false, reason: "empty" };
      }
      logger.info({ step: "suggest-topics", added: suggested.added.length }, "Blog autopilot chose topics for an empty list");
    }

    const outcome = await step.run("start-run", () => startAutopilotRun({ trigger: "schedule", now, slot }));
    if ("skipped" in outcome) {
      if (outcome.skipped === "empty") {
        await step.run("empty-day", () =>
          recordEmptyDay(day, `${nothing}: the topic list is empty and RepGet found no new topics. Add topics to the list.`, now, slot),
        );
      }
      // "busy": an article is being written; the next hour tries again.
      return { written: false, reason: outcome.skipped };
    }
    logger.info({ step: "start-run", runId: outcome.claimed.runId, slot }, "Blog autopilot started one of the day's articles");
    return { written: true, runId: outcome.claimed.runId, slot };
  },
);
