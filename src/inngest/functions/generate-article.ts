import { randomUUID } from "node:crypto";

import { and, desc, eq, inArray, isNotNull, isNull, lt, ne, notInArray, or, sql } from "drizzle-orm";
import { NonRetriableError } from "inngest";

import { inngest } from "@/inngest/client";
import { articleTask, articleModelExperiment } from "@/lib/ai/article-tasks";
import { planResearchSearch, rankResearchSources, collectResearchSources, synthesizeResearch } from "@/lib/articles/research";
import { articleGuardOn } from "@/lib/articles/article-guard";
import { fallbackFormat, formatWithin } from "@/lib/articles/format-plan";
import type { ExcludedSeller } from "@/lib/articles/guard-types";
import { assessmentBasis, checkDraft, finalAssessment, openChecks, ownWordsOnPage, readFoundSources, runEvents, type FoundSources } from "@/lib/articles/guarded-run";
import { researchTally } from "@/lib/articles/research-diagnostics";
import { sellerContextFor } from "@/lib/articles/seller-context";
import { voicePlanFor } from "@/lib/articles/voice-plan";
import { offersForTopic } from "@/lib/quality/offers";
import { optionalWorkAllowed } from "@/lib/articles/article-budget-server";
import type { OptionalWork } from "@/lib/articles/article-budget";
import { keepCurrentText, revisionBaseOf, rewriteContextFor, saveDecision } from "@/lib/articles/rewrite-context";
import { keepFromCurrent, picturesToMake, rewriteModeOf, type RewriteMode } from "@/lib/articles/rewrite-keep";
import { ownerLanguage } from "@/lib/articles/release";
import { textKeptNotice } from "@/lib/i18n/dec17-articles-rewrite";
import { recordPipelineEvent } from "@/lib/pipeline-events";
import { correctResearchDraft, needsEvidenceCorrection } from "@/lib/articles/evidence-correction";
import { articleSearch, isDataForSeoConfigured } from "@/lib/providers/dataforseo";
import { checkArticleFormat, classifyArticleFormat, correctArticleFormat, formatHoldWarning, formatOutcome, formatSearchMarket, needsFormatCheck, type SerpResult } from "@/lib/articles/format";
import { researchMode, researchNeedsReview, type ResearchBrief, type ResearchSource } from "@/lib/articles/research-types";
import { db } from "@/lib/db";
import type { Executor } from "@/lib/billing/spend-quota";
import { utcDayStart } from "@/lib/keywords/cadence";
import {
  articles,
  articleVersions,
  brandVoice,
  calendarItems,
  keywords,
  spendReservations,
  subscriptions,
  websites,
} from "@/lib/db/schema";
import {
  generateBody,
  generateOutline,
  type ArticleBrief,
} from "@/lib/articles/generate";
import { cleanDashes } from "@/lib/articles/dashes";
import { autoRetryKey, lockPace, startsLeft } from "@/lib/articles/pace";
import { articleAllowanceKey, articleAllowanceRule, checkLimit, track } from "@/lib/usage";
import { backlinkRequests, placements, publicationDispatches, publishLogs } from "@/lib/db/schema";
import { markPlacementDrafted } from "@/lib/backlinks/placements";
import { carriedLinks, restoreCarriedLinks, settleCarriedLinks, withHandMadeLinks } from "@/lib/backlinks/rewrite-links";
import { placeAutomaticLinkV2 } from "@/lib/backlinks/v2/exchange";
import { backlinkExchangeOnSql } from "@/lib/backlinks/exchange-switch";
import {
  linkGeneratedArticle,
  stripUnverifiedLinks,
  summarize,
} from "@/lib/articles/internal-links";
import { applyTableOfContents } from "@/lib/articles/toc";
import { appendEndBlocks, applyTldr, citedSources, recommendedBlock, sourcesBlock } from "@/lib/articles/article-blocks";
import { recommendedArticles } from "@/lib/articles/recommended";
import { siteScope } from "@/lib/articles/link-guard";
import { articleLength, wordsOutside } from "@/lib/articles/article-length";
import { articleMeter } from "@/lib/articles/article-meter";
import { correctArticleLength } from "@/lib/articles/length-correction";
import { lowerCostOn } from "@/lib/articles/lower-cost";
import { LOWER_COST_IMAGE_QUALITY, lowerCostBodyPictures } from "@/lib/articles/lower-cost-rules";
import { emailFirstArticleReady } from "@/lib/email/lifecycle-triggers";
import { emailTeamArticleHeld } from "@/lib/articles/team-notify";
import { releaseFirstArticleIfChecked } from "@/lib/articles/first-article-release";
import { checkReleasable, heldFromCustomer, PREPARING_MESSAGE, reviewHashSql, reviewStatusForNewDraft, twoStepArticles } from "@/lib/articles/review";
import { ArticleInFlightError, lockForEdit } from "@/lib/publishing/dispatch";
import {
  generateArticleImage,
  isImageGenerationConfigured,
} from "@/lib/images/generate";
import {
  automaticStatus,
  FIRST_ARTICLE_STATUS,
  hasConnectedIntegration,
  pendingFirstArticle,
} from "@/lib/publishing/policy";
import { describeArticleScene, describeBodyScenes } from "@/lib/images/scene";
import { bodyImageCount, tableCount } from "@/lib/articles/article-shape";
import { imageSlots, placeBodyImages, type PlacedImage } from "@/lib/articles/body-images";
import { nudgePluginIfDue } from "@/lib/plugin/sync";
import { isImageStorageConfigured, storeArticleImage } from "@/lib/images/storage";
import { chooseLibraryPictures } from "@/lib/sites/pictures";
import { notify, recordNotification } from "@/lib/notifications/create";
import {
  releaseUnspent,
  reserveAll,
  type QuotaRule,
  type Reservation,
} from "@/lib/billing/spend-quota";
import { articleSpending, returnUndelivered } from "@/lib/articles/spending";
import { waitingArticle, WAITING_STALE_MS, WAITING_STEP } from "@/lib/articles/waiting-article";
import { pausedHere } from "@/lib/spending/pause-scope";
import { waitingStep } from "@/lib/spending/waiting-step";
import { batchSteps, type BatchRunOptions } from "@/lib/ai/batch";
import { articleBatchRun, batchedArticle } from "@/lib/articles/batch-articles";
import { BATCH_WAITING_STEP } from "@/lib/articles/batch-rules";
import { afterDelivery, afterDeliveryOperation, afterDeliveryRecord } from "@/lib/articles/after-delivery";
import { isEntitledToSpend } from "@/lib/billing/entitled";
import { freePauseNotice, freePlanMessage } from "@/lib/plans/free-plan";
import { endFreeTrialIfUsed } from "@/lib/billing/end-free-trial";
import { freeArticlesDailyRule, freeArticlesUsedMessage, trialArticlesUsedMessage } from "@/lib/billing/free-articles";
import { FREE_ARTICLES_ONLY, FREE_ARTICLES_ONLY_PAYPAL } from "@/lib/plans/features";
import { deliverNow, enqueueJob } from "@/lib/jobs/outbox";
import { isQualityV2 } from "@/lib/quality/switch";
import { assembleVisualBlocks, planArticleBlocks } from "@/lib/articles/blocks";
import { blocksContext, coverLocalFor } from "@/lib/articles/blocks/context";
import { placeBanners } from "@/lib/articles/blocks/banner";
import { articleBanners } from "@/lib/articles/blocks/banner-context";
import { makeArticleGraphic } from "@/lib/articles/blocks/make-graphic";
import { businessFactsFor, EMPTY_SHEET, type BusinessSheet } from "@/lib/quality/facts";
import { ownerConfirmedFacts } from "@/lib/quality/voice-prefill";
import { factsForTopic, factsMentioned, type BriefFact } from "@/lib/articles/business-facts";
import { siteVoiceExamples } from "@/lib/articles/site-voice";
import { pagesForWriter } from "@/lib/articles/site-pages";
import { formatCheckRecord } from "@/lib/articles/format-record";

/**
 * Article generation.
 *
 * The most expensive job in the product, so the step boundaries matter more
 * here than anywhere else: outline and body are separate steps, and a failure
 * writing the body replays with the outline's memoised result rather than
 * paying for it twice. `generationStep` is written as it goes so the UI can
 * show real progress on a job that takes about a minute.
 */

export const generateArticle = inngest.createFunction(
  {
    id: "generate-article",
    retries: 2,
    triggers: [{ event: "article/generate.requested" }],
    // One generation per article. Without this a double-click bills twice and
    // both runs race to write the same row.
    concurrency: { key: "event.data.articleId", limit: 1 },
    onFailure: async ({ event, error, logger }) => {
      const articleId = event.data.event.data.articleId as string;
      const organizationId = event.data.event.data.organizationId as string;
      const websiteId = event.data.event.data.websiteId as string | undefined;

      /*
        Did this run deliver the article before it failed? save-article is
        the only step that moves it out of queued/generating (to a draft), in
        the transaction that uses its slot. Still there - or failed by an
        earlier onFailure, or deleted - it was not delivered: the writing
        failed. Anything else, a later step failed AFTER delivery (owner,
        5 Dec 2026): see deliveredButNotFinished.
      */
      const [current] = await db
        .select({ status: articles.status })
        .from(articles)
        .where(eq(articles.id, articleId))
        .limit(1);
      if (current && !NOT_DELIVERED.includes(current.status)) {
        const reservations = event.data.event.data.reservations as Reservation[] | undefined;
        const run: FailedRun = {
          key: generationRunOf({ reservations }),
          requestedAt: (event.data.event as { ts?: number }).ts,
          reservationIds: (reservations ?? []).map((r) => r.id),
        };
        await deliveredButNotFinished({ articleId, organizationId, websiteId, run, error, logger });
        return;
      }

      /*
        The terminal record for this article: every retry is spent and the row
        is now "failed". Keyed by the same `articleId` as the rest of the
        function so one filter shows the whole generation history.
      */
      logger.error(
        { step: "on-failure", articleId, reason: error.message },
        "Generation failed after all retries - article marked failed",
      );

      await db
        .update(articles)
        .set({
          status: "failed",
          // Surfaced in the UI so a user can see why and retry.
          error: error.message.slice(0, 500),
          updatedAt: new Date(),
        })
        .where(eq(articles.id, articleId));

      /*
        The article was not delivered, so the customer's article slot goes
        back, whatever research or writing was paid for on the way (owner,
        5 Dec 2026). One already used up - the article was saved and a later
        step failed - stays used. RepGet's own cost limits go back only if
        nothing was spent on them. See lib/articles/spending.ts.
      */
      await returnUndelivered(event.data.event.data.reservations as Reservation[] | undefined);

      /**
       * The failure the customer most needs to hear about: they asked for an
       * article, and there is no article. Read from the event rather than
       * re-queried, since the row update above already succeeded.
       */
      // A Free limit: which one, and from which day it can be tried again, in their language.
      const paused = freePauseNotice(error.message, new Date(), new Date(), await ownerLanguage(organizationId).catch(() => "en" as const));
      await notify({
        organizationId,
        type: "article.failed",
        title: paused?.title ?? "An article could not be written",
        body: paused?.body ?? error.message.slice(0, 200),
        href: websiteId ? `/websites/${websiteId}` : null,
      });
    },
  },
  async ({ event, step: tools, logger }) => {
    const { articleId, organizationId, reservations } = event.data as {
      articleId: string;
      organizationId: string;
      /** Allowance this run was admitted under; absent on older events. */
      reservations?: Reservation[];
    };
    /*
      A service at its limit (Admin > Spending) makes the article wait: no retry is used, and the slot is kept.
      "Half-price daily articles" (lib/ai/batch.ts): set below once the brief says the run is batched; until then, and
      for every run that is not, the steps are exactly their own.
    */
    let batchRun: BatchRunOptions | null = null;
    const step = waitingStep(batchSteps(tools, () => batchRun), waitingArticle(articleId, reservations));

    /**
     * Structured logs, one per step, so the Inngest timeline explains itself.
     *
     * This is the job behind "Writing your article…", and the UI only sees
     * `generationStep` — which says where it got to, never what it produced.
     * Each step records its counts, keyed by `articleId`, so a thin or
     * unlinked article can be traced to the stage that made it so.
     *
     * Article text never appears in these logs: only lengths and counts.
     */
    logger.info(
      { step: "start", articleId, organizationId },
      "Article generation started",
    );

    const brief = await step.run("build-brief", async () => {
      const [article] = await db
        .select()
        .from(articles)
        .where(eq(articles.id, articleId))
        .limit(1);
      if (!article) throw new Error(`Article ${articleId} not found`);

      const [site] = await db
        .select()
        .from(websites)
        .where(eq(websites.id, article.websiteId))
        .limit(1);
      if (!site) throw new Error(`Website ${article.websiteId} not found`);

      /*
        Entitlement again, at the moment of spending. The queue checked it,
        but a subscription can be cancelled between queueing and running, and
        this is the last point before the model is paid. Not retried: waiting
        will not make a cancelled plan active.
      */
      const entitlement = await checkLimit(article.websiteId, "articles");
      if (
        entitlement.reason === "no_active_plan" ||
        entitlement.reason === "subscription_inactive"
      ) {
        throw new NonRetriableError(
          "This website's subscription is not active, so the article was not written.",
        );
      }

      /**
       * Related keywords come from the article's cluster. They are what makes
       * the article cover a topic rather than a single phrase, which is the
       * whole point of clustering in the first place.
       */
      let relatedKeywords: string[] = [];
      let intent: string | null = null;
      if (article.targetKeyword) {
        const [pillar] = await db
          .select({ clusterId: keywords.clusterId, intent: keywords.intent })
          .from(keywords)
          .where(
            and(
              eq(keywords.websiteId, article.websiteId),
              eq(keywords.term, article.targetKeyword),
            ),
          )
          .limit(1);
        intent = pillar?.intent ?? null;

        if (pillar?.clusterId) {
          const siblings = await db
            .select({ term: keywords.term })
            .from(keywords)
            .where(eq(keywords.clusterId, pillar.clusterId));
          relatedKeywords = siblings
            .map((row) => row.term)
            .filter((term) => term !== article.targetKeyword)
            .slice(0, 8);
        }
      }

      const [voice] = await db
        .select()
        .from(brandVoice)
        .where(eq(brandVoice.websiteId, article.websiteId))
        .limit(1);

      /*
        The quality switch (lib/quality/switch.ts), decided once here and
        memoized with the brief, so a retry keeps the run's decision. On: the
        facts sheet's entries that fit this article (an empty sheet gives
        none - the writer then only gets the rule against inventing any).
        Off: nothing below runs and the brief is the one before the switch.
      */
      const qualityV2 = isQualityV2(site);
      // The "Safer articles" switch (lib/articles/article-guard.ts), decided once here the same way.
      const guarded = await articleGuardOn(article.websiteId);
      // "Lower-cost articles" (lib/articles/lower-cost.ts) and the article's length (lib/articles/article-length.ts), the same way.
      const lowerCost = await lowerCostOn(article.websiteId);
      const free = entitlement.free === true;
      const length = articleLength({ free, chosen: site.targetWordCount, lowerCost });
      // "Half-price daily articles" (lib/articles/batch-rules.ts), the same way: the scheduler's, after the website's first.
      const batched = await batchedArticle({ articleId, websiteId: article.websiteId, event: event.data as { automatic?: unknown } });
      let sheet: BusinessSheet = EMPTY_SHEET;
      let siteFacts: BriefFact[] = [];
      if (qualityV2 || guarded) {
        try {
          sheet = await businessFactsFor(article.websiteId);
          const topic = { title: article.title, targetKeyword: article.targetKeyword ?? article.title, relatedKeywords };
          siteFacts = guarded ? factsForTopic(sheet, topic, undefined, { guarded }) : factsForTopic(sheet, topic);
        } catch (error) {
          logger.warn({ step: "build-brief", articleId, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" }, "Business facts sheet unavailable; writing without it");
          await recordPipelineEvent({ stage: "writing", code: "facts_unavailable", level: "warning", websiteId: article.websiteId, articleId });
        }
      }

      let customInstructions: string | null = null;
      if (article.calendarItemId) {
        const [item] = await db
          .select({ instructions: calendarItems.customInstructions })
          .from(calendarItems)
          .where(eq(calendarItems.id, article.calendarItemId))
          .limit(1);
        customInstructions = item?.instructions ?? null;
      }
      // Who the business is and who sells the same: research, the writer and the checks keep other sellers out by it.
      const seller = guarded ? await sellerContextFor(site, sheet, customInstructions) : null;

      /**
       * A backlink waiting on this site. Taken at brief time so the same
       * placement cannot be handed to two articles running concurrently.
       *
       * Only with the website's Backlink Exchange switched ON: an automatic
       * partner link follows the host's switch (lib/backlinks/exchange-switch.ts, on unless switched off). The RepGet
       * team's own placements are not "pending" - they are written into the
       * draft by an administrator (lib/backlinks/managed.ts).
       */
      const [waiting] = await db
        .select({
          placementId: placements.id,
          targetUrl: backlinkRequests.targetUrl,
          anchor: placements.anchor,
        })
        .from(placements)
        .innerJoin(backlinkRequests, eq(placements.requestId, backlinkRequests.id))
        .where(
          and(
            eq(placements.hostWebsiteId, article.websiteId),
            eq(placements.status, "pending"),
            eq(placements.managed, false),
            backlinkExchangeOnSql(placements.hostWebsiteId),
          ),
        )
        .limit(1);

      /*
        A rewrite keeps the partner links its article already carries
        (lib/backlinks/rewrite-links.ts): the writer is asked for the one in
        the text, and a new one waits for the next article.
      */
      const carried = await carriedLinks(articleId);
      // What a rewrite starts from, and must not lose or overwrite (lib/articles/rewrite-context.ts). Null for an article without text.
      const rewriting = guarded ? await rewriteContextFor(articleId, rewriteModeOf(event.data)) : null;
      const kept = carried.find((link) => link.inText) ?? null;
      const pending = kept ? null : waiting;

      await db
        .update(articles)
        .set({
          status: "generating",
          generationStep: "outline",
          error: null,
          updatedAt: new Date(),
        })
        .where(eq(articles.id, articleId));

      /**
       * Which inputs the brief actually has, not their contents.
       *
       * Brand voice and custom instructions are customer-written text, so they
       * stay out of the logs; what matters operationally is whether they were
       * found at all. An empty `relatedKeywords` here is what later produces
       * an article that covers one phrase instead of a topic, and this is the
       * step where that becomes visible.
       */
      logger.info(
        {
          step: "build-brief",
          articleId,
          websiteId: article.websiteId,
          calendarItemId: article.calendarItemId,
          hasTargetKeyword: Boolean(article.targetKeyword),
          relatedKeywords: relatedKeywords.length,
          relatedSample: relatedKeywords.slice(0, 8),
          hasBrandVoice: Boolean(voice),
          hasCustomInstructions: Boolean(customInstructions),
          // A pending backlink changes what the model is asked to write, so
          // its presence belongs in the timeline even though the URL does not.
          placementId: pending?.placementId ?? null,
          qualityV2,
          ...(qualityV2 ? { siteFacts: siteFacts.length } : {}),
        },
        "Brief built, status set to generating",
      );

      return {
        websiteId: article.websiteId,
        calendarItemId: article.calendarItemId,
        qualityV2,
        brief: {
          ...(qualityV2 ? { qualityV2: true, siteFacts } : {}),
          ...(seller ? { guarded: true, seller, siteFacts } : {}),
          title: article.title,
          targetKeyword: article.targetKeyword ?? article.title,
          intent,
          relatedKeywords,
          brandName: site.brandName,
          industry: site.industry,
          country: site.country,
          language: site.language,
          description: site.description,
          targetAudience: site.targetAudience,
          services: Array.isArray(site.services)
            ? (site.services as string[])
            : [],
          customInstructions,
          articleInstructions: voice?.articleInstructions ?? null,
          tone: voice?.tone ?? null,
          avoid: voice?.avoid ?? null,
          vocabulary: voice?.vocabulary ?? null,
          /**
           * jsonb columns are typed as unknown, so each is narrowed before
           * use. A malformed value degrades to an empty list rather than
           * reaching the prompt as "[object Object]".
           */
          usps: Array.isArray(voice?.usps) ? (voice.usps as string[]) : [],
          // Facts the site reader prefilled stay out until the customer changes them (lib/quality/voice-prefill.ts).
          facts: ownerConfirmedFacts(voice?.facts, voice?.prefilled),
          socialLinks: Array.isArray(voice?.socialLinks)
            ? (voice.socialLinks as { platform: string; url: string }[])
            : [],
          backlink: kept
            ? { url: kept.url, anchor: kept.anchor }
            : pending
              ? { url: pending.targetUrl, anchor: pending.anchor }
              : null,

          /*
            Article settings, read straight off the website row. These are
            what the settings screen writes, so a change there reaches the
            next article without anything else having to know about it.
          */
          articleStyle: site.articleStyle,
          targetWordCount: length.targetWordCount,
          ...(length.wordRange ? { wordRange: length.wordRange } : {}),
          ...(lowerCost ? { lowerCost } : {}),
          internalLinkTarget: site.internalLinkTarget,
          tableOfContents: site.tableOfContents,
          authorPerspective: site.authorPerspective,
          mentionSimilarProducts: site.mentionSimilarProducts,
          comparisonTable: site.comparisonTable,
          // 1-3 tables, chosen per article (client, 2026-10-13); seeded by the article, so stable.
          tableCount: tableCount(articleId, length.targetWordCount),
          faqSection: site.faqSection,
          // Article enhancements (migration 0102): all six, so part E's blocks read theirs from the brief too.
          articleTldr: site.articleTldr,
          articleGraphic: site.articleGraphic,
          articleMap: site.articleMap,
          articleContactCard: site.articleContactCard,
          articleSources: site.articleSources,
          articleRecommended: site.articleRecommended,
          imageStyle: site.imageStyle,
          imageBrief: site.imageBrief,
          imageInstructions: site.imageInstructions,
        } satisfies ArticleBrief,
        /** Pictures inside the article, besides the cover (0-3). */
        bodyImages: lowerCost ? lowerCostBodyPictures(bodyImageCount(site.bodyImages), free) : bodyImageCount(site.bodyImages),
        /** "library": pictures from the site's own media library, not made (lib/sites/pictures.ts). */
        pictureSource: site.pictureSource === "library" ? ("library" as const) : ("generate" as const),
        placementId: pending?.placementId ?? null,
        carriedLinks: carried,
        ...(guarded
          ? { ownWords: ownWordsOnPage(sheet.facts, site.articleBanner), rewrite: rewriting?.context ?? null, base: rewriting?.base ?? revisionBaseOf(article) }
          : {}),
        ...(batched ? { batched: true as const } : {}),
      };
    });
    // A run that built its brief before this existed has none.
    const carried = withHandMadeLinks(brief.carriedLinks ?? [], brief.rewrite?.edits.links ?? []);
    // The article's own pictures come back (keepFromCurrent): only the missing ones are made.
    const bodyImages = picturesToMake(brief.rewrite, brief.bodyImages);
    // On the "Safer articles" switch (lib/articles/guarded-run.ts); a run that built its brief before that existed is not.
    const guarded = brief.brief.guarded === true;
    // What a step could not do, counted for Admin (lib/pipeline-events.ts). Called only inside steps.
    const runKey = generationRunOf({ reservations }) ?? `article-generate:${event.id ?? articleId}`;
    if (brief.batched === true) batchRun = articleBatchRun({ articleId, runKey, reservations });
    const record = runEvents({ key: runKey, articleId, websiteId: brief.websiteId });
    // A step that is about to wait did not fail, so nothing is counted for it.
    const note: typeof record = async (...args) => {
      if (!pausedHere()) await record(...args);
    };
    /*
      On the same switch, work an article can do without is left out when a
      Free website's month has no room for it, so what is left pays for the
      article's own steps and checks (lib/articles/article-budget-server.ts).
      No limit changes. Asked only inside steps.
    */
    const affords = async (work: OptionalWork) => !guarded || (await optionalWorkAllowed({ websiteId: brief.websiteId, articleId, runKey, work, lowerCost: brief.brief.lowerCost }));
    // Named on "Lower-cost articles" only; otherwise the image model chooses, as before.
    const pictureQuality = brief.brief.lowerCost ? { quality: LOWER_COST_IMAGE_QUALITY } : {};

    /*
      Every paid call below pays through this, within the reservations the run
      was admitted under, with entitlement asked at the moment of each call;
      the article's slot is used up only when save-article delivers it
      (lib/articles/spending.ts). Built from values, so a replay builds the same.
    */
    const spending = articleSpending(brief.websiteId, reservations);

    const meter = articleMeter((usage) => track(organizationId, usage), { websiteId: brief.websiteId, articleId, runId: event.id ?? null, guarded });
    // Memoized before paid steps: one run keeps its rollout decision on retry.
    const mode = await step.run("research-policy", async () => researchMode(brief.websiteId));
    const searchPlan = await step.run("research-search-plan", async () => {
      if (mode === "off") return null;
      await db.update(articles).set({ generationStep: "research", updatedAt: new Date() }).where(eq(articles.id, articleId));
      await spending.requireEntitled();
      try {
        return await spending.withinLimits(() => planResearchSearch(brief.brief, meter));
      } catch {
        logger.warn({ articleId, step: "research-search-plan" }, "Research planning unavailable; using the original query");
        await note("research", "search_plan_failed");
        return null;
      }
    });
    // A run that took this step before the switch existed stored the sources alone (readFoundSources).
    const found = readFoundSources(await step.run("research-sources", async (): Promise<ResearchSource[] | FoundSources> => {
      if (mode === "off") return [];
      await db.update(articles).set({ generationStep: "research", updatedAt: new Date() }).where(eq(articles.id, articleId));
      await spending.requireEntitled();
      // Why a page was not used, counted inside the step: a replay keeps only what it returns.
      const tally = researchTally();
      let sources: ResearchSource[] = [];
      try {
        sources = await collectResearchSources(brief.brief, costUsd =>
          track(organizationId, {
            kind: "seo_api", provider: "dataforseo", websiteId: brief.websiteId, costUsd,
            metadata: { purpose: "article_research_search", articleId, costBasis: costUsd === undefined ? "unknown" : "provider_reported" },
          }), tally.onSource, {
          onExcluded: tally.onExcluded,
          primaryQuery: searchPlan?.primaryQuery,
          primaryDomain: searchPlan?.primaryDomain,
          primaryPath: searchPlan?.primaryPath,
          supportingQuery: searchPlan?.supportingQuery,
          rank: candidates => spending.withinLimits(() => rankResearchSources(brief.brief, candidates, meter, tally.onExcluded)),
          // Each search rechecks entitlement and records spend independently.
          search: (...args) => spending.withinLimits(() => articleSearch(...args)),
        });
      } catch {
        logger.warn({ articleId, step: "research-sources" }, "Research unavailable; article will require review");
        await note("research", "sources_failed");
      }
      return guarded ? { sources, diagnostics: tally.result(sources.length), excluded: tally.excluded() } : sources;
    }));
    const { sources } = found;
    const research = await step.run("research-brief", async (): Promise<ResearchBrief | null> => {
      if (mode === "off") return null;
      await spending.requireEntitled();
      let result: ResearchBrief;
      const late: ExcludedSeller[] = [];
      try {
        result = await spending.withinLimits(() => synthesizeResearch(brief.brief, sources, mode, meter, (seller) => late.push(seller)));
      } catch {
        result = { version: 1, mode, status: "unavailable", question: brief.brief.title,
          intent: brief.brief.intent ?? "informational", businessAngle: "", subquestions: [], claims: [],
          sources, checkedAt: new Date().toISOString(), warnings: ["Research could not be completed. Check the facts before publishing."] };
      }
      if (guarded) result = { ...result, excludedSellers: [...found.excluded, ...late], ...(found.diagnostics ? { diagnostics: found.diagnostics } : {}) };
      if (result.status !== "ready") await note("research", `research_${result.status}`, "warning", { sources: sources.length, sellersExcluded: found.excluded.length + late.length });
      await db.update(articles).set({ research: result, researchReviewRequired: true, researchApprovedHash: null,
        researchApprovedAt: null, researchApprovedBy: null, generationStep: "outline", updatedAt: new Date() })
        .where(eq(articles.id, articleId));
      return result;
    });
    /**
     * The format the reader expects, read from Google's top results for the
     * keyword (lib/articles/format.ts): "wishes for a son-in-law" ranks
     * collections of wishes, so the article must be one (review of
     * 2026-11-27). One search - cached for three days and often already
     * paid for by research - and one Haiku call, both metered. Anything that
     * fails leaves the format unknown and the article is written as before.
     *
     * Entitlement is checked before each call, and nothing the run reserved is
     * held or used up here (outsideLimits): a fraction of a cent, kept out of
     * even RepGet's own daily limits. The customer's article slot is used up
     * only when the article is saved (lib/articles/spending.ts).
     */
    const formatPlan = await step.run("article-format", async () => {
      const startedAt = Date.now();
      try {
        await spending.requireEntitled();
        const market = isDataForSeoConfigured() ? formatSearchMarket(brief.brief.country, brief.brief.language, { guarded }) : null;
        let results: SerpResult[] = [];
        if (market) {
          try {
            const found = await spending.outsideLimits(() => articleSearch(brief.brief.targetKeyword, market.location, market.language, costUsd =>
              track(organizationId, {
                kind: "seo_api", provider: "dataforseo", websiteId: brief.websiteId, costUsd,
                metadata: { purpose: "article_format_search", articleId, costBasis: costUsd === undefined ? "unknown" : "provider_reported" },
              // Titles are all the format reads: Google's redirect links stay unresolved, the search stays fast.
              }), { resolveGoto: false }));
            results = found.items;
          } catch {
            logger.warn({ articleId, step: "article-format" }, "Search results for the format unavailable; judging from the keyword");
          }
        }
        const plan = formatWithin(await spending.outsideLimits(() => classifyArticleFormat(brief.brief, results, meter)), Boolean(brief.brief.wordRange));
        logger.info({ step: "article-format", articleId, format: plan.format, minItems: plan.minItems, basis: plan.basis, results: plan.results, durationMs: Date.now() - startedAt }, "Article format chosen");
        // Results of another country, where Google has none of the business's own: the plan says so to the writer.
        return market?.substitute && plan.basis === "serp" ? { ...plan, substituteMarket: market.location } : plan;
      } catch (error) {
        if (error instanceof NonRetriableError) throw error;
        logger.warn({ articleId, step: "article-format", reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" }, "Article format could not be chosen; writing without one");
        await note("writing", "format_not_chosen");
        return guarded ? formatWithin(fallbackFormat(brief.brief), Boolean(brief.brief.wordRange)) : null;
      }
    });
    /*
      The site's own voice (lib/articles/site-voice.ts), on the quality switch
      only: a few excerpts of posts the business wrote itself, read from its
      own pages - at most five, never paid, never failing the article.
      Memoized, so a retry does not read them again.
    */
    const styleExamples = await step.run("site-voice", async () => {
      if (!brief.qualityV2 && !guarded) return [];
      const examples = await siteVoiceExamples(brief.websiteId);
      logger.info({ step: "site-voice", articleId, examples: examples.length }, "Site voice examples read");
      return examples;
    });
    /*
      The website's own pages, verified, for the body writer to link where
      they help the reader (lib/articles/site-pages.ts) - both pipelines,
      quality switch on or off. Read from the cache the website analysis
      filled; a website analysed before that existed has its pages
      discovered here once, within the same bounds. Never paid, never failing
      the article, memoized. Every link is verified again after writing.
    */
    const sitePages = await step.run("site-pages", async () => {
      if (!((brief.brief.internalLinkTarget ?? 0) > 0)) return [];
      try {
        const [own] = await db
          .select({ id: websites.id, url: websites.url, domain: websites.domain, sitemapUrl: websites.sitemapUrl })
          .from(websites)
          .where(eq(websites.id, brief.websiteId))
          .limit(1);
        if (!own) return [];
        const [current] = await db.select({ publishedUrl: articles.publishedUrl }).from(articles).where(eq(articles.id, articleId)).limit(1);
        const found = await pagesForWriter(own, {
          subject: `${brief.brief.title} ${brief.brief.targetKeyword ?? ""}`,
          excludeUrls: current?.publishedUrl ? [current.publishedUrl] : [],
          discover: true,
          ...(guarded ? { topical: true } : {}),
        });
        logger.info({ step: "site-pages", articleId, websiteId: brief.websiteId, pages: found.length }, "Website pages for the writer");
        return found;
      } catch (error) {
        logger.warn({ step: "site-pages", articleId, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" }, "Website pages unavailable; writing without them");
        await note("links", "site_pages_unavailable");
        return [];
      }
    });
    /*
      What the business itself sells on this subject, read from its own pages
      (lib/quality/offers.ts): names, quantities and prices in their words.
      Only on the "Safer articles" switch; never paid, never failing.
    */
    const own = guarded
      ? await step.run("own-offers", async () => {
          const [site] = await db.select({ id: websites.id, url: websites.url, domain: websites.domain }).from(websites).where(eq(websites.id, brief.websiteId)).limit(1);
          if (!site) return null;
          const result = await offersForTopic({
            website: site, language: brief.brief.language, sheet: await businessFactsFor(brief.websiteId).catch(() => EMPTY_SHEET),
            topic: { title: brief.brief.title, targetKeyword: brief.brief.targetKeyword, relatedKeywords: brief.brief.relatedKeywords },
          });
          logger.info({ step: "own-offers", articleId, offers: result.offers.length, pages: result.pages.length, outcome: result.outcome }, "The business's own offers read");
          if (result.outcome !== "found") await note("writing", `own_offers_${result.outcome}`, "info");
          return result;
        })
      : null;
    // The offers' pages first: the writer is shown the first few. None where the website wants no links of its own.
    const writerPages = own && (brief.brief.internalLinkTarget ?? 0) > 0
      ? [...own.pages, ...sitePages].filter((page, index, all) => all.findIndex((other) => other.url === page.url) === index)
      : sitePages;
    const writingBrief: ArticleBrief = {
      ...brief.brief, research, intent: brief.brief.intent ?? research?.intent ?? null, format: formatPlan,
      ...(styleExamples.length ? { styleExamples } : {}),
      ...(writerPages.length ? { sitePages: writerPages } : {}),
      ...(brief.rewrite ? { rewrite: brief.rewrite } : {}),
      ...(guarded
        ? {
            offers: own?.offers ?? [],
            voice: voicePlanFor({
              authorPerspective: brief.brief.authorPerspective, examples: styleExamples, language: brief.brief.language,
              brandName: brief.brief.brandName, about: [brief.brief.description],
            }),
          }
        : {}),
    };
    // What the draft and the finished article are compared with; null off the switch (lib/articles/guarded-run.ts).
    const basis = assessmentBasis(writingBrief, { carriedUrls: carried.map((link) => link.url), excludedSellers: research?.excludedSellers ?? found.excluded, own: brief.ownWords });
    const writerModels = {
      outline: articleTask("outline", writingBrief.research?.status === "ready", { qualityV2: brief.qualityV2, lowerCost: brief.brief.lowerCost }).model,
      body: articleTask("body", writingBrief.research?.status === "ready", { qualityV2: brief.qualityV2 }).model,
    };

    const outline = await step.run("write-outline", async () => {
      const startedAt = Date.now();
      const modelExperiment = articleModelExperiment();
      // Entitlement and allowance re-checked HERE, inside the paid step, so a
      // retry after cancellation cannot replay build-brief's cached answer.
      const result = await spending.withinLimits(() => generateOutline(writingBrief, meter));

      await db
        .update(articles)
        .set({ generationStep: "body", updatedAt: new Date() })
        .where(eq(articles.id, articleId));

      /**
       * Section count is the strongest early signal of article quality: the
       * prompt asks for four to seven, and an outline that comes back with two
       * produces a short article for a reason nothing later in the run
       * records. durationMs separates a slow model call from a slow step.
       */
      logger.info(
        {
          step: "write-outline",
          articleId,
          websiteId: brief.websiteId,
          sections: result.sections.length,
          metaDescriptionChars: result.metaDescription.length,
          model: writerModels.outline,
          durationMs: Date.now() - startedAt,
        },
        "Outline written",
      );

      return { ...result, modelExperiment };
    });

    const firstDraft = await step.run("write-body", async () => {
      const startedAt = Date.now();
      const modelExperiment = articleModelExperiment();
      const result = await spending.withinLimits(() => generateBody(writingBrief, outline, meter));

      /**
       * Length, not text. The body is the customer's content and never belongs
       * in a log; `wordCount` and `htmlBytes` answer the only operational
       * question — whether the model produced a full article or a stub — and
       * a word count far below the ~1,000 the prompt targets is the thing
       * worth noticing here rather than after publication.
       */
      logger.info(
        {
          step: "write-body",
          articleId,
          websiteId: brief.websiteId,
          wordCount: result.wordCount,
          htmlBytes: result.bodyHtml.length,
          slug: result.slug,
          sections: outline.sections.length,
          model: writerModels.body,
          durationMs: Date.now() - startedAt,
        },
        "Article body written",
      );

      return { ...result, modelExperiment };
    });

    /*
      Does the draft deliver its format? A quick check, then at most ONE
      correction, each its own memoized paid step - a retry never repeats a
      finished one, and a "no" never starts a loop. Before the evidence
      checks, so a researched article's corrected text is the one they check.
      A failed check or correction keeps the draft as written.
    */
    const formatReview = await step.run("check-format", async () => {
      if (!needsFormatCheck(formatPlan, firstDraft.bodyHtml)) return null;
      try {
        return await spending.withinLimits(() => checkArticleFormat(firstDraft.bodyHtml, writingBrief, formatPlan, meter));
      } catch (error) {
        if (error instanceof NonRetriableError) throw error;
        logger.warn({ articleId, step: "check-format" }, "Format check unavailable; keeping the draft");
        await note("checks", "format_check_failed");
        return null;
      }
    });
    const formatFix = await step.run("correct-format", async () => {
      if (!formatPlan || !formatReview || formatReview.delivers) return null;
      const modelExperiment = articleModelExperiment();
      try {
        const result = await spending.withinLimits(() => correctArticleFormat(firstDraft.bodyHtml, writingBrief, formatPlan, formatReview, meter));
        logger.info({ step: "correct-format", articleId, format: formatPlan.format, problems: formatReview.problems.length, wordsBefore: firstDraft.wordCount, wordsAfter: result.wordCount }, "Draft corrected to its format");
        return { ...result, modelExperiment };
      } catch (error) {
        if (error instanceof NonRetriableError) throw error;
        logger.warn({ articleId, step: "correct-format", format: formatPlan.format }, "Format correction could not finish; keeping the draft");
        return null;
      }
    });
    /*
      The correction is checked once more, by the same quick check. There is
      no second correction: a "no" here holds the article for a person
      (formatOutcome) instead of starting a loop. Its own memoized step.
    */
    const formatRecheck = await step.run("recheck-format", async () => {
      if (!formatPlan || !formatFix) return null;
      try {
        return await spending.withinLimits(() => checkArticleFormat(formatFix.bodyHtml, writingBrief, formatPlan, meter));
      } catch (error) {
        if (error instanceof NonRetriableError) throw error;
        logger.warn({ articleId, step: "recheck-format" }, "Corrected draft could not be re-checked; holding it for review");
        return null;
      }
    });
    const formatResult = formatOutcome(formatReview, Boolean(formatFix), formatRecheck);
    if (formatResult.held && formatPlan) {
      logger.warn({ articleId, step: "recheck-format", format: formatPlan.format, corrected: Boolean(formatFix),
        rechecked: Boolean(formatRecheck), problems: formatResult.problems.length }, "Draft still misses its format; held for review");
    }
    const formatted = formatFix
      ? { ...firstDraft, bodyHtml: formatFix.bodyHtml, wordCount: formatFix.wordCount, modelExperiment: firstDraft.modelExperiment || formatFix.modelExperiment }
      : firstDraft;
    /*
      Word limits (Free, and paid on "Lower-cost articles": lib/articles/article-length.ts): at most ONE
      correction, its own memoized paid step, before the evidence checks so
      they read the final text. The text is never cut: when the correction
      cannot finish, or comes no closer, the draft stays as it is.
    */
    const range = brief.brief.wordRange;
    const lengthFix = !range ? null : await step.run("correct-length", async () => {
      if (wordsOutside(formatted.wordCount, range) === 0) return null;
      const modelExperiment = articleModelExperiment();
      try {
        const result = await spending.withinLimits(() => correctArticleLength(formatted.bodyHtml, writingBrief, range, meter));
        logger.info({ step: "correct-length", articleId, wordsBefore: formatted.wordCount, wordsAfter: result.wordCount }, "Draft brought to its word limits");
        return { ...result, modelExperiment };
      } catch (error) {
        if (error instanceof NonRetriableError) throw error;
        logger.warn({ articleId, step: "correct-length", words: formatted.wordCount, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" }, "Length correction could not finish; keeping the draft");
        await note("writing", "length_correction_failed");
        return null;
      }
    });
    const draft = lengthFix
      ? { ...formatted, bodyHtml: lengthFix.bodyHtml, wordCount: lengthFix.wordCount, modelExperiment: formatted.modelExperiment || lengthFix.modelExperiment }
      : formatted;

    const checkedResearch = await step.run("check-evidence", async () => {
      if (!research) return null;
      /*
        Guarded, here and in the four steps below: withinLimits asks the same
        inside the try, so a limit reached now leaves the written article
        saved and held as unchecked, instead of failing the run and losing it.
      */
      if (!guarded) await spending.requireEntitled();
      try {
        const quality = await spending.withinLimits(() => checkDraft(draft.bodyHtml, writingBrief, research, basis, meter));
        return { ...research, quality };
      } catch {
        await note("checks", "evidence_check_failed");
        return { ...research, quality: { checked: false, issues: ["The evidence check could not finish. Review before publishing."] } };
      }
    });

    // Separately memoized paid steps: a later retry cannot repeat a completed
    // correction. At most two edits, each independently checked; never an
    // unbounded loop until "pass". A failed call or check keeps the review hold.
    const correction = await step.run("correct-evidence", async () => {
      if (!checkedResearch || !needsEvidenceCorrection(draft.bodyHtml, checkedResearch, { guarded })) return null;
      const modelExperiment = articleModelExperiment();
      if (!guarded) await spending.requireEntitled();
      try {
        const result = await spending.withinLimits(() => correctResearchDraft(draft.bodyHtml, writingBrief, checkedResearch, meter));
        return { result, modelExperiment, audit: {
          attempted: true as const, applied: true, initialIssues: checkedResearch.quality!.issues,
        } };
      } catch {
        return { result: null, modelExperiment, audit: {
          attempted: true as const, applied: false, initialIssues: checkedResearch.quality!.issues,
          failure: "Automatic correction could not finish. Review the original draft.",
        } };
      }
    });
    const firstRevision = { ...draft, ...correction?.result,
      modelExperiment: draft.modelExperiment || Boolean(correction?.modelExperiment) };
    const firstReview = await step.run("recheck-evidence", async () => {
      if (!checkedResearch || !correction) return checkedResearch;
      const correctedResearch = { ...checkedResearch, correction: correction.audit };
      if (!correction.result) return correctedResearch;
      if (!guarded) await spending.requireEntitled();
      try {
        const quality = await spending.withinLimits(() => checkDraft(firstRevision.bodyHtml, writingBrief, research!, basis, meter));
        return { ...correctedResearch, quality };
      } catch {
        return { ...correctedResearch, quality: { checked: false,
          issues: ["The corrected draft could not be checked. Review before publishing."] } };
      }
    });

    // The independent recheck can find a problem missed by the first check.
    // Give those concrete findings one final edit, without retrying a failure.
    const followUp = await step.run("correct-remaining-evidence", async () => {
      if (!correction?.result || !firstReview || !needsEvidenceCorrection(firstRevision.bodyHtml, firstReview, { guarded })) return null;
      // Left out: the findings stay, and hold the article.
      if (!(await affords("second_correction"))) return null;
      const modelExperiment = articleModelExperiment();
      if (!guarded) await spending.requireEntitled();
      try {
        const result = await spending.withinLimits(() => correctResearchDraft(firstRevision.bodyHtml, writingBrief, firstReview, meter));
        return { result, modelExperiment, audit: { applied: true, issues: firstReview.quality!.issues } };
      } catch {
        return { result: null, modelExperiment, audit: { applied: false, issues: firstReview.quality!.issues,
          failure: "The final automatic correction could not finish. Review the saved draft." } };
      }
    });
    const written = { ...firstRevision, ...followUp?.result,
      modelExperiment: firstRevision.modelExperiment || Boolean(followUp?.modelExperiment) };
    const reviewedResearch = await step.run("check-final-evidence", async () => {
      if (!firstReview || !followUp) return firstReview;
      const correctedResearch = { ...firstReview, correction: { ...correction!.audit, followUp: followUp.audit } };
      if (!followUp.result) return correctedResearch;
      if (!guarded) await spending.requireEntitled();
      try {
        const quality = await spending.withinLimits(() => checkDraft(written.bodyHtml, writingBrief, research!, basis, meter));
        return { ...correctedResearch, quality };
      } catch {
        return { ...correctedResearch, quality: { checked: false,
          issues: ["The final corrected draft could not be checked. Review before publishing."] } };
      }
    });

    /**
     * The header image: one that matches what the article is about, saved
     * with the article so it shows in the preview and goes out with it.
     *
     * The subject comes from the article itself - describeArticleScene reads
     * the title, headings and opening and describes one photograph - because
     * the client asked for an image that matches the content, and a prompt
     * built from the title alone matched the headline's words at best.
     *
     * SAVED HERE, and published as-is by every path: the WordPress plugin
     * sets it as the featured image, and a direct CMS upload uses these same
     * bytes. It used to be generated, logged and thrown away, so plugin posts
     * had no image and direct publishes paid for a second, different one.
     *
     * An article that already has an image keeps it: a rewrite must not
     * replace a picture the customer chose or uploaded. A failure never fails
     * the article - the writing is what they paid for.
     */
    /**
     * Pictures from the website's own media library, when its settings say so
     * (client, 2026-10-20, Image Studio: "it should get from our images and
     * not generating new one"): the cover and the sections' pictures chosen
     * from the library the site inventory read (lib/sites/pictures.ts). Null
     * for "generate", or when the library has nothing usable - then the cover
     * is made as before, and the sections get none.
     */
    const library = await step.run("choose-library-pictures", async () => {
      if (brief.pictureSource !== "library") return null;
      const slots = imageSlots(written.bodyHtml, bodyImages, { faq: Boolean(brief.brief.faqSection) });
      try {
        // Paid like every other call: entitled, and within the limits.
        const chosen = await spending.withinLimits(() => chooseLibraryPictures(
          {
            websiteId: brief.websiteId,
            title: brief.brief.title,
            keyword: brief.brief.targetKeyword ?? null,
            language: brief.brief.language ?? "English",
            sections: slots.map((slot) => ({ h2: slot.h2, heading: slot.heading, text: slot.text })),
            // Pictures earlier articles of the website used are left out (lib/sites/pictures.ts); this one's own are not "earlier".
            articleId,
            ...(guarded ? { guarded } : {}),
          },
          meter,
        ));
        logger.info(
          { step: "choose-library-pictures", articleId, websiteId: brief.websiteId, cover: Boolean(chosen?.cover), sections: chosen?.sections.length ?? 0, wanted: slots.length },
          chosen ? "Pictures chosen from the site's library" : "The site's library has no usable pictures - a cover will be made",
        );
        return chosen;
      } catch (error) {
        logger.warn(
          { step: "choose-library-pictures", articleId, websiteId: brief.websiteId, reason: error instanceof Error ? error.message : "unknown" },
          "Pictures could not be chosen from the site's library - a cover will be made",
        );
        return null;
      }
    });

    const image = await step.run("generate-image", async () => {
      const [current] = await db
        .select({ imageUrl: articles.imageUrl, imageAlt: articles.imageAlt })
        .from(articles)
        .where(eq(articles.id, articleId))
        .limit(1);
      if (current?.imageUrl) {
        logger.info(
          { step: "generate-image", articleId, websiteId: brief.websiteId },
          "Article already has an image - keeping it",
        );
        return { url: current.imageUrl, alt: current.imageAlt ?? brief.brief.title, scene: null };
      }
      // The site's own photograph: nothing to make or store.
      if (library?.cover) {
        return { url: library.cover.url, alt: cleanDashes(library.cover.alt, { language: brief.brief.language }), scene: null };
      }

      if (!isImageGenerationConfigured() || !isImageStorageConfigured()) {
        /*
          Not an error: the article is written either way. Logged because an
          article arriving without a header image looks like a bug from the
          outside, and "not configured" is the answer.
        */
        logger.warn(
          {
            step: "generate-image",
            articleId,
            websiteId: brief.websiteId,
            generation: isImageGenerationConfigured(),
            storage: isImageStorageConfigured(),
          },
          "Image generation or storage not configured - article will have no header image",
        );
        return null;
      }

      const startedAt = Date.now();
      try {
        // Both calls are paid; a cancellation between them stops the second.
        // Quality switch only: a cover set where the business is, in its colour (lib/images/generate.ts CoverLocal). Off: today's prompts.
        const local = brief.qualityV2 ? await coverLocalFor(brief.websiteId).catch(() => null) : null;
        const scene = await spending.withinLimits(
          () =>
            describeArticleScene({
              title: brief.brief.title,
              targetKeyword: brief.brief.targetKeyword,
              industry: brief.brief.industry,
              country: brief.brief.country,
              bodyHtml: written.bodyHtml,
              ...(local?.place ? { place: local.place } : {}),
              ...(guarded ? { guarded, language: brief.brief.language } : {}),
              ...(brief.brief.lowerCost ? { lowerCost: true } : {}),
            }, meter),
        );

        const generated = await spending.withinLimits(
          () =>
            generateArticleImage(brief.brief.title, brief.brief.industry, null, {
              style: brief.brief.imageStyle,
              brief: brief.brief.imageBrief,
              instructions: brief.brief.imageInstructions,
              scene: scene?.scene,
              alt: scene?.alt,
              ...(local ? { local } : {}),
              ...(guarded ? { guarded } : {}),
              ...pictureQuality,
            }),
        );

        // Recorded before it is stored: it is paid for even when the storage refuses it.
        await track(organizationId, {
          kind: "image",
          websiteId: brief.websiteId,
          provider: generated.provider ?? "image",
          costUsd: generated.costUsd,
          metadata: { purpose: "article_header", articleId, runId: event.id ?? null },
        });

        const url = await storeArticleImage(
          brief.websiteId,
          articleId,
          generated.data,
          generated.contentType,
        );

        logger.info(
          {
            step: "generate-image",
            articleId,
            websiteId: brief.websiteId,
            matchedToContent: Boolean(scene),
            imageBytes: generated.data.length,
            costUsd: generated.costUsd,
            durationMs: Date.now() - startedAt,
          },
          "Header image generated and saved",
        );

        return { url, alt: cleanDashes(generated.alt, { language: brief.brief.language }), scene: scene?.scene ?? null };
      } catch (error) {
        /*
          The swallow is the point of this log. The catch is deliberate - an
          image failure must not lose the writing - but it means a provider
          outage, an expired key or a content refusal all end as a silent
          null that nothing else in the run explains.
        */
        logger.warn(
          {
            step: "generate-image",
            articleId,
            websiteId: brief.websiteId,
            reason: error instanceof Error ? error.message : "unknown",
            durationMs: Date.now() - startedAt,
          },
          "Header image failed - continuing without one",
        );
        await note("media", "cover_failed");
        return null;
      }
    });

    /**
     * Pictures INSIDE the article, besides the cover (client, 2026-10-13:
     * "3 more images for the article and not just the hero image"): up to the
     * website's bodyImages, each showing what its section is about, spread
     * through the text (lib/articles/body-images.ts).
     *
     * One call describes them all, so they differ from each other and from the
     * cover; then each picture is its own step, so a retry does not pay for
     * the ones already made. Like the cover, a failure never fails the article:
     * that picture is left out and the writing goes on.
     */
    const bodyPlan = await step.run("describe-body-images", async () => {
      if (bodyImages === 0) return null;
      // From the site's library, or none: in "library" mode no picture is made for a section.
      if (brief.pictureSource === "library") return null;
      if (!isImageGenerationConfigured() || !isImageStorageConfigured()) return null;
      const slots = imageSlots(written.bodyHtml, bodyImages, { faq: Boolean(brief.brief.faqSection) });
      if (slots.length === 0 || !(await affords("body_pictures"))) return null;
      try {
        const scenes = await spending.withinLimits(
          () =>
            describeBodyScenes({
              title: brief.brief.title,
              targetKeyword: brief.brief.targetKeyword,
              industry: brief.brief.industry,
              country: brief.brief.country,
              coverScene: image?.scene ?? null,
              ...(guarded ? { guarded, language: brief.brief.language } : {}),
              ...(brief.brief.lowerCost ? { lowerCost: true } : {}),
              sections: slots.map((slot) => ({ heading: slot.heading, text: slot.text })),
            }, meter),
        );
        const planned = slots.flatMap((slot, i) => (scenes?.[i] ? [{ h2: slot.h2, scene: scenes[i].scene, alt: scenes[i].alt }] : []));
        logger.info(
          { step: "describe-body-images", articleId, websiteId: brief.websiteId, wanted: bodyImages, sections: slots.length, described: planned.length },
          "Body pictures planned",
        );
        return planned;
      } catch (error) {
        logger.warn(
          { step: "describe-body-images", articleId, websiteId: brief.websiteId, reason: error instanceof Error ? error.message : "unknown" },
          "Body pictures could not be planned - article continues without them",
        );
        return null;
      }
    });

    // The site's own photographs chosen for sections; one whose size the library does not give is left out (its frame would be guessed).
    const placedImages: PlacedImage[] = (library?.sections ?? []).flatMap((picture) =>
      picture.width && picture.height ? [{ h2: picture.h2, url: picture.url, alt: picture.alt, width: picture.width, height: picture.height }] : [],
    );
    for (const [n, planned] of (bodyPlan ?? []).entries()) {
      const placed = await step.run(`body-image-${n + 1}`, async (): Promise<PlacedImage | null> => {
        const startedAt = Date.now();
        try {
          if (!(await affords("body_picture"))) return null;
          const generated = await spending.withinLimits(
            () =>
              generateArticleImage(brief.brief.title, brief.brief.industry, null, {
                style: brief.brief.imageStyle,
                brief: brief.brief.imageBrief,
                instructions: brief.brief.imageInstructions,
                scene: planned.scene,
                alt: planned.alt,
                ...(guarded ? { guarded } : {}),
                ...pictureQuality,
              }),
          );
          await track(organizationId, {
            kind: "image",
            websiteId: brief.websiteId,
            provider: generated.provider ?? "image",
            costUsd: generated.costUsd,
            metadata: { purpose: "article_body_image", articleId, runId: event.id ?? null },
          });
          const url = await storeArticleImage(brief.websiteId, articleId, generated.data, generated.contentType);
          logger.info(
            { step: `body-image-${n + 1}`, articleId, websiteId: brief.websiteId, imageBytes: generated.data.length, costUsd: generated.costUsd, durationMs: Date.now() - startedAt },
            "Body picture generated and saved",
          );
          return { h2: planned.h2, url, alt: generated.alt, width: generated.width, height: generated.height };
        } catch (error) {
          logger.warn(
            { step: `body-image-${n + 1}`, articleId, websiteId: brief.websiteId, reason: error instanceof Error ? error.message : "unknown", durationMs: Date.now() - startedAt },
            "Body picture failed - continuing without it",
          );
          return null;
        }
      });
      if (placed) placedImages.push(placed);
    }
    // Pure, so it is the same on every replay of the steps above.
    const bodyHtml =
      placedImages.length > 0
        ? placeBodyImages(written.bodyHtml, placedImages.map((picture) => ({ ...picture, alt: cleanDashes(picture.alt, { language: brief.brief.language }) })))
        : written.bodyHtml;

    /*
      The "Recommended" list (Article Settings; lib/articles/recommended.ts):
      the website's own related published articles, at the addresses they
      live at now. Its own memoized step, so a retry does not check the
      addresses again; a failure leaves the list out, never the article.
    */
    const recommended = await step.run("recommended-articles", async () => {
      if (!brief.brief.articleRecommended) return [];
      try {
        const links = await recommendedArticles({ websiteId: brief.websiteId, articleId, subject: `${brief.brief.title} ${brief.brief.targetKeyword}` });
        logger.info({ step: "recommended-articles", articleId, websiteId: brief.websiteId, found: links.length }, "Recommended articles chosen");
        return links;
      } catch (error) {
        logger.warn({ step: "recommended-articles", articleId, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" }, "Recommended articles unavailable; none listed");
        return [];
      }
    });

    /**
     * Internal links are decided here: asked to link without addresses, a
     * model invents "#" placeholders and paths the site never had. The writer
     * may only use the verified pages it was given (step "site-pages"); this
     * removes any link to the site it could not verify, then adds up to the
     * website's internalLinkTarget links: the home page on the business's
     * name, then pages verified to exist - relevant ones first, then the
     * pages useful in any article (lib/articles/internal-links.ts). Nothing
     * verified: no link, and the words stay as plain text.
     *
     * If checking itself fails, every unverified internal link is removed
     * instead - a failure can drop a link, never publish an invented one.
     */
    const linkedHtml = await step.run("add-internal-links", async () => {
      let html: string;
      let linked: unknown[];
      /*
        The contents list first, built from the real headings with unique ids
        (lib/articles/toc.ts), so the link checks below see - and keep - only
        section links that resolve. Before it, the writer's TL;DR is tidied
        (lib/articles/article-blocks.ts), so the list goes after it.
      */
      const structured = applyTableOfContents(applyTldr(bodyHtml, { enabled: Boolean(brief.brief.articleTldr), language: brief.brief.language }), {
        enabled: brief.brief.tableOfContents,
        language: brief.brief.language,
      });
      try {
        const result = await linkGeneratedArticle({
          websiteId: brief.websiteId,
          articleId,
          title: brief.brief.title,
          targetKeyword: brief.brief.targetKeyword ?? null,
          html: structured,
          internalLinkTarget: brief.brief.internalLinkTarget ?? 0,
          backlinkUrl: brief.brief.backlink?.url ?? null,
          // No links to other websites but these (lib/articles/outside-links.ts).
          socialUrls: brief.brief.socialLinks.map((link) => link.url),
          // The business's own offer pages first, on words of the article's language.
          ...(guarded ? { preferUrls: (own?.offers ?? []).flatMap((offer) => offer.url ?? []), language: brief.brief.language, shop: true } : {}),
        });
        html = result.html;
        linked = result.inserted;
        const summary = summarize(result.findings, result.inserted.length);
        if (summary.unwrapped + summary.trimmed + summary.replaced > 0) {
          logger.info(
            { step: "add-internal-links", articleId, websiteId: brief.websiteId, ...summary },
            "Unverified links removed from the written article",
          );
        }
      } catch (error) {
        const [site] = await db
          .select({ url: websites.url, domain: websites.domain })
          .from(websites)
          .where(eq(websites.id, brief.websiteId))
          .limit(1);
        html = site
          ? stripUnverifiedLinks(structured, site, brief.brief.backlink?.url, [...brief.brief.socialLinks, ...carried].map((link) => link.url))
          : structured;
        linked = [];
        logger.warn(
          {
            step: "add-internal-links",
            articleId,
            websiteId: brief.websiteId,
            reason: error instanceof Error ? error.message : "unknown",
          },
          "Link checking failed - unverified internal links removed, none added",
        );
        await note("links", "link_check_failed");
      }

      /*
        THE END BLOCKS, after the FAQ (lib/articles/article-blocks.ts):
        appendEndBlocks puts them in their fixed order - contact card, Sources,
        Recommended - and the "Powered by RepGet" line follows at delivery.
        After the links pass, which would unwrap the Sources links
        (outside-links.ts). Sources: only research sources the text names.
        PART E: the contact card joins this list as { kind: "contactCard", html }.
      */
      const endBlocks = [
        brief.brief.articleSources ? sourcesBlock(citedSources(written.bodyHtml, reviewedResearch ?? research, basis ? { seller: basis.seller, excluded: basis.excludedSellers } : {}), brief.brief.language) : null,
        brief.brief.articleRecommended ? recommendedBlock(recommended, brief.brief.language) : null,
      ];
      if (endBlocks.some(Boolean)) {
        const [own] = await db.select({ url: websites.url, domain: websites.domain }).from(websites).where(eq(websites.id, brief.websiteId)).limit(1);
        html = appendEndBlocks(html, endBlocks, { siteHosts: own ? siteScope(own).hosts : undefined });
        logger.info({ step: "add-internal-links", articleId, endBlocks: endBlocks.filter(Boolean).map((block) => block!.kind) }, "End blocks added");
      }

      /*
        Zero links is a legitimate outcome on a site with nothing else crawled
        yet, but it is also what a broken link-target query looks like. Warning
        on it makes the two distinguishable instead of both being silence.
      */
      if (linked.length === 0) {
        logger.warn(
          {
            step: "add-internal-links",
            articleId,
            websiteId: brief.websiteId,
            linksAdded: 0,
          },
          "No internal links added - no verified, relevant page on the site to link to",
        );
      } else {
        logger.info(
          {
            step: "add-internal-links",
            articleId,
            websiteId: brief.websiteId,
            linksAdded: linked.length,
            htmlBytes: html.length,
          },
          "Internal links added",
        );
      }

      return { html, count: linked.length };
    });

    /*
      BACKLINK MATCHING V2 (Admin -> Partner Network -> "Backlink matching v2",
      off by default; lib/backlinks/v2/exchange.ts placeAutomaticLinkV2): when
      the article was asked to carry a partner link and the model left it out,
      the link is placed in the most relevant paragraph, on varied words. Its
      own memoised step, after every link pass (which would otherwise unwrap
      it) and before the blocks and banners, so the saved article has it.
      Switched off, with no fitting paragraph, or on any failure, the article
      is unchanged and the placement stays pending for the next article, as
      before. Only the placed HTML is returned, so a replay reapplies it.
    */
    let partnerLinkPlaced = false;
    if (brief.placementId && brief.brief.backlink) {
      const placementId = brief.placementId;
      const targetUrl = brief.brief.backlink.url;
      const partner = await step.run("place-partner-link", async () => {
        try {
          const result = await placeAutomaticLinkV2({ html: linkedHtml.html, placementId, targetUrl, hostWebsiteId: brief.websiteId });
          return result.placed ? { html: result.html } : null;
        } catch (error) {
          logger.warn(
            { step: "place-partner-link", articleId, websiteId: brief.websiteId, placementId, reason: error instanceof Error ? error.message : "unknown" },
            "Partner link could not be placed - placement stays pending",
          );
          return null;
        }
      });
      if (partner) {
        linkedHtml.html = partner.html;
        partnerLinkPlaced = true;
        logger.info({ step: "place-partner-link", articleId, websiteId: brief.websiteId, placementId }, "Partner link placed by backlink matching v2");
      }
    }

    /*
      A rewrite whose new text left out a partner link the article carried
      gets it back here, after every link pass, like the step above
      (lib/backlinks/rewrite-links.ts). A failure leaves the text as it is.
    */
    if (carried.some((link) => link.inText)) {
      const restored = await step.run("keep-partner-links", async () => {
        try {
          return await restoreCarriedLinks({ html: linkedHtml.html, links: carried, hostWebsiteId: brief.websiteId });
        } catch (error) {
          logger.warn(
            { step: "keep-partner-links", articleId, websiteId: brief.websiteId, reason: error instanceof Error ? error.message : "unknown" },
            "The article's partner links could not be checked after the rewrite",
          );
          return null;
        }
      });
      if (restored) {
        linkedHtml.html = restored.html;
        if (restored.restored + restored.missing > 0) {
          logger.info(
            { step: "keep-partner-links", articleId, websiteId: brief.websiteId, restored: restored.restored, missing: restored.missing },
            "Partner links the rewrite left out were put back",
          );
        }
      }
    }

    /**
     * Quality v2, part E: the visual blocks from Daniel's benchmark article
     * (lib/articles/blocks) - the branded graphic, the map card and the
     * contact card, each only with its Article Settings switch on AND the
     * data it needs. After the link checks on purpose: the map card's
     * "Get directions" link to Google Maps is the business's own address,
     * not a citation, and must not be unwrapped (lib/articles/outside-links.ts).
     * Part D's Sources and Recommended follow the contact card.
     * A failure here never fails the article: it goes out without the block.
     */
    const visualBlocks = await step.run("plan-visual-blocks", async () => {
      try {
        const settings = { graphic: brief.brief.articleGraphic === true, map: brief.brief.articleMap === true, contact: brief.brief.articleContactCard === true };
        if (settings.graphic && !(await affords("article_graphic"))) settings.graphic = false;
        if (!settings.graphic && !settings.map && !settings.contact) return null;
        const context = await blocksContext(brief.websiteId, settings);
        if (!context) return null;
        return await planArticleBlocks(
          context,
          { title: brief.brief.title, html: linkedHtml.html, faq: Boolean(brief.brief.faqSection) },
          {
            measure: meter,
            paid: spending.withinLimits,
            ...(basis ? { guarded, offers: basis.offers, seller: basis.seller, voice: basis.voice, excludedSellers: basis.excludedSellers, ownStatements: [...brief.brief.usps, ...brief.brief.facts] } : {}),
            ...(brief.brief.lowerCost ? { lowerCost: true } : {}),
          },
        );
      } catch (error) {
        logger.warn({ step: "plan-visual-blocks", articleId, websiteId: brief.websiteId, reason: error instanceof Error ? error.message : "unknown" }, "Visual blocks could not be planned - article continues without them");
        await note("media", "blocks_failed");
        return null;
      }
    });
    const blocksGraphic = visualBlocks?.graphic
      ? await step.run("make-article-graphic", async () => {
          if (!isImageStorageConfigured() || !visualBlocks.graphic) return null;
          try {
            return await makeArticleGraphic(
              { spec: visualBlocks.graphic.spec, brandColor: visualBlocks.brand.color, coverUrl: image?.url ?? null, logoUrl: visualBlocks.logoUrl },
              { store: (data, contentType, name) => storeArticleImage(brief.websiteId, articleId, data, contentType, name) },
            );
          } catch (error) {
            logger.warn({ step: "make-article-graphic", articleId, websiteId: brief.websiteId, reason: error instanceof Error ? error.message : "unknown" }, "Article graphic failed - continuing without it");
            return null;
          }
        })
      : null;
    // Pure, so it is the same on every replay of the steps above.
    const withBlocks = assembleVisualBlocks(linkedHtml.html, visualBlocks, blocksGraphic, { faq: Boolean(brief.brief.faqSection) });
    if (visualBlocks) {
      logger.info(
        { step: "plan-visual-blocks", articleId, websiteId: brief.websiteId, graphic: Boolean(blocksGraphic), map: Boolean(visualBlocks.map), contact: Boolean(visualBlocks.contact) },
        "Visual blocks added",
      );
    }

    /**
     * The header and footer banners (owner, 2026-12-02; lib/articles/blocks/
     * banner-html.ts): the business's own promo boxes, on by default, in every
     * new article - the first one included - on both quality paths. Built in
     * their own memoized step (one small model call for their words, skipped
     * when the customer set every text; the logo checked and copied), then
     * placed by a pure function: the header after the intro, before the first
     * section; the footer after the FAQ, before the contact card, Sources and
     * Recommended. After every link pass, so their button - the business's
     * own site - is never verified, counted or unwrapped as an article link.
     * A failure never fails the article: it goes out without them.
     */
    const banners = await step.run("write-banners", async () => {
      try {
        return await articleBanners(
          {
            websiteId: brief.websiteId,
            articleId,
            title: brief.brief.title,
            targetKeyword: brief.brief.targetKeyword ?? null,
            language: brief.brief.language ?? null,
            points: [...brief.brief.usps, ...brief.brief.facts],
            factsSheet: brief.qualityV2 || guarded,
            ...(basis ? { guarded, offers: basis.offers, seller: basis.seller, voice: basis.voice, excludedSellers: basis.excludedSellers } : {}),
            ...(brief.brief.lowerCost ? { lowerCost: true } : {}),
          },
          {
            measure: meter,
            paid: spending.withinLimits,
            // Not affordable: the banners keep their plain words (articleBanners takes a refused call for that).
            ...(guarded
              ? { paid: async <T,>(call: () => Promise<T>) => {
                  if (!(await affords("banner_words"))) throw new Error("No room left for the banners' words");
                  return spending.withinLimits(call);
                } }
              : {}),
            store: isImageStorageConfigured() ? (data, contentType, name) => storeArticleImage(brief.websiteId, articleId, data, contentType, name) : undefined,
          },
        );
      } catch (error) {
        logger.warn({ step: "write-banners", articleId, websiteId: brief.websiteId, reason: error instanceof Error ? error.message : "unknown" }, "Banners could not be made - article continues without them");
        await note("media", "banners_failed");
        return null;
      }
    });
    // Pure, so it is the same on every replay of the steps above.
    const articleHtml = banners ? placeBanners(withBlocks, banners, { siteHosts: new Set(banners.siteHosts) }) : withBlocks;
    if (banners) {
      logger.info({ step: "write-banners", articleId, websiteId: brief.websiteId, header: Boolean(banners.header), footer: Boolean(banners.footer) }, "Banners added");
    }

    const saved = await step.run("save-article", async () => {
      /*
        No check that the research sources are still linked: client articles
        name their sources in plain text and link no other website (Daniel,
        2026-11-26; lib/articles/outside-links.ts), so a stored article never
        links one. The evidence check itself is unchanged.
      */
      /*
        A draft that still misses its format after the one correction is held
        like one with evidence warnings (researchReviewRequired): no publishing
        path sends it, and the two-step flow does not call it checked, until a
        person approves the saved version. A researched article also carries
        the reason among its warnings, which its review panel shows.
      */
      const finalResearch = reviewedResearch && formatResult.held && formatPlan
        ? { ...reviewedResearch, warnings: [...reviewedResearch.warnings, formatHoldWarning(formatPlan, formatResult.problems)] }
        : reviewedResearch;
      /*
        What the format check found, kept with the text it describes so Admin
        can show it (lib/articles/format-record.ts, migration 0101). On the
        quality switch it also records the facts the writer was given and
        which of them the saved text states (an estimate from its words and
        figures), and the writer's models and style examples.
      */
      const siteFacts = brief.brief.siteFacts ?? [];
      const formatCheck = formatCheckRecord({
        plan: formatPlan,
        firstCheck: formatReview,
        corrected: Boolean(formatFix),
        recheck: formatRecheck,
        ...(brief.qualityV2
          ? {
              businessFacts: { given: siteFacts, mentioned: factsMentioned(linkedHtml.html, siteFacts) },
              writer: { qualityV2: true as const, outlineModel: writerModels.outline, bodyModel: writerModels.body, styleExamples: styleExamples.map((example) => example.url) },
            }
          : {}),
      });
      /*
        The managed Partner Network's review gate: a website accepting network
        links has every new draft held for the RepGet team, who place links
        and approve it before any publishing path may deliver it
        (lib/articles/review.ts). Decided now, from the website as it is
        today. A rewrite of an approved article is held again: it is new text.

        THE ARTICLE IS DELIVERED HERE: its text, status and first version
        commit in this transaction, and the customer can open it from then on.
        Its monthly slot is used up in the same transaction (owner, 5 Dec 2026:
        a slot is used only by a delivered article; lib/articles/spending.ts),
        after everything else, so a save that fails uses nothing - a deleted
        article fails the version insert. Held first: a slot given back
        meanwhile is re-taken, or the save refused when the month has filled.
      */
      await spending.holdSlots();
      /*
        On the "Safer articles" switch: the whole article as it is saved,
        banners and pictures included, compared by code with what the business
        states (lib/articles/final-check.ts). Anything but a clear result holds
        it for the team, also for a website outside the managed review.
      */
      // A rewrite: the pictures, HTML blocks, links and address the current article must not lose.
      const kept = brief.rewrite
        ? keepFromCurrent({
            context: brief.rewrite, next: { html: articleHtml, slug: written.slug, metaDescription: written.metaDescription },
            carriedUrls: carried.filter((link) => link.inText).map((link) => link.url), siteHosts: new Set(basis?.seller.ownHosts ?? []),
          })
        : null;
      const [named] = basis ? await db.select({ title: articles.title }).from(articles).where(eq(articles.id, articleId)).limit(1) : [];
      const final = {
        title: named?.title ?? brief.brief.title, slug: kept ? kept.slug : written.slug, metaDescription: kept ? kept.metaDescription : written.metaDescription,
        bodyHtml: kept?.html ?? articleHtml, imageUrl: image?.url ?? null, imageAlt: image?.alt ?? null,
      };
      const { assessment, held: heldByChecks } = finalAssessment({
        basis, research: finalResearch, researchMode: mode, formatCheck, article: final, kept,
      });
      const outcome = await db.transaction(async (tx): Promise<"saved" | "kept" | "gone"> => {
        // Decided in this transaction, under the managed-review lock: see reviewStatusForNewDraft.
        const reviewStatus = (await reviewStatusForNewDraft(tx, brief.websiteId)) ?? (heldByChecks ? "pending" : null);
        /*
          Edited, approved or deleted by a person while this run was writing
          (lib/articles/rewrite-context.ts): theirs stays, and nothing is
          delivered. Only on the "Safer articles" switch.
        */
        const decision = brief.base ? await saveDecision(tx, { articleId, base: brief.base, run: generationRunOf({ reservations }) }) : { save: "write" as const };
        if (decision.save === "gone") return "gone";
        if (decision.save === "done") return decision.kept ? "kept" : "saved";
        if (decision.save === "keep") {
          await keepCurrentText(tx, { articleId, run: generationRunOf({ reservations }), written: final, previousStatus: event.data.previousStatus as string | undefined });
          return "kept";
        }
        await tx
          .update(articles)
          .set({
            reviewStatus,
            research: finalResearch,
            formatCheck,
            // Always written: a rewrite never keeps the checks of the text it replaces.
            assessment,
            researchReviewRequired: heldByChecks || formatResult.held || researchNeedsReview(finalResearch) || outline.modelExperiment || written.modelExperiment || articleModelExperiment(),
            researchApprovedHash: null,
            researchApprovedAt: null,
            researchApprovedBy: null,
            reviewApprovedAt: null,
            reviewApprovedBy: null,
            reviewApprovedHash: null,
            reviewVersion: sql`${articles.reviewVersion} + 1`,
            bodyHtml: final.bodyHtml,
            // Saved with the article; see the generate-image step.
            imageUrl: image?.url ?? null,
            imageAlt: image?.alt ?? null,
            metaDescription: final.metaDescription,
            slug: final.slug,
            wordCount: written.wordCount,
            status: "draft",
            generationStep: null,
            error: null,
            updatedAt: new Date(),
          })
          .where(eq(articles.id, articleId));

        /**
         * First version snapshot. Every later edit adds another, so a user who
         * regenerates or edits badly can see what the original said.
         */
        await tx.insert(articleVersions).values({
          articleId,
          bodyHtml: final.bodyHtml,
          // With them, a later rewrite can tell a person's description from this one (migration 0124).
          fields: { title: final.title, slug: final.slug, metaDescription: final.metaDescription, imageUrl: final.imageUrl, imageAlt: final.imageAlt },
          /*
            Which run saved it, and the revision it saved (the row as updated
            above, hashed as a dispatch records the revision it sends): the
            run's recovery knows its own save by these (deliveredButNotFinished).
          */
          generationRun: generationRunOf({ reservations }),
          revisionHash: sql<string>`(select ${reviewHashSql} from ${articles} where ${articles.id} = ${articleId})`,
        });

        await spending.deliver(tx);
        return "saved";
      });
      if (outcome !== "saved") return { heldByChecks: false, outcome };
      if (assessment) await note("checks", heldByChecks ? "article_held" : "article_clear", "info", openChecks(assessment));

      if (brief.calendarItemId) {
        await db
          .update(calendarItems)
          .set({ status: "generated", updatedAt: new Date() })
          .where(eq(calendarItems.id, brief.calendarItemId));
      }

      /**
       * A backlink the article was asked to carry.
       *
       * Written into the DRAFT is not placed: nothing is published yet, and
       * the host may never publish it. So no credits move here - they used
       * to, charging the requester and paying the host for a link that
       * existed only in our database. The placement is marked "drafted";
       * publication records its URL, and the verification job charges only
       * once it has SEEN the link live (lib/backlinks/placements.ts).
       *
       * Checked against the generated HTML: if the model omitted the link,
       * the placement stays pending for the next article.
       */
      if (brief.placementId && brief.brief.backlink) {
        // The v2 placer writes the address escaped (an & as &amp;), so its own word counts too.
        const included = partnerLinkPlaced || linkedHtml.html.includes(brief.brief.backlink.url);
        if (!included) {
          logger.warn(
            {
              step: "save-article",
              articleId,
              websiteId: brief.websiteId,
              placementId: brief.placementId,
            },
            "Backlink missing from the generated article - placement stays pending",
          );
        } else if (await markPlacementDrafted(brief.placementId, articleId)) {
          logger.info(
            {
              step: "save-article",
              articleId,
              websiteId: brief.websiteId,
              placementId: brief.placementId,
            },
            "Backlink written into the draft - charged only once it is seen live",
          );
        }
      }

      // The links the article carried before this rewrite: their words now, or waiting for the next article again.
      if (carried.some((link) => link.placementId)) {
        const waitingAgain = await settleCarriedLinks(articleId, linkedHtml.html);
        if (waitingAgain > 0) {
          logger.warn(
            { step: "save-article", articleId, websiteId: brief.websiteId, placements: waitingAgain },
            "Partner link missing from the rewrite - it waits for the next article",
          );
        }
      }

      logger.info(
        {
          step: "save-article",
          articleId,
          websiteId: brief.websiteId,
          wordCount: written.wordCount,
          htmlBytes: linkedHtml.html.length,
          internalLinks: linkedHtml.count,
          hasImageAlt: Boolean(image?.alt),
          calendarItemId: brief.calendarItemId,
          versionsWritten: 1,
        },
        "Article saved as draft",
      );
      return { heldByChecks, outcome };
    });
    /*
      Nothing was delivered: the person's text stays, the article's slot goes
      back, and the customer reads why (deleted meanwhile: nobody to tell).
    */
    if (saved?.outcome === "kept" || saved?.outcome === "gone") {
      await step.run("text-kept", async () => {
        await returnUndelivered(reservations);
        if (saved.outcome === "gone") return;
        await note("saving", "current_text_kept", "info");
        await notify({
          organizationId, type: "article.failed", ...textKeptNotice(await ownerLanguage(organizationId).catch(() => "en" as const)),
          href: `/websites/${brief.websiteId}/articles/${articleId}`,
        });
      });
      return { articleId, words: 0, sections: 0 };
    }

    /*
      A new customer's first article, held for the team, goes out NOW when
      every automatic check passed (lib/articles/first-article-release.ts,
      setting auto_release): approved by RepGet itself, so the auto-publish
      step below sends it by the first-article rule. A failed check keeps it
      held, and the team's email (notify-team) says which.
    */
    const firstRelease = await step.run("first-article-release", async () => {
      try {
        const outcome = await releaseFirstArticleIfChecked(articleId);
        if (outcome.released || outcome.reason === "checks_failed" || outcome.reason === "refused") {
          logger.info(
            { step: "first-article-release", articleId, websiteId: brief.websiteId, ...outcome },
            outcome.released ? "First article passed every check - released without waiting for the team" : "First article held for the team",
          );
        }
        return outcome;
      } catch (error) {
        logger.warn({ step: "first-article-release", articleId, websiteId: brief.websiteId, error: String(error) }, "First article not released automatically - it stays with the team");
        return { released: false as const, reason: "refused" as const };
      }
    });

    /**
     * Publish by itself, when the customer asked for that.
     *
     * A separate step rather than part of save-article: publishing calls the
     * customer's CMS, and a failure there must not roll back an article that
     * was written successfully. The article stays a draft and they publish it
     * by hand, which is the same position they would be in with the setting
     * off.
     *
     * Read here rather than passed in the brief because the setting may have
     * been changed while the article was being written.
     */
    /*
      One publication request per run: a retry after a lost answer sends the
      same event id, which Inngest drops. The dispatch claim (lib/publishing/
      dispatch.ts) keeps one revision from going out twice in any case.
    */
    const publishRequest = event.id ? { id: `article-publish:${event.id}` } : {};
    // After delivery: a failure here is publication not requested, never the article failing (lib/articles/after-delivery.ts).
    const autoPublished = await step.run("auto-publish", () => afterDelivery("publish_request", async () => {
      /*
        The two-step flow: what was just written goes to the team. Nothing is
        released from here; the approval or the daily release does that.
      */
      if (await twoStepArticles()) return false;

      const [site] = await db
        .select({
          autoPublish: websites.autoPublish,
          publishAs: websites.publishAs,
        })
        .from(websites)
        .where(eq(websites.id, brief.websiteId))
        .limit(1);
      if (!site) return false;

      /*
        The managed Partner Network's review gate comes before everything
        else here - the first-article exception included. A held article is
        released by its approval (lib/admin/network.ts), not by this step.
      */
      const gate = await checkReleasable(articleId);
      if (!gate.ok) {
        logger.info(
          { step: "auto-publish", articleId, websiteId: brief.websiteId, reason: gate.reason },
          "Held for the RepGet team's review - released when approved",
        );
        return false;
      }

      // What the customer chose: Live, or a draft in their CMS. Every direct
      // connection used to publish live regardless. See publishing/policy.ts.
      const status = automaticStatus(site);
      const connected = await hasConnectedIntegration(brief.websiteId);

      /**
       * The website's first article goes out now, whatever the setting.
       *
       * The client's rule: the first article after subscribing is published
       * automatically and immediately, with auto-publish on OR off, so the
       * customer sees the product work on their own site at once. Its
       * calendar date is not waited for either.
       *
       * Not connected yet: it waits, and goes the moment a website is
       * connected (connectIntegration and the daily release), or the
       * WordPress plugin collects it on its first check.
       */
      const first = await pendingFirstArticle(brief.websiteId);
      if (first?.id === articleId) {
        if (!connected) {
          // No CMS - the WordPress plugin may be connected instead. It pulls,
          // so ask it to collect now rather than at its next hourly check.
          const nudged = await nudgePluginIfDue(brief.websiteId);
          logger.info(
            { step: "auto-publish", articleId, websiteId: brief.websiteId, first: true, plugin: nudged },
            nudged === "synced"
              ? "First article - WordPress plugin collected it"
              : "First article written - it goes out as soon as a website is connected",
          );
          return nudged === "synced";
        }
        // Live, in every mode - the first article is the one exception.
        await inngest.send({
          ...publishRequest,
          name: "article/publish.requested",
          data: {
            articleId,
            websiteId: brief.websiteId,
            organizationId,
            status: FIRST_ARTICLE_STATUS,
            trigger: "first_article",
          },
        });
        logger.info(
          { step: "auto-publish", articleId, websiteId: brief.websiteId, first: true },
          "First article - publishing live immediately, whatever the setting",
        );
        return true;
      }

      /**
       * Not before the day the calendar says.
       *
       * Articles are written ahead so finished work is always waiting - but
       * publishing inherited that head start, and the whole batch went live
       * the moment it was written. A customer looking at their plan saw
       * tomorrow's and the next day's articles already marked Published,
       * which is not a schedule at all.
       *
       * Compared by DATE, not by instant: the calendar stores noon on the
       * day, and a customer who plans an article "for the 24th" means the
       * day, not 12:00. Publishing at 06:00 on the 24th is on time; at 06:00
       * on the 23rd it is a day early.
       *
       * An article with no calendar item - written from the button, or
       * one-off - has no date to wait for and publishes as it always did.
       */
      if (brief.calendarItemId) {
        const [item] = await db
          .select({ scheduledFor: calendarItems.scheduledFor })
          .from(calendarItems)
          .where(eq(calendarItems.id, brief.calendarItemId))
          .limit(1);

        const due = item?.scheduledFor;
        if (due) {
          const startOfDay = (d: Date) =>
            Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

          if (startOfDay(new Date()) < startOfDay(due)) {
            logger.info(
              {
                step: "auto-publish",
                articleId,
                websiteId: brief.websiteId,
                scheduledFor: due.toISOString(),
              },
              "Written ahead of its date - holding as a draft until then",
            );
            return false;
          }
        }
      }

      if (!site.autoPublish) {
        logger.info(
          {
            step: "auto-publish",
            articleId,
            websiteId: brief.websiteId,
            autoPublish: false,
          },
          "Set to wait for review - article stays in RepGet",
        );
        return false;
      }

      if (!connected) {
        // A plugin-only site: the article is due now, so ask the plugin to
        // collect it now. See nudgePluginIfDue.
        const nudged = await nudgePluginIfDue(brief.websiteId);
        if (nudged === "synced") {
          logger.info(
            { step: "auto-publish", articleId, websiteId: brief.websiteId, plugin: nudged },
            "Due article - WordPress plugin collected it",
          );
          return true;
        }
        /*
          Auto-publish is ON and nothing happens. This is the branch that
          looks broken from the customer's side - they switched the setting on
          and their article still sits as a draft - so it is a warning rather
          than an info line.
        */
        logger.warn(
          {
            step: "auto-publish",
            articleId,
            websiteId: brief.websiteId,
            autoPublish: true,
          },
          "Auto-publish is on but no CMS is connected - article stays a draft",
        );
        return false;
      }

      await inngest.send({
        ...publishRequest,
        name: "article/publish.requested",
        data: { articleId, websiteId: brief.websiteId, organizationId, status, trigger: "automatic" },
      });

      logger.info(
        { step: "auto-publish", articleId, websiteId: brief.websiteId, autoPublish: true, status },
        "Publish requested for this article",
      );
      return true;
    }));

    /*
      The team, for an article held for its review (ticket 2026-11-19: "we
      receive a notification"): an email to ADMIN_EMAILS with its review
      page, the first article of a new client said so. Does nothing for an
      article that is not held, and never fails the run.
    */
    await step.run("notify-team", () =>
      emailTeamArticleHeld({ articleId, failedChecks: !firstRelease.released && "failed" in firstRelease ? firstRelease.failed : undefined }),
    );

    // After delivery as well: a failure here is the notice not sent (lib/articles/after-delivery.ts).
    await step.run("notify-ready", () => afterDelivery("ready_notice", async () => {
      /*
        The two-step flow: written is not ready. The customer hears when the
        team has approved it (notifyReady, lib/articles/release.ts), once.
      */
      if (await twoStepArticles()) return;
      // Held by its own checks: the same, whatever the flow (an older run's save step returned nothing).
      if (saved?.heldByChecks) return;
      // notify() answers false rather than throwing: here that is the notice not sent, retried and then recovered by onFailure.
      const sent = await notify({
        organizationId,
        type: "article.ready",
        // The message says what actually happened. "Ready to review" on an
        // article already live on their website would be wrong.
        title: autoPublished
          ? `"${brief.brief.title}" is being published`
          : `"${brief.brief.title}" is ready to review`,
        body: autoPublished
          ? `${written.wordCount} words, going live on your website now.`
          : `${written.wordCount} words. Read it before publishing.`,
        href: `/websites/${brief.websiteId}/articles/${articleId}`,
      });
      if (sent === false) throw new Error("the notification could not be written");
    }));

    // "Your first article is ready to publish", once per website; held for the team, it goes with their approval (lib/articles/release.ts).
    await step.run("email-first-article", () => emailFirstArticleReady({ articleId, publishing: autoPublished, written: true }));

    /*
      A LEGACY free-articles trial's last free article starts its plan (lib/
      billing/free-articles.ts) - by card; through PayPal the customer is
      told the plan now waits for them. The free trial (TRIAL_DAYS) is never
      ended early: endFreeTrialIfUsed does nothing for it. After the
      notification, and never failing the run: the article is written
      whatever billing says, and the trial ends by itself if this cannot
      reach Stripe.
    */
    await step.run("end-free-trial", () => endFreeTrialIfUsed(brief.websiteId));

    /**
     * The one line that answers "did this run produce a usable article".
     *
     * Every count that matters in a single record: if the word count is low,
     * or the image and internal links are missing, the step logs above say
     * which stage lost them.
     */
    logger.info(
      {
        step: "done",
        articleId,
        websiteId: brief.websiteId,
        wordCount: written.wordCount,
        sections: outline.sections.length,
        internalLinks: linkedHtml.count,
        hasImage: Boolean(image),
        autoPublished,
      },
      "Article generation complete",
    );

    return {
      articleId,
      words: written.wordCount,
      sections: outline.sections.length,
    };
  },
);

/**
 * Rewrites of an existing article allowed per website per day, counted over
 * a sliding 24 hours.
 *
 * A rewrite creates no new article, so the monthly allowance never sees it:
 * before this, one article could be regenerated without end at a full
 * generation's cost each time. A rewrite that is refused or never dispatched
 * hands its slot back; one that reached the model keeps it, even if the run
 * later failed.
 */
export const REWRITES_PER_WEBSITE_PER_DAY = 10;

/**
 * How long an article may sit "queued" or "generating" before another request
 * may take it over. Generation takes a few minutes; this only matters when a
 * job died without reaching onFailure, which would otherwise pin the article
 * forever.
 */
const STALE_CLAIM_MS = 30 * 60 * 1000;

type QueueOutcome =
  | { ok: true; articleId: string }
  | { ok: false; error: string };

/** Who starts the article: RepGet by itself (the scheduler, which keeps the pace) or a person. */
type StartOptions = { automatic?: boolean; now?: Date };

/** The scheduler's answer when the website's pace has no room left (lib/articles/pace.ts). */
export const PACE_REACHED = "The pace of this website's plan allows no more articles for now";

/**
 * How often an article whose writing failed is tried again BY ITSELF. Before
 * this the scheduler re-queued a failed topic on every run, for ever: a topic
 * that could not be written was paid for twice a day and kept every topic
 * after it from being written at all.
 *
 *  - spent: tries that reached a paid call;
 *  - total: every try, including those that failed before spending (a
 *    provider outage), which cost nothing but must end too.
 */
export const AUTO_RETRIES = { spent: 2, total: 5 } as const;

const NOT_ENTITLED =
  "This workspace has no active plan. Choose one to keep writing.";
const ALREADY_WRITING = "This article is already being written";
/** Every automatic try of a failed article is used (AUTO_RETRIES): it waits for a person. */
export const RETRIES_USED = "This article could not be written after several tries";

function isInactive(reason: string | null): boolean {
  return reason === "no_active_plan" || reason === "subscription_inactive";
}

/**
 * onFailure for a run that DELIVERED its article - saved, its slot used - and
 * then failed on a later step on every attempt (lib/articles/after-delivery.ts).
 *
 * The article is not failed and is not touched: it stays as saved, there to
 * open, and its slot stays used. What did not happen is recorded on the row
 * (its error, classified for the article page) and the customer is told that,
 * never that the article could not be written:
 *  - publication could not be requested: a failed entry in its publishing
 *    history, as the publish job records its own, and "could not be
 *    published". Publishing it from its page is the retry: no rewrite, no
 *    slot, and the dispatch claim (lib/publishing/dispatch.ts) keeps one
 *    revision from going out twice;
 *  - the ready notice could not be sent: sent once more from here.
 * "Delivered" is the article's sense (written, saved, its allowance used),
 * not the publishing sense (delivered to the CMS).
 *
 * ONE RECOVERY AT A TIME PER ARTICLE, AND ALL OR NOTHING (owner, 6 Dec
 * 2026). It runs in one transaction holding the article's row lock (FOR NO
 * KEY UPDATE: rows that only reference the article are not held up), and
 * reads the row again under it, so overlapping recoveries (Inngest's retry of
 * a timed-out attempt, a person's re-run) go one after the other, and the
 * second sees what the first did. A publication's own write to the article
 * waits for the same lock. Under it, nothing is done:
 *   - when the article is gone or back in the writing (queued / generating /
 *     failed: newer work has it);
 *   - when a newer run has saved it since (savedBy: superseded): that run's
 *     text, record and history are its own;
 *   - when this failure is already handled (told / sentAgain);
 *   - when its error is one this failure did not write (a later failure,
 *     already reported: kept);
 *   - when the article is published now, or this run's article has gone to
 *     the CMS (dispatchedRevision: its saved revision or a later edit of it;
 *     for a save an earlier build made, dispatchedSinceSaved);
 *   - for the ready notice, when publishing of this run's article was
 *     attempted: past "ready to review" (follow-up 04: an expired plugin
 *     hand-over has no notice of its own);
 *   - for the publication request, when this run's own history entry exists
 *     (publish_logs.generation_run) but its record was cleared since (by a
 *     publication, or a person's or operator's "not on the site"
 *     decision): it was handled. Another run's entry is not this run's.
 * A pending record of this failure is cleared in those cases. Otherwise: the
 * failure recorded (afterDeliveryRecord: pending), its history entry (with
 * its run) unless it has one, then the notice and the handled mark (told /
 * sentAgain) in a savepoint, so they commit together or not at all. The notice is written
 * through this transaction on purpose (recordNotification), never by
 * notify(), whose global db would commit it on its own. If the notice cannot
 * be written, the record and history entry commit, and this throws so
 * Inngest tries again.
 *
 * NO GUARANTEED NOTICE (owner, 6 Dec 2026: no scheduled recovery in this
 * change). Inngest gives this handler 2 attempts (the SDK registers onFailure
 * as its own function with retries { attempts: 1 }:
 * node_modules/inngest/components/InngestFunction.js), and nothing else runs
 * it. If neither can write the notice, the record stays pending and the
 * article page shows the warning, but no notice goes out until someone
 * re-runs the failed "generate-article-failure" run; the ticket says how to
 * find those. A re-run is safe: it does only what is left, and nothing over
 * a publication or a newer error.
 */
async function deliveredButNotFinished(input: {
  articleId: string;
  organizationId: string;
  websiteId: string | undefined;
  run: FailedRun;
  error: { message: string };
  logger: { error: (fields: object, message: string) => void };
}): Promise<void> {
  const { articleId, organizationId, websiteId, run, error, logger } = input;
  const operation = afterDeliveryOperation(error.message);
  const record = afterDeliveryRecord(error.message);
  logger.error(
    { step: "on-failure", articleId, operation, reason: error.message },
    "Article saved, then a later step failed after all retries - the article stays as saved",
  );
  const href = websiteId ? `/websites/${websiteId}/articles/${articleId}` : null;

  const noticeError = await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ status: articles.status, title: articles.title, error: articles.error, revision: reviewHashSql })
      .from(articles)
      .where(eq(articles.id, articleId))
      .for("no key update");
    if (!current || NOT_DELIVERED.includes(current.status)) return null;
    const save = await savedBy(tx, articleId, run);
    if (save.kind === "superseded") {
      logger.error({ step: "on-failure", articleId, operation, savedBy: save.by }, "A newer run has saved the article since - left alone");
      return null;
    }
    if (current.error === record.told || current.error === record.sentAgain) return null;
    if (current.error !== null && current.error !== record.pending) {
      logger.error({ step: "on-failure", articleId, operation, kept: current.error }, "A later error is on the article - kept, nothing added");
      return null;
    }
    const setError = (value: string | null) => tx.update(articles).set({ error: value, updatedAt: new Date() }).where(eq(articles.id, articleId));
    const nothingToSay = async () => {
      if (current.error === record.pending) await setError(null);
      return null;
    };

    const dispatched = (sent: boolean) =>
      save.kind === "marked"
        ? dispatchedRevision(tx, articleId, [save.revision, current.revision].filter((hash): hash is string => Boolean(hash)), { sent })
        : dispatchedSinceSaved(tx, articleId, run, { sent });
    if (current.status === "published" || (await dispatched(true))) return nothingToSay();
    if (operation === "ready_notice" && (await dispatched(false))) return nothingToSay();
    const [logged] =
      operation === "publish_request"
        ? await tx
            .select({ id: publishLogs.id })
            .from(publishLogs)
            .where(
              and(
                eq(publishLogs.articleId, articleId),
                eq(publishLogs.status, "failed"),
                save.kind === "marked" ? eq(publishLogs.generationRun, save.run) : eq(publishLogs.error, record.pending),
              ),
            )
            .limit(1)
        : [];
    // Its entry and its record are written together, so an entry without its record means the record was cleared since.
    if (logged && current.error === null) return nothingToSay();

    if (current.error === null) await setError(record.pending);
    if (!operation) return null;
    // One entry per failure: under the row lock, this check and insert are one step.
    if (operation === "publish_request" && !logged) await tx.insert(publishLogs).values({ articleId, status: "failed", error: record.pending, generationRun: run.key });
    try {
      await tx.transaction(async (savepoint) => {
        await recordNotification(
          savepoint,
          operation === "publish_request"
            ? { organizationId, type: "article.failed", title: "An article could not be published", body: "It is written and saved. Open it to publish it.", href }
            : { organizationId, type: "article.ready", title: `"${current.title}" is ready to review`, body: "Read it before publishing.", href },
        );
        await savepoint
          .update(articles)
          .set({ error: operation === "publish_request" ? record.told : record.sentAgain, updatedAt: new Date() })
          .where(eq(articles.id, articleId));
      });
      return null;
    } catch (cause) {
      return cause;
    }
  });
  if (noticeError) {
    throw new Error(
      operation === "publish_request"
        ? `The customer could not be told that publishing was not requested for ${articleId}`
        : `The article-ready notice for ${articleId} could not be sent again`,
      { cause: noticeError },
    );
  }
}

/** Statuses of an article that is not delivered (article sense): still being written, or failed. */
const NOT_DELIVERED = ["queued", "generating", "failed"];

/**
 * A generation run's identity: its job's id (generationJob), from the first
 * reservation it was admitted under - a new article's monthly slot, a retry's
 * or rewrite's own rewrite allowance. The same for every attempt and every
 * delivery of that admission, different for the next one. Null for an event
 * without reservations (an older build's), which has no identity of its own.
 */
export function generationRunOf(data: { reservations?: Reservation[] }): string | null {
  const first = data.reservations?.[0];
  return first ? `article-generate:${first.id}` : null;
}

/** The run whose onFailure this is, as its event tells it. */
type FailedRun = {
  /** Its identity (generationRunOf), or null for an event from an older build. */
  key: string | null;
  /** When its event was sent (Inngest's event ts, ms): before anything the run saved. */
  requestedAt: number | undefined;
  /** The reservations it was admitted under: its article slot is consumed in the transaction that saves. */
  reservationIds: string[];
};

/**
 * Whose save the article is, read under the recovery's row lock. save-article
 * marks the version it writes with its run and the revision it saved:
 *  - marked: this run's save is the article's latest run save;
 *  - superseded: a newer run has saved since; this run's recovery leaves that
 *    run's article alone. Runs of one article never save at once (the job's
 *    concurrency key is the article), so the latest mark is the latest run's,
 *    and marks began with this build, so a marked save is newer than an
 *    unmarked one (the ticket notes the two exceptions: a rollback window,
 *    and an event without reservations, which no current build sends);
 *  - unmarked: no run's save is marked (saved by an earlier build, or an
 *    event with no identity): the earlier rules, by time and by words.
 */
async function savedBy(
  tx: Pick<Executor, "select">,
  articleId: string,
  run: FailedRun,
): Promise<{ kind: "marked"; run: string; revision: string | null } | { kind: "superseded"; by: string } | { kind: "unmarked" }> {
  const [latest] = await tx
    .select({ run: articleVersions.generationRun, revision: articleVersions.revisionHash })
    .from(articleVersions)
    .where(and(eq(articleVersions.articleId, articleId), isNotNull(articleVersions.generationRun)))
    .orderBy(desc(articleVersions.createdAt))
    .limit(1);
  if (!latest?.run) return { kind: "unmarked" };
  if (latest.run !== run.key) return { kind: "superseded", by: latest.run };
  return { kind: "marked", run: latest.run, revision: latest.revision };
}

/**
 * Has this run's article been handed to the CMS? A dispatch of the revision
 * the run saved, or of the article as it is now (a later edit of it), as
 * lib/publishing/dispatch.ts records the revision it sends; with `sent`, one
 * sent (live or as a draft) and not settled late, as lib/articles/review.ts
 * reads one; without, any attempt. No clock is compared: text sent before the
 * save, or while the run was writing, is another revision and does not count.
 */
async function dispatchedRevision(tx: Pick<Executor, "select">, articleId: string, revisions: string[], { sent }: { sent: boolean }) {
  const [dispatch] = await tx
    .select({ id: publicationDispatches.id })
    .from(publicationDispatches)
    .where(
      and(
        eq(publicationDispatches.articleId, articleId),
        inArray(publicationDispatches.revisionHash, revisions),
        sent ? and(eq(publicationDispatches.status, "sent"), eq(publicationDispatches.late, false)) : undefined,
      ),
    )
    .limit(1);
  return Boolean(dispatch);
}

/**
 * For a save no run marked (an earlier build's): has this run's article been
 * handed to the CMS since the run saved it? A
 * dispatch claimed at or after the save; with `sent`, one that was sent
 * (delivered to the CMS, live or as a draft) and not settled late, as
 * lib/articles/review.ts reads one; without, any attempt. An EARLIER
 * version's publication - before a rewrite saved this one - does not count.
 *
 * When the run saved: its article slot's consumed_at, written with the app's
 * clock in the transaction that saves (lib/articles/spending.ts), as a
 * dispatch's claimed_at is. For an event without reservations, the first
 * version written after the event; failing that, the latest version.
 */
async function dispatchedSinceSaved(tx: Pick<Executor, "select">, articleId: string, run: FailedRun, { sent }: { sent: boolean }) {
  const slot = run.reservationIds.length
    ? sql`(select max(${spendReservations.consumedAt}) from ${spendReservations}
        where ${spendReservations.id} in (${sql.join(run.reservationIds.map((id) => sql`${id}`), sql`, `)})
          and ${spendReservations.key} like 'articles:%' and ${spendReservations.state} = 'consumed')`
    : sql`null::timestamp`;
  const firstVersion =
    run.requestedAt === undefined
      ? sql`null::timestamp`
      : sql`(select min(${articleVersions.createdAt}) from ${articleVersions}
          where ${articleVersions.articleId} = ${articleId}
            and ${articleVersions.createdAt} >= to_timestamp(${run.requestedAt / 1000}) at time zone 'UTC')`;
  const latestVersion = sql`(select max(${articleVersions.createdAt}) from ${articleVersions} where ${articleVersions.articleId} = ${articleId})`;
  const [dispatch] = await tx
    .select({ id: publicationDispatches.id })
    .from(publicationDispatches)
    .where(
      and(
        eq(publicationDispatches.articleId, articleId),
        sent ? and(eq(publicationDispatches.status, "sent"), eq(publicationDispatches.late, false)) : undefined,
        sql`${publicationDispatches.claimedAt} >= coalesce(${slot}, ${firstVersion}, ${latestVersion})`,
      ),
    )
    .limit(1);
  return Boolean(dispatch);
}

/**
 * The organization that pays for a website: its OWNER.
 *
 * Read from the row rather than taken from the caller. An editor invited to
 * one site acts from their own workspace, and billing, usage and allowances
 * must land on the owner's.
 */
async function ownerOf(websiteId: string): Promise<string | null> {
  const [row] = await db
    .select({ organizationId: websites.organizationId })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  return row?.organizationId ?? null;
}

type ArticleAllowance = Extract<Awaited<ReturnType<typeof articleAllowanceRule>>, { ok: true }>;

/** What a customer is told when this period's articles are all used. */
function allowanceUsedMessage(allowance: ArticleAllowance): string {
  return allowance.freeArticles
    ? freeArticlesUsedMessage()
    : allowance.free
      ? freePlanMessage("articlesUsed")
      : allowance.trial
        ? trialArticlesUsedMessage(allowance.rule.limit)
        : `Your plan includes ${allowance.rule.limit} articles per month, and they have all been used.`;
}

/**
 * An article's own monthly slot, for a retry (lib/articles/spending.ts: a
 * slot is used up only when its article is delivered).
 *
 *  - paid: used up - delivered, counted before the ledger existed ("legacy"),
 *    or failed under the rule before 5 Dec 2026, which kept it. A retry
 *    takes no monthly slot.
 *  - held: still reserved by a run that died without onFailure; the retry
 *    carries it.
 *  - returned: given back (the run failed for good). A retry that may deliver
 *    the article must take a slot again.
 *  - none: the article never had one (a translation, or written before the
 *    ledger and outside its baseline). A retry takes no monthly slot.
 */
async function articleSlotOf(
  executor: Executor,
  websiteId: string,
  articleId: string,
): Promise<{ kind: "paid" | "returned" | "none" } | { kind: "held"; reservation: Reservation }> {
  const rows = await executor
    .select({ id: spendReservations.id, key: spendReservations.key, state: spendReservations.state, operation: spendReservations.operation })
    .from(spendReservations)
    .where(
      and(
        eq(spendReservations.key, articleAllowanceKey(websiteId)),
        or(eq(spendReservations.subjectId, articleId), sql`${spendReservations.metadata} ->> 'articleId' = ${articleId}`),
      ),
    );
  if (rows.some((row) => row.state === "consumed")) return { kind: "paid" };
  const generated = rows.filter((row) => row.operation === "article.generate");
  const held = generated.find((row) => row.state === "reserved");
  if (held) return { kind: "held", reservation: { id: held.id, key: held.key } };
  return { kind: generated.length > 0 ? "returned" : "none" };
}

/** A refusal found inside a transaction: thrown to roll it back, caught outside. */
class RetryRefused extends Error {}

/**
 * The generation job for some work, recorded in the outbox (lib/jobs/
 * outbox.ts) inside the caller's transaction. Its id is derived from the
 * reservation, so a repeated delivery of the same work is de-duplicated by
 * Inngest rather than run twice.
 */
function generationJob(data: {
  articleId: string;
  websiteId: string;
  organizationId: string;
  reservations: Reservation[];
  /** For a requeue: what the row goes back to if the job can never be delivered. */
  previousStatus?: string;
  /** For a requeue somebody asked for: brought up to date, or written anew (lib/articles/rewrite-keep.ts). */
  operation?: RewriteMode;
  /** Started by RepGet itself (the scheduler, or its retry of a failed article), never by a person: lib/articles/batch-rules.ts. */
  automatic?: true;
}) {
  return {
    id: generationRunOf(data) ?? `article-generate:${data.articleId}`,
    name: "article/generate.requested",
    data,
  };
}

/**
 * Creates the article row for a calendar item and queues generation.
 *
 * Separate from the generation function so the limit check and row creation
 * happen once, in the caller's request, where an error can be shown — rather
 * than inside a background job the user cannot see.
 *
 * ENTITLEMENT FIRST, FOR EVERY PATH: an existing article is rewritten only on
 * a live plan, exactly like a new one.
 */
export async function queueArticleForCalendarItem(
  websiteId: string,
  calendarItemId: string,
  options: StartOptions = {},
): Promise<QueueOutcome> {
  const [item] = await db
    .select()
    .from(calendarItems)
    .where(
      and(
        eq(calendarItems.id, calendarItemId),
        eq(calendarItems.websiteId, websiteId),
      ),
    )
    .limit(1);
  if (!item) return { ok: false, error: "Calendar item not found" };

  const entitlement = await checkLimit(websiteId, "articles");
  if (isInactive(entitlement.reason)) {
    return { ok: false, error: NOT_ENTITLED };
  }
  // The Free plan writes only while its AI cost protection allows (lib/billing/entitled.ts).
  if (entitlement.free) {
    const entitled = await isEntitledToSpend(websiteId, { freeArticles: true });
    if (!entitled.ok) return { ok: false, error: entitled.error };
  }

  // Reuse an existing article for this item rather than creating a second one.
  const [existing] = await db
    .select({ id: articles.id })
    .from(articles)
    .where(eq(articles.calendarItemId, calendarItemId))
    .limit(1);

  if (existing) {
    // The scheduler takes topics without an article; a second try of a failed one is retryFailedArticle.
    if (options.automatic) return { ok: false, error: ALREADY_WRITING };
    return requeueArticle({ websiteId, articleId: existing.id, status: "queued" });
  }

  // The title keeps the dashes its language's grammar needs (lib/articles/dashes.ts).
  const [site] = await db.select({ language: websites.language }).from(websites).where(eq(websites.id, websiteId)).limit(1);

  /**
   * A NEW article: one slot of this period's allowance, reserved in the same
   * transaction that creates the row.
   *
   * The allowance is a ledger entry, not the row: deleting the article later
   * does not give the slot back. The per-item lock stops two simultaneous
   * presses on one calendar item from creating two rows.
   */
  const created = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`article-item:${calendarItemId}`}, 0))`,
    );

    // Every start waits here for the website's others, so the count below includes them.
    await lockPace(tx, websiteId);

    // Another request may have created it while this one waited.
    const [raced] = await tx
      .select({ id: articles.id })
      .from(articles)
      .where(eq(articles.calendarItemId, calendarItemId))
      .limit(1);
    if (raced) return { ok: false as const, error: ALREADY_WRITING };

    /*
      The pace, counted under the lock: two overlapping scheduler runs (the
      cron, and the one a finished research wakes) cannot both take the day's
      article. A person's press is not refused, and it counts.
    */
    if (options.automatic) {
      if ((await startsLeft(websiteId, options.now, tx)).left === 0) return { ok: false as const, error: PACE_REACHED };
      // Only a topic still planned: never one dropped since ("skipped", lib/admin/draft-deletion-rules.mjs).
      const [topic] = await tx.select({ status: calendarItems.status }).from(calendarItems).where(eq(calendarItems.id, calendarItemId)).limit(1);
      if (topic?.status !== "planned") return { ok: false as const, error: "This topic is not planned any more" };
    }

    const allowance = await articleAllowanceRule(websiteId, tx);
    if (!allowance.ok) return { ok: false as const, error: NOT_ENTITLED };

    /*
      The id is chosen here so the reservation can name the article it pays
      for: that is what keeps the historical baseline (usage.ts) from ever
      counting this article a second time.
    */
    const articleId = randomUUID();
    /*
      A free article (lib/billing/free-articles.ts) also takes one of the
      day's free articles across every account. The allowance comes first,
      so the job's id is still derived from it (generationJob).
    */
    const rules: QuotaRule[] = allowance.freeArticles
      ? [allowance.rule, freeArticlesDailyRule()]
      : [allowance.rule];
    const slot = await reserveAll(
      rules,
      {
        operation: "article.generate",
        organizationId: allowance.organizationId,
        websiteId,
        subjectId: articleId,
        metadata: { calendarItemId, articleId },
      },
      { executor: tx },
    );
    if (!slot.ok) {
      if (slot.rule.key !== allowance.rule.key) {
        return {
          ok: false as const,
          error: "So many free articles are being written today that new ones are paused. Please try again in a few hours.",
        };
      }
      return {
        ok: false as const,
        error: allowanceUsedMessage(allowance),
        freeArticlesUsed: allowance.freeArticles,
      };
    }

    const [row] = await tx
      .insert(articles)
      .values({
        id: articleId,
        websiteId,
        calendarItemId,
        // A topic planned before the titles were written without dashes (lib/articles/dashes.ts).
        title: cleanDashes(item.title, { kind: "title", language: site?.language }),
        targetKeyword: item.targetKeyword,
        status: "queued",
      })
      .returning({ id: articles.id });

    /*
      The job is recorded in the same transaction as the article and its
      reservation: the three commit together or not at all, so there is no
      moment at which an article is "queued" with nothing behind it.
    */
    const job = generationJob({
      articleId: row.id,
      websiteId,
      organizationId: allowance.organizationId,
      reservations: slot.reservations,
      ...(options.automatic ? { automatic: true as const } : {}),
    });
    await enqueueJob(tx, job);
    return { ok: true as const, articleId: row.id, eventId: job.id };
  });
  if (!created.ok) {
    /*
      All free articles taken: in case the call after the last one was
      written could not start the plan, try again now. The refusal stands
      either way - the press that found them used up is not charged for.
    */
    if ("freeArticlesUsed" in created && created.freeArticlesUsed) {
      // Through PayPal the plan waits for the customer: what starts it, and when it starts anyway.
      if ((await endFreeTrialIfUsed(websiteId)) === "waits_for_customer") {
        const [sub] = await db
          .select({ end: subscriptions.currentPeriodEnd })
          .from(subscriptions)
          .where(eq(subscriptions.websiteId, websiteId))
          .limit(1);
        return { ok: false, error: freeArticlesUsedMessage({ startsOn: sub?.end ?? null }) };
      }
    }
    return { ok: false, error: created.error };
  }

  /*
    Delivered now if the queue is up. If not, the work is accepted all the
    same - the article shows "queued" - and the outbox retries delivery; if
    it can never be delivered the slot is returned and the article marked
    failed (outbox giveUp).
  */
  await deliverNow(created.eventId);
  return { ok: true, articleId: created.articleId };
}

/**
 * Queues another generation of an article that already exists: a retry, a
 * regeneration or a refresh.
 *
 * Three guards, in order:
 *  1. entitlement — a live subscription, whatever state the article is in;
 *  2. a rewrite slot, reserved atomically before anything is queued
 *     (REWRITES_PER_WEBSITE_PER_DAY);
 *  3. an atomic claim of the row. The UPDATE matches only while the article
 *     is not already queued or generating, and Postgres re-checks that after
 *     a concurrent press's write, so of two simultaneous presses exactly one
 *     queues a job. Under the claim, an article whose monthly slot was given
 *     back because its writing failed takes one again (articleSlotOf).
 */
export async function requeueArticle(input: {
  websiteId: string;
  articleId: string;
  /** What the row shows while waiting: a refresh shows "generating" at once. */
  status: "queued" | "generating";
  /** A second try RepGet makes by itself (retryFailedArticle): bounded, and within the pace. */
  automatic?: boolean;
  /** What was asked for; absent, the job decides from the article's state (rewriteModeOf). */
  operation?: RewriteMode;
  now?: Date;
}): Promise<QueueOutcome> {
  const { websiteId, articleId } = input;

  const entitlement = await checkLimit(websiteId, "articles");
  if (isInactive(entitlement.reason)) {
    return { ok: false, error: NOT_ENTITLED };
  }
  const organizationId = await ownerOf(websiteId);
  if (!organizationId) return { ok: false, error: "Article not found" };

  // Scoped by website as well as id: an id alone came from the client.
  const [current] = await db
    .select()
    .from(articles)
    .where(and(eq(articles.id, articleId), eq(articles.websiteId, websiteId)))
    .limit(1);
  if (!current) return { ok: false, error: "Article not found" };
  /*
    The two-step flow: an article the team has is theirs until they approve
    it, and a rewrite would replace their work. One whose writing failed can
    still be tried again.
  */
  if (current.status !== "failed" && heldFromCustomer(current) && (await twoStepArticles())) {
    return { ok: false, error: PREPARING_MESSAGE };
  }

  /*
    During the free articles (lib/billing/free-articles.ts) only one that
    did not get written may be tried again - or one whose job died, which
    the claim below admits only once it is stale. Rewriting or refreshing a
    written article waits for the plan.
  */
  if (entitlement.freeArticles && !["failed", "queued", "generating"].includes(current.status)) {
    return { ok: false, error: entitlement.paypalFreeArticles ? FREE_ARTICLES_ONLY_PAYPAL : FREE_ARTICLES_ONLY };
  }
  /*
    The Free plan the same way. A rewrite takes no article from the month's
    FREE_PLAN.articlesPerMonth - only a rewrite slot (ten a day) - so
    rewriting a written article over and over would be a full article's AI
    cost each time, past the allowance. An article whose writing failed (or
    whose job died) may still be tried again: it never delivered the article
    its allowance paid for. Anything else needs an upgrade.
  */
  if (entitlement.free && !["failed", "queued", "generating"].includes(current.status)) {
    return { ok: false, error: freePlanMessage("rewriteLocked") };
  }

  const rules: QuotaRule[] = [
    {
      key: `article-rewrite:${websiteId}`,
      limit: REWRITES_PER_WEBSITE_PER_DAY,
      window: { seconds: 24 * 60 * 60 },
    },
  ];
  const reserveContext = { operation: "article.rewrite", organizationId, websiteId, metadata: { articleId } };
  const slot = input.automatic
    ? await db.transaction(async (tx) => {
        // As a new article's start: the pace is counted, and the attempts, with every other start waiting.
        await lockPace(tx, websiteId);
        const refused = await automaticRetryRefused(tx, websiteId, articleId, input.now);
        if (refused) return { ok: false as const, refused };
        return reserveAll(
          [...rules, { key: autoRetryKey(websiteId), limit: REWRITES_PER_WEBSITE_PER_DAY, window: { seconds: 24 * 60 * 60 } }],
          reserveContext,
          { executor: tx, now: input.now },
        );
      })
    : await reserveAll(rules, reserveContext);
  if (!slot.ok) {
    if ("refused" in slot) return { ok: false, error: slot.refused };
    return {
      ok: false,
      error: `This website has rewritten ${REWRITES_PER_WEBSITE_PER_DAY} articles in the last day. Try again later.`,
    };
  }

  let claimed: "in_flight" | false | ReturnType<typeof generationJob>;
  try {
    claimed = await db.transaction(async (tx) => {
      /*
        A rewrite replaces what the article delivers, so it waits while a
        revision is being sent to the site (lib/publishing/dispatch.ts).
      */
      try {
        await lockForEdit(tx, articleId);
      } catch (error) {
        if (error instanceof ArticleInFlightError) return "in_flight" as const;
        throw error;
      }
      const rows = await tx
        .update(articles)
        .set({
          status: input.status,
          error: null,
          generationStep: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(articles.id, articleId),
            eq(articles.websiteId, websiteId),
            or(
              notInArray(articles.status, ["queued", "generating"]),
              // One waiting for a service (lib/articles/waiting-article.ts) or its batch (lib/ai/batch.ts) is silent for hours with its job alive.
              and(
                or(isNull(articles.generationStep), and(ne(articles.generationStep, WAITING_STEP), ne(articles.generationStep, BATCH_WAITING_STEP))),
                lt(articles.updatedAt, new Date(Date.now() - STALE_CLAIM_MS)),
              ),
              lt(articles.updatedAt, new Date(Date.now() - WAITING_STALE_MS)),
            ),
          ),
        )
        .returning({ id: articles.id });
      if (rows.length === 0) return false as const;

      /*
        The article's own monthly slot, decided by the press that holds the
        claim (the row is locked until this commits), so two presses never
        both take or carry it. One given back - its run failed for good
        before delivering - is taken again, so the article is never
        delivered without one: refused, like a new article, when the month
        is full, and the claim rolled back. One still held by a run that
        died is carried over.
      */
      const own = await articleSlotOf(tx, websiteId, articleId);
      let monthly: Reservation[] = [];
      if (own.kind === "held") monthly = [own.reservation];
      if (own.kind === "returned") {
        const allowance = await articleAllowanceRule(websiteId, tx);
        if (!allowance.ok) throw new RetryRefused(NOT_ENTITLED);
        const taken = await reserveAll(
          [allowance.rule],
          { operation: "article.generate", organizationId, websiteId, metadata: { articleId, retry: true } },
          { executor: tx, now: input.now },
        );
        if (!taken.ok) throw new RetryRefused(allowanceUsedMessage(allowance));
        monthly = taken.reservations;
      }

      const job = generationJob({
        articleId,
        websiteId,
        organizationId,
        // The rewrite slot first: the job's id derives from it, as before.
        reservations: [...slot.reservations, ...monthly],
        // If the job can never be delivered, a draft goes back to being a draft.
        previousStatus: current.status,
        ...(input.operation ? { operation: input.operation } : {}),
        ...(input.automatic ? { automatic: true as const } : {}),
      });
      // The claim and its job commit together (lib/jobs/outbox.ts).
      await enqueueJob(tx, job);
      return job;
    });
  } catch (error) {
    if (!(error instanceof RetryRefused)) throw error;
    await releaseUnspent(slot.reservations, "article_allowance_used");
    return { ok: false, error: error.message };
  }

  if (claimed === "in_flight") {
    await releaseUnspent(slot.reservations, "already_running");
    return { ok: false, error: new ArticleInFlightError().message };
  }
  if (!claimed) {
    await releaseUnspent(slot.reservations, "already_running");
    return { ok: false, error: ALREADY_WRITING };
  }

  await deliverNow(claimed.id);
  return { ok: true, articleId };
}

/**
 * Why the scheduler may not try a failed article again now, or null when it
 * may. Read under lockPace. An article that already counts for today (it
 * failed today) takes no more of the day's pace.
 */
async function automaticRetryRefused(
  tx: Executor,
  websiteId: string,
  articleId: string,
  now: Date = new Date(),
): Promise<string | null> {
  const [tries] = await tx
    .select({
      total: sql<number>`count(*)::int`,
      spent: sql<number>`(count(*) filter (where ${spendReservations.state} = 'consumed'))::int`,
      today: sql<number>`(count(*) filter (where ${spendReservations.countedAt} >= ${utcDayStart(now).toISOString()}::timestamp))::int`,
    })
    .from(spendReservations)
    .where(and(eq(spendReservations.key, autoRetryKey(websiteId)), sql`${spendReservations.metadata} ->> 'articleId' = ${articleId}`));
  if (Number(tries?.spent ?? 0) >= AUTO_RETRIES.spent || Number(tries?.total ?? 0) >= AUTO_RETRIES.total) return RETRIES_USED;

  const [row] = await tx.select({ createdAt: articles.createdAt }).from(articles).where(eq(articles.id, articleId)).limit(1);
  if (!row) return "Article not found";
  const countsToday = row.createdAt >= utcDayStart(now) || Number(tries?.today ?? 0) > 0;
  if (!countsToday && (await startsLeft(websiteId, now, tx)).left === 0) return PACE_REACHED;
  return null;
}

/** An article whose writing failed, tried again by itself: bounded (AUTO_RETRIES), and within the website's pace. */
export async function retryFailedArticle(websiteId: string, articleId: string, now?: Date): Promise<QueueOutcome> {
  const entitled = await isEntitledToSpend(websiteId, { freeArticles: true });
  if (!entitled.ok) return { ok: false, error: entitled.error };
  return requeueArticle({ websiteId, articleId, status: "queued", automatic: true, now });
}
