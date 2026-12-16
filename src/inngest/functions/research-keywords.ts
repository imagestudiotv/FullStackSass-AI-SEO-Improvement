import { and, eq, inArray, sql as raw } from "drizzle-orm";
import { NonRetriableError } from "inngest";

import { inngest } from "@/inngest/client";
import { queueJob } from "@/inngest/send";
import { requireEntitledForSpend } from "@/lib/billing/entitled";
import {
  paidCall,
  releaseUnspent,
  type Reservation,
} from "@/lib/billing/spend-quota";
import { labsMarket } from "@/lib/providers/dataforseo-markets";
import { MODELS } from "@/lib/ai/client";
import { QUALITY_WRITER_MODEL } from "@/lib/ai/article-tasks";
import { db } from "@/lib/db";
import { calendarItems, clusters, keywords, member, notifications, user, websites } from "@/lib/db/schema";
import { articleGuardOn } from "@/lib/articles/article-guard";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { TOPIC_NOTICES, type TopicNotices } from "@/lib/i18n/dec17-articles-topics";
import { recordPipelineEvent, type PipelineEvent } from "@/lib/pipeline-events";
import { businessFactsFor } from "@/lib/quality/facts";
import { isQualityV2 } from "@/lib/quality/switch";
import { articlesStartedEver } from "@/lib/articles/pace";
import { planCalendar, type TitleCheck } from "@/lib/keywords/calendar";
import { keepOffers, LEAD_TOPICS, leadWithOffers, type TermFacts } from "@/lib/keywords/first-topics";
import { articlesToPlan, keptDates, planSchedule, replaceUnstartedPlan } from "@/lib/keywords/replan";
import { clusterKeywords } from "@/lib/keywords/cluster";
import { brandMarks, isBrandSearch } from "@/lib/keywords/brand";
import { DIFFICULTY_COVERAGE, difficultyCoverage, knownDifficulty, rankKeywords, type SearchIntent } from "@/lib/keywords/score";
import { generateSeedKeywords } from "@/lib/keywords/seeds";
import { applyIntents, classifyKeywordIntents, dropOffTopic, providerIntentsTrustworthy, termsToCheckTopic, termsToClassify } from "@/lib/keywords/intent";
import { inferSiteType } from "@/lib/keywords/site-type";
import { foldKeywordVariants, protectedKeywordTerms } from "@/lib/keywords/dedupe";
import { normalizeTerm } from "@/lib/keywords/variants";
import { wordIntents } from "@/lib/keywords/intent-words";
import { admitTopics, businessScope, checkFit, marketRejection, scopeFacts, scopeIsKnown, topicItems, topicTitles, withoutRejected, type FitCheck, type FitDecision, type FitItem } from "@/lib/keywords/topic-fit";
import {
  isEmptyProfile,
  mergeProfile,
  profileFromSignals,
  readSiteProfile,
  saveInferredProfile,
  seedsFromQueries,
  topSearchQueries,
} from "@/lib/keywords/fallback-profile";
import {
  isDataForSeoConfigured,
  keywordIdeas,
  keywordsForSite,
  type KeywordMetrics,
} from "@/lib/providers/dataforseo";
import { checkLimit, PRICING, track, UNLIMITED } from "@/lib/usage";
import { trackTitleRetry } from "@/lib/keywords/title-retry-cost";
import { notify } from "@/lib/notifications/create";
import { FIRST_PLAN_ATTEMPTS, researchRuns } from "@/lib/keywords/first-plan";
import { searchMarket } from "@/lib/keywords/search-market";
import { coveredTopics } from "@/lib/sites/covered";
import { withoutCovered } from "@/lib/sites/covered-match";
import { inventoryDue, refreshSiteInventory } from "@/lib/sites/inventory";

/**
 * Keyword research and content planning.
 *
 * Chain: seeds -> provider metrics -> score -> cluster -> calendar. Each stage
 * is a step so a failure late in the chain replays without re-running the paid
 * calls that already succeeded — clustering failing must not re-bill DataForSEO.
 *
 * Runs WITHOUT DataForSEO credentials: seeds still produce keywords, they just
 * carry no volume or difficulty. That keeps the feature demonstrable before the
 * account exists and degrades to real metrics the moment it does.
 */

/** The run's error when there is nothing to research from: onFailure tells the customer what to fill in. */
const NO_SEEDS = "No keyword seeds: this website has no profile yet, so website analysis must succeed first.";

/**
 * The run's error when no keyword could be checked (safer article rules) and
 * there was nothing to plan without the check: a code, as onFailure tells the
 * customer in their own language.
 */
const TOPICS_NOT_CHECKED = "topics_not_checked: the topic check did not answer, and no keyword could be planned without it";

/** Tells the workspace why there is no new plan, in its owner's language: a notification is stored once, for everyone in it. */
async function notifyNoTopics(organizationId: string, websiteId: string, reason: keyof TopicNotices, options: { once?: boolean } = {}) {
  const [owner] = await db
    .select({ locale: user.locale })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(member.organizationId, organizationId), eq(member.role, "owner")))
    .limit(1);
  const copy = TOPIC_NOTICES[owner?.locale && isLocale(owner.locale) ? owner.locale : DEFAULT_LOCALE][reason];
  const href = `/websites/${websiteId}/${reason === "thinProfile" ? "profile" : "content"}`;
  if (options.once) {
    const [told] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.organizationId, organizationId), eq(notifications.type, "keywords.failed"), eq(notifications.href, href)))
      .limit(1);
    if (told) return;
  }
  await notify({ organizationId, type: "keywords.failed", title: copy.title, body: copy.body, href });
}

export const researchKeywords = inngest.createFunction(
  {
    id: "research-keywords",
    retries: 2,
    triggers: [{ event: "website/research.requested" }],
    // One research run per website: concurrent runs would double-spend and
    // race each other writing the same keyword rows.
    concurrency: { key: "event.data.websiteId", limit: 1 },
    onFailure: async ({ event, error, logger }) => {
      const websiteId = event.data.event.data.websiteId as string;

      logger.error(
        { step: "on-failure", websiteId, reason: error.message },
        "Keyword research failed after all retries",
      );

      await db
        .update(websites)
        .set({ status: "ready", updatedAt: new Date() })
        .where(eq(websites.id, websiteId));

      // Only a run that never reached a paid call gives its slot back.
      await releaseUnspent(
        event.data.event.data.reservations as Reservation[] | undefined,
        "job_failed_before_spend",
      );

      /**
       * Without this the status quietly returns to "ready" and the customer is
       * left believing research ran, with no keywords and no explanation.
       */
      /*
        A first plan RepGet started by itself is tried again by itself
        (first-plan.ts): nothing for the customer to do, until the last try.
        Then nothing more happens by itself, and they are told once; the
        team is told by first-plan-alert.ts.
      */
      if (event.data.event.data.trigger === "first") {
        if ((await researchRuns(websiteId)).spent < FIRST_PLAN_ATTEMPTS) return;
        const reason = error.message.includes(TOPICS_NOT_CHECKED) ? "notChecked" : error.message.includes(NO_SEEDS) ? "thinProfile" : "failed";
        await notifyNoTopics(event.data.event.data.organizationId as string, websiteId, reason, { once: true });
        return;
      }
      if (error.message.includes(TOPICS_NOT_CHECKED)) {
        await notifyNoTopics(event.data.event.data.organizationId as string, websiteId, "notChecked");
        return;
      }
      await notify({
        organizationId: event.data.event.data.organizationId as string,
        type: "keywords.failed",
        title: "Search term research could not be completed",
        body: error.message.slice(0, 200),
        // The content plan screen, where the retry button is - not Website
        // Health, which has nothing to do with research.
        href: `/websites/${websiteId}/content`,
      });
    },
  },
  async ({ event, step, logger, runId }) => {
    const { websiteId, organizationId, reservations, trigger } = event.data as {
      websiteId: string;
      /** The website's owner: whoever pays. */
      organizationId: string;
      reservations?: Reservation[];
      /** "renewal": the month's automatic re-plan (lib/keywords/renewal.ts). "first": a new website's first plan (first-plan.ts). */
      trigger?: "renewal" | "first";
    };

    /*
      Every paid call below re-checks entitlement inside its own step, so a
      retry after cancellation cannot replay an earlier step's cached "yes",
      and spends against the reservation this run was admitted under.
    */
    const spend = <T,>(call: () => Promise<T>) =>
      paidCall(reservations, call, {
        // Research plans the free articles too (lib/billing/free-articles.ts).
        beforeSpend: () => requireEntitledForSpend(websiteId, { freeArticles: true }),
      });

    /** Counts for Admin, once per run and phase: called inside a step, so a replay of the run adds nothing. */
    const note = (code: string, level: PipelineEvent["level"], phase: "keywords" | "topics" | "plan", detail: NonNullable<PipelineEvent["detail"]>) =>
      recordPipelineEvent({ stage: "topics", code, level, websiteId, detail: { phase, ...detail }, ...(runId ? { dedupeKey: `${runId}:topics:${phase}:${code}` } : {}) });

    /** What the topic check could not answer: it used to leave one log line, and the keywords stayed as if they had passed. */
    const noteUnanswered = async (phase: "keywords" | "topics", check: FitCheck, scopeKnown: boolean, of: (decision: FitDecision) => boolean = () => true) => {
      const asked = check.decisions.filter((decision) => of(decision) && decision.by !== "market");
      const answered = asked.filter((decision) => decision.by === "ai").length;
      if (answered === asked.length) return;
      await note(answered === 0 ? "fit_check_unavailable" : "fit_check_partial", "warning", phase, {
        asked: asked.length,
        answered,
        matchedByService: asked.filter((decision) => decision.by === "service_match").length,
        reason: scopeKnown ? (check.modelSkipped ? "failed" : "incomplete") : "no_profile",
        strict,
      });
    };

    /**
     * Structured logs, one per step, so the Inngest timeline explains itself.
     *
     * This is the function behind "Building your content plan…", and when it
     * produced nothing there was no way to tell from the run history whether
     * it had stalled, skipped a stage, or finished empty. Each step now
     * records what it received and what it produced, keyed by `step`, so the
     * stage where the row count goes to zero is visible at a glance.
     */
    logger.info(
      { step: "start", websiteId, organizationId },
      "Keyword research started",
    );

    const site = await step.run("load-profile", async () => {
      const [row] = await db
        .select()
        .from(websites)
        .where(eq(websites.id, websiteId))
        .limit(1);
      if (!row) throw new Error(`Website ${websiteId} not found`);

      await db
        .update(websites)
        .set({ status: "researching", updatedAt: new Date() })
        .where(eq(websites.id, websiteId));

      /**
       * Whether a profile exists, field by field.
       *
       * Seeds are generated from exactly these fields, so an empty profile
       * here is a guaranteed empty run. Logging it before generation means
       * the cause is recorded one step ahead of the symptom.
       */
      logger.info(
        {
          step: "load-profile",
          websiteId,
          brandName: row.brandName ?? null,
          industry: row.industry ?? null,
          country: row.country ?? null,
          language: row.language ?? null,
          hasDescription: Boolean(row.description),
          services: Array.isArray(row.services) ? row.services.length : 0,
          previousStatus: row.status,
        },
        "Profile loaded, status set to researching",
      );
      return row;
    });

    /*
      Quality v2 (lib/quality/switch.ts, REPORT.md Step 2): intent from the
      keyword's own words and every provider label checked; keywords and
      planned topics checked against the business's services and market,
      including the ones earlier runs stored; near-duplicates merged without
      their small words. Off, every step below runs exactly as before.
      `site` came back through JSON on a replay, so its date may be a string.
    */
    const v2 = isQualityV2({ id: websiteId, createdAt: site.createdAt ? new Date(site.createdAt) : null });
    // The topic plan (clustering and the calendar): Opus 5.5 on the quality switch, Sonnet 5 otherwise.
    const plannerModel = v2 ? QUALITY_WRITER_MODEL : MODELS.GENERATION;

    const seeds = await step.run("generate-seeds", async () => {
      let profile = {
        brandName: site.brandName,
        industry: site.industry,
        country: site.country,
        language: site.language,
        description: site.description,
        targetAudience: site.targetAudience,
        services: Array.isArray(site.services)
          ? (site.services as string[])
          : [],
      };

      /*
        A site RepGet could not read (lib/keywords/fallback-profile.ts): the
        profile is built from its address and its Search Console searches, and
        saved where empty, instead of ending the run with nothing to plan.
      */
      let generated = await spend(() => generateSeedKeywords(profile));
      let queries: string[] = [];
      const unread = generated.length === 0 && isEmptyProfile(profile);
      if (unread) {
        // First the site itself again: it may simply not have answered at sign-up.
        try {
          const reread = await spend(() => readSiteProfile(site.url));
          if (reread) {
            const price = PRICING.llm[MODELS.EXTRACTION];
            await track(organizationId, {
              kind: "llm",
              websiteId,
              provider: "anthropic",
              model: MODELS.EXTRACTION,
              costUsd: (reread.textLength / 4 / 1000) * price.inputPer1k + 0.5 * price.outputPer1k,
              metadata: { purpose: "onboarding_extraction", reread: true },
            });
            await saveInferredProfile(websiteId, reread.profile);
            profile = mergeProfile(profile, reread.profile);
            logger.warn({ step: "generate-seeds", websiteId, industry: Boolean(profile.industry) }, "Empty profile - the website was read again");
          }
        } catch (error) {
          logger.warn(
            { step: "generate-seeds", websiteId, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" },
            "The website could not be read again",
          );
        }
      }
      if (unread && isEmptyProfile(profile)) {
        queries = await topSearchQueries(websiteId);
        try {
          const inferred = await spend(() => profileFromSignals({ url: site.url, domain: site.domain, queries }));
          const price = PRICING.llm[MODELS.EXTRACTION];
          await track(organizationId, {
            kind: "llm",
            websiteId,
            provider: "anthropic",
            model: MODELS.EXTRACTION,
            costUsd: 1 * price.inputPer1k + 0.5 * price.outputPer1k,
            metadata: { purpose: "profile_from_signals", queries: queries.length },
          });
          await saveInferredProfile(websiteId, inferred);
          profile = mergeProfile(profile, inferred);
          logger.warn(
            {
              step: "generate-seeds",
              websiteId,
              queries: queries.length,
              industry: Boolean(profile.industry),
              hasDescription: Boolean(profile.description),
              services: profile.services.length,
            },
            "Empty profile - built from the address and Search Console searches",
          );
        } catch (error) {
          logger.warn(
            { step: "generate-seeds", websiteId, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" },
            "Profile from the address and searches could not be built",
          );
        }
      }

      if (unread && !isEmptyProfile(profile)) generated = await spend(() => generateSeedKeywords(profile));
      if (generated.length === 0 && queries.length > 0) {
        generated = seedsFromQueries(queries, profile.brandName);
        logger.warn({ step: "generate-seeds", websiteId, seedCount: generated.length }, "No seeds from the model - using Search Console searches");
      }

      const price = PRICING.llm[MODELS.EXTRACTION];
      await track(organizationId, {
        kind: "llm",
        websiteId,
        provider: "anthropic",
        model: MODELS.EXTRACTION,
        costUsd: 0.5 * price.inputPer1k + 0.7 * price.outputPer1k,
        metadata: { purpose: "keyword_seeds", count: generated.length },
      });

      logger.info(
        {
          step: "generate-seeds",
          websiteId,
          seedCount: generated.length,
          model: MODELS.EXTRACTION,
          sample: generated.slice(0, 5).map((g) => g.term),
        },
        "Seed keywords generated",
      );
      return generated;
    });

    /**
     * No seeds means no profile to work from — FAIL, do not report success.
     *
     * This used to set status "ready" and return `reason: "no_profile"`. The
     * job finished green having written nothing, which is the worst of both
     * outcomes: the content screen polls for keywords that are never coming
     * and spins forever, while the run history shows a success, so nothing
     * anywhere says what went wrong. A customer sat on "Building your content
     * plan…" for twenty minutes on a job that had already finished.
     *
     * Seeds come from the profile that website analysis writes, so an empty
     * list means step one never completed for this site. Marking it "failed"
     * is both true and useful: the UI reads that status to offer a retry, and
     * the error text names the actual cause rather than leaving a blank
     * screen to interpret.
     */
    if (seeds.length === 0) {
      logger.error(
        { step: "generate-seeds", websiteId, seedCount: 0 },
        "No seeds produced - website has no profile, aborting",
      );
      await db
        .update(websites)
        .set({ status: "failed", updatedAt: new Date() })
        .where(eq(websites.id, websiteId));
      throw new NonRetriableError(
        NO_SEEDS,
      );
    }

    /*
      The profile as it is now. generate-seeds may have just filled an empty
      one (lib/keywords/fallback-profile.ts); every step below - the market
      (country and language), the site's own keywords, the brand to leave out -
      must use it. Using the one loaded at the start sent an Italian herbalist's
      seeds to the US English market (2026-11-27: "carmi il dentist").
    */
    const profiled = await step.run("reload-profile", async () => {
      const [row] = await db.select().from(websites).where(eq(websites.id, websiteId)).limit(1);
      /*
        The safer article rules (lib/articles/article-guard.ts), read once and
        kept with the run: only topics decided as fitting are stored and
        planned. Kept here rather than in a step of its own, so a run that was
        under way when this shipped - its copy of this step has no answer -
        ends by the rules and the order of steps it began with.
      */
      return { ...(row ?? site), strictTopics: await articleGuardOn(websiteId) };
    });
    const strict = profiled.strictTopics === true;
    // The topic check is quality v2's, and always part of the safer rules.
    const checked = v2 || strict;

    /**
     * Provider metrics. Skipped entirely when unconfigured, so the pipeline
     * still completes with seed keywords and null metrics rather than failing.
     */
    const metrics = await step.run("fetch-metrics", async () => {
      if (!isDataForSeoConfigured()) {
        /*
          Not an error: the run continues with seed terms and null metrics.
          Logged at warn because the plan it produces is measurably weaker,
          and that is worth knowing when someone asks why volumes are blank.
        */
        logger.warn(
          { step: "fetch-metrics", websiteId, seedCount: seeds.length },
          "DataForSEO not configured - continuing without search volumes",
        );
        return {
          configured: false,
          rows: seeds.map((seed) => ({
            term: seed.term,
            volume: null,
            difficulty: null,
            cpc: null,
            intent: seed.intent as SearchIntent,
            source: "ai_seed",
          })) satisfies KeywordMetrics[],
        };
      }

      /*
        A pair DataForSEO actually has data for. The website's own pair is
        used when it can be; see labsMarket for why it sometimes cannot. On
        the safer rules the market read on the site fills what the profile
        leaves open, another country's figures are recorded as such, and
        with none in the website's language none are asked for.
      */
      const own = strict ? searchMarket(profiled, (await businessFactsFor(websiteId)).market) : null;
      if (strict && own?.substituteFor) await note("market_substitute", "warning", "keywords", { issue: own.substituteFor, substitute: own.location });
      if (strict && !own) {
        await note("market_without_data", "warning", "keywords", { seeds: seeds.length });
        return {
          configured: false,
          rows: seeds.map((seed) => ({
            term: seed.term,
            volume: null,
            difficulty: null,
            cpc: null,
            intent: seed.intent as SearchIntent,
            source: "ai_seed",
          })) satisfies KeywordMetrics[],
        };
      }
      const market = own
        ? { location: own.location, language: own.language, fallback: own.substituteFor ? `${own.substituteFor}; using ${own.location}` : null }
        : labsMarket(profiled.country || "United States", profiled.language || "English");
      const { location, language } = market;
      if (market.fallback) {
        logger.warn(
          { step: "fetch-metrics", websiteId, country: profiled.country, language: profiled.language, location, marketLanguage: language },
          `Keyword market fallback: ${market.fallback}`,
        );
      }

      /**
       * Both provider calls tolerate failure.
       *
       * keywordIdeas used to throw straight out of the step, so any provider
       * problem — an unverified account, an expired card, a 5xx — failed the
       * whole run after three retries and the customer got no plan at all. The
       * seeds are already in hand at this point, so the honest degradation is
       * the same one used when no credentials are configured: keep the terms,
       * lose the volume and difficulty figures.
       */
      const [ideas, ranked] = await spend(() => Promise.all([
        keywordIdeas(
          seeds.map((seed) => seed.term),
          location,
          language,
        ).catch((error) => {
          /*
            logger, not console: a console line is not attached to the run, so
            the reason volumes went missing never reached the timeline that
            would explain it. Provider errors here include an exhausted
            balance, which otherwise looks identical to "no results".
          */
          logger.error(
            { step: "fetch-metrics", websiteId, provider: "dataforseo", call: "keywordIdeas", err: error },
            "keywordIdeas failed - continuing without its metrics",
          );
          return { metrics: [] as KeywordMetrics[], cached: true, failed: true };
        }),
        // Terms the site already ranks for are usually the cheapest wins.
        keywordsForSite(profiled.domain, location, language).catch((error) => {
          logger.error(
            { step: "fetch-metrics", websiteId, provider: "dataforseo", call: "keywordsForSite", domain: profiled.domain, err: error },
            "keywordsForSite failed - continuing without its metrics",
          );
          return { metrics: [] as KeywordMetrics[], cached: true };
        }),
      ]));

      /**
       * Nothing came back from the provider. Fall through to seed-only rows
       * rather than storing an empty keyword set, which would leave the
       * calendar with nothing to plan from.
       */
      if (ideas.metrics.length === 0 && ranked.metrics.length === 0) {
        logger.warn(
          {
            step: "fetch-metrics",
            websiteId,
            provider: "dataforseo",
            location,
            language,
            seedCount: seeds.length,
          },
          "Provider returned no metrics - falling back to seed terms only",
        );
        return {
          configured: false,
          rows: seeds.map((seed) => ({
            term: seed.term,
            volume: null,
            difficulty: null,
            cpc: null,
            intent: seed.intent as SearchIntent,
            source: "ai_seed",
          })) satisfies KeywordMetrics[],
        };
      }

      // Only uncached calls cost money.
      const billable = (ideas.cached ? 0 : 1) + (ranked.cached ? 0 : 1);
      if (billable > 0) {
        await track(organizationId, {
          kind: "seo_api",
          websiteId,
          provider: "dataforseo",
          quantity: billable,
          costUsd: billable * PRICING.seo_api.dataforseoKeywordsPer1kRows.perCall,
          metadata: { purpose: "keyword_research" },
        });
      }

      // Seeds are kept so an intent the provider cannot classify survives.
      const merged = new Map<string, KeywordMetrics>();
      for (const seed of seeds) {
        merged.set(seed.term, {
          term: seed.term,
          volume: null,
          difficulty: null,
          cpc: null,
          intent: seed.intent as SearchIntent,
          source: "ai_seed",
        });
      }
      for (const row of [...ideas.metrics, ...ranked.metrics]) {
        const existing = merged.get(row.term);
        merged.set(row.term, {
          ...row,
          intent: row.intent ?? existing?.intent ?? null,
        });
      }
      const rows = [...merged.values()];
      logger.info(
        {
          step: "fetch-metrics",
          websiteId,
          provider: "dataforseo",
          location,
          language,
          ideaRows: ideas.metrics.length,
          rankedRows: ranked.metrics.length,
          mergedRows: rows.length,
          withVolume: rows.filter((r) => r.volume !== null).length,
          billableCalls: billable,
        },
        "Provider metrics merged",
      );
      return { configured: true, rows };
    });

    /**
     * Intent, as the searcher means it, and the kind of site (lib/keywords/
     * intent.ts): one Haiku call over the keywords whose label is not a
     * provider's measurement - the seeds, the rows the provider left blank,
     * and every row when the provider's labels are all the same (2026-11-27:
     * 257 of 257 "transactional" on a Ukrainian publisher).
     *
     * Only when the provider answered: seed-only rows already carry the seed
     * model's label, and a second opinion on 30 terms is not worth a call.
     * A failure never fails research - the labels it had are kept, minus
     * provider labels that were not trusted.
     *
     * The same call marks each provider idea on- or off-topic for this site
     * (Daniel, 2026-11-27: an interior-design site got articles about irons),
     * and off-topic ideas are dropped here, before scoring and clustering.
     * Never dropped, and so never asked about: the seeds made from the
     * profile, the customer's own keywords and the ones an article or a
     * planned topic targets. Without a key, or when the call fails, nothing is
     * filtered - as before.
     */
    const labelled = await step.run("classify-intent", async () => {
      const profile = {
        brandName: profiled.brandName,
        industry: profiled.industry,
        country: profiled.country,
        language: profiled.language,
        description: profiled.description,
        targetAudience: profiled.targetAudience,
        services: Array.isArray(profiled.services) ? (profiled.services as string[]) : [],
      };
      const fallback = inferSiteType(profile);
      /*
        Quality v2: a keyword whose own words state its intent ("how to",
        "prezzi", "reservar") gets that label, and every other one goes to
        the model, trusted provider labels included (lib/keywords/
        intent-words.ts: the QA site's 10 of 10 "Commercial"). Off, `decided`
        is empty and `base` is the provider's rows as they came.
      */
      const decided = v2 ? wordIntents(metrics.rows.map((row) => row.term), profiled.language) : new Map<string, SearchIntent>();
      const base = v2 ? applyIntents(metrics.rows, decided, new Set()) : metrics.rows;
      const trusted = providerIntentsTrustworthy(metrics.rows);
      const untrusted = () =>
        trusted ? base : base.map((row) => (row.source === "ai_seed" || decided.has(row.term) ? row : { ...row, intent: null }));
      const forIntent = metrics.configured ? termsToClassify(metrics.rows, v2 ? { decided: new Set(decided.keys()) } : undefined) : [];
      // The seeds keep their protection when the provider returned the same term (its row replaced the seed's).
      const protectedTerms = metrics.configured ? await protectedKeywordTerms(websiteId) : new Set<string>();
      for (const seed of seeds) protectedTerms.add(normalizeTerm(seed.term));
      const forTopic = metrics.configured ? termsToCheckTopic(metrics.rows, protectedTerms) : [];
      const sent = [...new Set([...forIntent, ...forTopic])];
      if (sent.length === 0) {
        logger.info({ step: "classify-intent", websiteId, siteType: fallback, classified: 0, providerLabelsTrusted: trusted }, "Intent kept as labelled");
        return { siteType: fallback, rows: untrusted(), classified: 0 };
      }
      try {
        const result = await spend(() => classifyKeywordIntents(profile, sent));
        const price = PRICING.llm[MODELS.EXTRACTION];
        await track(organizationId, {
          kind: "llm",
          websiteId,
          provider: "anthropic",
          model: MODELS.EXTRACTION,
          quantity: result.usage.inputTokens + result.usage.outputTokens,
          costUsd: (result.usage.inputTokens / 1000) * price.inputPer1k + (result.usage.outputTokens / 1000) * price.outputPer1k,
          metadata: { purpose: "keyword_intent", keywords: sent.length, labelled: result.intents.size, offTopic: result.offTopic.size },
        });
        // A term sent only for its topic keeps the provider's (trusted) intent.
        const intentSet = new Set(forIntent);
        const intents = new Map([...result.intents].filter(([term]) => intentSet.has(term)));
        const relevant = dropOffTopic(applyIntents(base, intents, intentSet), result.offTopic, protectedTerms);
        const rows = relevant.rows;
        logger.info(
          {
            step: "classify-intent",
            websiteId,
            siteType: result.siteType,
            inferredSiteType: fallback,
            sent: sent.length,
            classified: result.intents.size,
            providerLabelsTrusted: trusted,
            ...(v2 ? { labelledByWords: decided.size } : {}),
            topicChecked: forTopic.length,
            offTopicDropped: relevant.dropped.length,
            offTopicExamples: relevant.dropped.slice(0, 5),
            intents: Object.fromEntries(
              ["informational", "commercial", "transactional", "navigational"].map((intent) => [intent, rows.filter((row) => row.intent === intent).length]),
            ),
          },
          "Keyword intent classified",
        );
        return { siteType: result.siteType, rows, classified: result.intents.size };
      } catch (error) {
        logger.warn(
          { step: "classify-intent", websiteId, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown", providerLabelsTrusted: trusted },
          "Intent could not be classified - keeping the labels research had",
        );
        return { siteType: fallback, rows: untrusted(), classified: 0 };
      }
    });

    /**
     * Quality v2 only: does each keyword fit the business (lib/keywords/
     * topic-fit.ts)? Its services and its market, from the profile and the
     * business facts sheet. Asked of this run's keywords - the ones the site
     * already ranks for included, which the check above never touches - AND
     * of the ones earlier runs stored, so a site's old list is cleaned on its
     * next run, not only new findings (live test 2026-11-29: a game, the
     * VMAs and US cities among an Italian studio's 671).
     *
     * Never asked about, never removed: the customer's own keywords and the
     * ones an article or a planned topic targets. A stored keyword that does
     * not fit is deleted; a new one is not stored. Each rejection keeps a
     * short reason, in the log and on the call's usage record.
     *
     * Under the safer rules a keyword nobody could check is not stored either,
     * and one stored earlier is left out of this run's plan, not deleted: it
     * may well fit. With nothing else to plan from, the step is tried again.
     */
    const fitted = checked
      ? await step.run("check-fit", async () => {
          const scope = businessScope(profiled, await businessFactsFor(websiteId));
          const guarded = await protectedKeywordTerms(websiteId);
          const open = (term: string) => !guarded.has(normalizeTerm(term));
          const found = new Set(labelled.rows.map((row) => row.term));
          const earlier = await db
            .select({ term: keywords.term, source: keywords.source })
            .from(keywords)
            .where(eq(keywords.websiteId, websiteId));
          const items: FitItem[] = [
            ...labelled.rows.filter((row) => open(row.term)).map((row) => ({ term: row.term })),
            ...earlier.filter((row) => !found.has(row.term) && row.source !== "manual" && open(row.term)).map((row) => ({ term: row.term })),
          ];
          const check: FitCheck = await spend(() => checkFit(scope, items, { strict, siteType: labelled.siteType }));
          const out = new Set(check.rejected.map((entry) => entry.term));
          const unchecked = strict ? check.decisions.filter((decision) => decision.decision === "unchecked").map((decision) => decision.term) : [];
          // Stored rows that do not fit, found again in this run or not (the protected ones were never asked about).
          const removed = earlier.filter((row) => out.has(row.term)).map((row) => row.term);
          if (removed.length > 0) {
            await db.delete(keywords).where(and(eq(keywords.websiteId, websiteId), inArray(keywords.term, removed)));
          }
          // Also for an answer that could not be used: it was paid for.
          if (check.sentToModel > 0 || check.usage.inputTokens + check.usage.outputTokens > 0) {
            const price = PRICING.llm[MODELS.EXTRACTION];
            await track(organizationId, {
              kind: "llm",
              websiteId,
              provider: "anthropic",
              model: MODELS.EXTRACTION,
              quantity: check.usage.inputTokens + check.usage.outputTokens,
              costUsd: (check.usage.inputTokens / 1000) * price.inputPer1k + (check.usage.outputTokens / 1000) * price.outputPer1k,
              metadata: { purpose: "keyword_fit", keywords: check.sentToModel, rejected: check.rejected.slice(0, 50) },
            });
          }
          logger.info(
            {
              step: "check-fit",
              websiteId,
              checked: items.length,
              sentToModel: check.sentToModel,
              modelSkipped: check.modelSkipped,
              rejected: check.rejected.length,
              removedStored: removed.length,
              professional: check.professional.length,
              examples: check.rejected.slice(0, 10),
              professionalExamples: check.professional.slice(0, 10),
              ...(strict ? { unchecked: unchecked.length, uncheckedExamples: unchecked.slice(0, 10) } : {}),
            },
            "Keywords checked against the business's services and market",
          );
          await noteUnanswered("keywords", check, scopeIsKnown(scope));
          if (unchecked.length > 0) {
            await note("topics_unchecked_dropped", "warning", "keywords", { dropped: unchecked.length, of: items.length });
            const nothingElse = !check.decisions.some((decision) => decision.decision === "fits" || decision.decision === "professional") && !earlier.some((row) => row.source === "manual");
            if (nothingElse && scopeIsKnown(scope)) throw new Error(TOPICS_NOT_CHECKED);
          }
          const leftOut = new Set([...out, ...unchecked]);
          return { rows: labelled.rows.filter((row) => !leftOut.has(row.term)), passed: check.passed, professional: check.professional, unchecked };
        })
      : null;
    const relevantRows = fitted ? fitted.rows : labelled.rows;

    /*
      A website's first three articles lead with what the business sells
      (lib/keywords/first-topics.ts). How many of them are still to come - an
      article written and deleted since was one of them - and the business to
      judge by. None left, or a publisher: null, and every step below plans
      exactly as it did. Asked inside the steps, so a replay reads it again.
    */
    const firstArticles = async () => {
      if (labelled.siteType !== "business") return null;
      const left = LEAD_TOPICS - (await articlesStartedEver(websiteId));
      if (left <= 0) return null;
      const scope = businessScope(profiled, await businessFactsFor(websiteId));
      return scopeIsKnown(scope) ? { left, scope } : null;
    };

    const stored = await step.run("score-and-store", async () => {
      /*
        A search that names the website - its own name or a namesake's,
        "image studios santa monica" - is navigational whatever the provider
        labelled it (lib/keywords/brand.ts): scored as such, and kept out of
        the plan below.
      */
      const marks = brandMarks(profiled);
      /*
        One row per search, not per spelling (lib/keywords/dedupe.ts): an
        inflection, typo or reordering of a keyword - found now or stored by an
        earlier run - folds into the most searched form. Before the allowance
        is counted, so a removed duplicate frees its place.
      */
      const folded = await foldKeywordVariants(
        websiteId,
        relevantRows.map((row) => (isBrandSearch(row.term, marks) ? { ...row, intent: "navigational" as const } : row)),
        // Quality v2: "consultants for" / "consultants in" are one search too (lib/keywords/variants.ts).
        v2 ? { language: profiled.language } : undefined,
      );
      if (folded.removed.length + folded.dropped.length > 0) {
        logger.info(
          { step: "score-and-store", websiteId, removed: folded.removed.length, dropped: folded.dropped.length, examples: [...folded.removed, ...folded.dropped].slice(0, 5) },
          "Keyword variants folded into one form",
        );
      }
      // For a publisher, informational searches are the audience, not a penalty (lib/keywords/score.ts).
      const ranked = rankKeywords(folded.rows, labelled.siteType);
      // A difficulty nobody measured is stored as unknown and scored as average: how many of them the order rests on.
      const difficulty = difficultyCoverage(ranked);
      if (ranked.length > 0 && difficulty.measured / ranked.length < DIFFICULTY_COVERAGE) {
        await note("sparse_metrics", "info", "keywords", { measured: difficulty.measured, unmeasured: difficulty.unknown, withVolume: ranked.filter((row) => row.volume !== null).length, provider: metrics.configured });
      }

      const limit = await checkLimit(websiteId, "keywords");

      /**
       * NO PLAN IS A FAILURE, not an allowance of zero.
       *
       * checkLimit answers "no_active_plan" with limit 0, which fell straight
       * into the arithmetic below as an allowance of zero — so the run stored
       * nothing, clustered nothing, planned nothing, and finished GREEN. The
       * content screen then polled forever for keywords that were never
       * coming, while the run history showed a success and three model calls
       * had already been billed.
       *
       * That is the difference this check draws: a plan whose keyword
       * allowance is used up is a legitimate cap and the run carries on with
       * what fits, but a website with no subscription at all should never
       * have reached this function. Saying so loudly means the UI can offer
       * the plan page instead of a spinner.
       *
       * NonRetriableError because no number of retries conjures a
       * subscription. startResearch refuses this case up front now too; this
       * is the backstop for an event sent any other way.
       */
      if (
        limit.reason === "no_active_plan" ||
        limit.reason === "subscription_inactive"
      ) {
        logger.error(
          {
            step: "score-and-store",
            websiteId,
            reason: limit.reason,
            ranked: ranked.length,
          },
          "No active plan - refusing to store zero keywords silently",
        );
        await db
          .update(websites)
          .set({ status: "failed", updatedAt: new Date() })
          .where(eq(websites.id, websiteId));
        throw new NonRetriableError(
          limit.reason === "no_active_plan"
            ? "This website has no subscription, so research cannot be stored. Choose a plan first."
            : "This website's subscription is not active, so research cannot be stored.",
        );
      }

      // The plan's keyword allowance is a cap on what we store, not a failure:
      // research legitimately returns more than a plan covers.
      const allowance =
        limit.limit === UNLIMITED
          ? ranked.length
          : Math.max(limit.limit - limit.used, 0);
      /*
        Searches for a business by name last: the plan leaves them out, and a
        small allowance (Free's 10) spent on them had nothing left to plan.
      */
      const inOrder = [...ranked.filter((k) => k.intent !== "navigational"), ...ranked.filter((k) => k.intent === "navigational")];
      // A small allowance keeps a few terms the business sells: its first articles are planned from them.
      const first = ranked.length > allowance ? await firstArticles() : null;
      const selected = first
        ? keepOffers(inOrder, allowance, LEAD_TOPICS, { scope: first.scope, siteType: labelled.siteType, skip: new Set((fitted?.professional ?? []).map(normalizeTerm)) })
        : inOrder.slice(0, allowance);

      if (selected.length > 0) {
        await db
          .insert(keywords)
          .values(
            selected.map((keyword) => ({
              websiteId,
              term: keyword.term,
              volume: keyword.volume,
              // The provider's "nothing measured" 0 is stored as unknown (lib/keywords/score.ts).
              difficulty: knownDifficulty(keyword.difficulty),
              cpc: keyword.cpc === null ? null : keyword.cpc.toFixed(2),
              intent: keyword.intent,
              priorityScore: keyword.priorityScore,
              source: keyword.source,
            })),
          )
          // Re-running research must refresh metrics, not duplicate rows.
          .onConflictDoUpdate({
            target: [keywords.websiteId, keywords.term],
            set: {
              volume: raw`excluded.volume`,
              difficulty: raw`excluded.difficulty`,
              cpc: raw`excluded.cpc`,
              intent: raw`excluded.intent`,
              priorityScore: raw`excluded.priority_score`,
              updatedAt: new Date(),
            },
          });
      }

      /**
       * `truncatedByPlan` is the field to look at when a customer says they
       * expected more keywords: research legitimately finds more than a plan
       * stores, and this says so explicitly rather than leaving the gap
       * between ranked and stored to be inferred.
       */
      logger.info(
        {
          step: "score-and-store",
          websiteId,
          ranked: ranked.length,
          allowance,
          stored: selected.length,
          truncatedByPlan: ranked.length > selected.length,
          planLimit: limit.limit === UNLIMITED ? "unlimited" : limit.limit,
          planUsed: limit.used,
          siteType: labelled.siteType,
          difficultyMeasured: difficulty.measured,
          difficultyUnknown: difficulty.unknown,
        },
        "Keywords scored and stored",
      );

      return selected.map((keyword) => ({
        term: keyword.term,
        volume: keyword.volume,
        priorityScore: keyword.priorityScore,
        intent: keyword.intent,
      }));
    });

    const grouped = await step.run("cluster", async () => {
      /**
       * EVERY keyword on the website, not only the ones this run found.
       *
       * Clustering used to read `stored`, which is this run's output alone.
       * Terms the customer typed themselves therefore never reached it: they
       * sat in the table, outside every cluster, and so outside the content
       * plan that is built from the clusters — which is the one thing adding
       * them was supposed to achieve.
       *
       * Reading the table instead means a manual term is clustered like any
       * other. It has no volume or score of its own, which is fine: the model
       * groups on meaning, and the metrics only order what it returns.
       */
      const onSite = await db
        .select({
          term: keywords.term,
          volume: keywords.volume,
          priorityScore: keywords.priorityScore,
          intent: keywords.intent,
          source: keywords.source,
        })
        .from(keywords)
        .where(eq(keywords.websiteId, websiteId));
      // Safer rules: a stored keyword the topic check could not judge waits for the next run. The customer's own never do.
      const unchecked = new Set((fitted?.unchecked ?? []).map(normalizeTerm));
      const everything = unchecked.size > 0 ? onSite.filter((keyword) => keyword.source === "manual" || !unchecked.has(normalizeTerm(keyword.term))) : onSite;
      if (strict && everything.length === 0) return [];

      /*
        Not searches for a business by name (lib/keywords/brand.ts): the
        provider's navigational terms, and any that name the website or a
        namesake - including ones stored by an earlier run under another
        label. They stay in the keyword list; only the automatic plan skips
        them. A term the customer typed in is theirs to plan, so it stays.
      */
      const marks = brandMarks(profiled);
      const plannable = everything.filter(
        (keyword) => keyword.source === "manual" || (keyword.intent !== "navigational" && !isBrandSearch(keyword.term, marks)),
      );
      // Nothing else at all (a plan spent on business names): a plan around those is better than none.
      const all = plannable.length > 0 ? plannable : everything;

      /*
        A manually added term has no priority score — nothing measured it.
        Zero rather than null so it still clusters: the score only orders the
        list shown to the model, and excluding these would put us back where
        we started.
      */
      /**
       * How many topics to aim for: the plan's article allowance.
       *
       * Clustering used to prefer 5-15 topics whatever the plan, and the
       * calendar took one article per topic — so every subscription produced
       * at most fifteen articles. Telling it what the plan needs is half the
       * fix; the calendar filling each topic with several angles is the
       * other half. Read here rather than in the calendar step because the
       * shape of the clusters has to know it first.
       */
      const articles = await checkLimit(websiteId, "articles");
      // The plan's monthly allowance, also in the free trial (lib/usage-shared.ts monthlyLimit).
      const monthly = articles.monthlyLimit ?? articles.limit;
      const target = monthly === UNLIMITED ? 12 : monthly;
      // For the first articles the same call also names the terms the business sells.
      const first = await firstArticles();

      const result = await spend(() =>
        clusterKeywords(
          all.map((keyword) => ({
            ...keyword,
            priorityScore: keyword.priorityScore ?? 0,
          })),
          target,
          plannerModel,
          first ? scopeFacts(first.scope) : null,
          strict ? { language: profiled.language } : undefined,
        ),
      );

      const price = PRICING.llm[plannerModel];
      await track(organizationId, {
        kind: "llm",
        websiteId,
        provider: "anthropic",
        model: plannerModel,
        costUsd: 1.5 * price.inputPer1k + 1.5 * price.outputPer1k,
        metadata: { purpose: "keyword_clustering", clusters: result.length },
      });

      logger.info(
        {
          step: "cluster",
          websiteId,
          // Everything on the site, including manually added terms.
          inputKeywords: all.length,
          // Searches for a business by name, left out of the plan.
          businessNameSearches: everything.length - all.length,
          clusterCount: result.length,
          model: plannerModel,
          names: result.slice(0, 8).map((c) => c.name),
        },
        "Keywords clustered",
      );
      return result;
    });

    /**
     * Quality v2: every keyword a topic may be planned on fits one of the
     * business's services and its market (lib/keywords/topic-fit.ts) -
     * live test 2026-11-29: "renting a photo studio in New York" for a studio
     * in Italy. What check-fit already passed in this run is only given the
     * free market pass again; the rest (keywords the check never asks about,
     * such as one an earlier topic targets) goes to the model. The customer's
     * own keywords are theirs to plan. Rejected keywords are not planned; a
     * topic loses its pillar to its next keyword, or is not planned at all.
     *
     * Under the safer rules it runs BEFORE the topics are saved: later plans
     * are refilled from the saved ones (lib/plans/free-flow-plan.ts). The
     * topics' names are checked with it, only what was decided as fitting
     * stays, and the customer's own keywords are asked about too - kept
     * whatever the answer, with the risky ones on record.
     */
    const checkTopics = () =>
      step.run("check-topics", async () => {
        const scope = businessScope(profiled, await businessFactsFor(websiteId));
        const typed = new Set(
          (await db
            .select({ term: keywords.term })
            .from(keywords)
            .where(and(eq(keywords.websiteId, websiteId), eq(keywords.source, "manual")))).map((row) => normalizeTerm(row.term)),
        );
        const passed = new Set(fitted?.passed ?? []);
        const items: FitItem[] = strict ? topicItems(grouped, passed) : [];
        if (!strict) {
          for (const cluster of grouped) {
            for (const term of new Set([cluster.pillarKeyword, ...cluster.terms])) {
              if (!typed.has(normalizeTerm(term))) items.push({ term, topic: cluster.name, freeOnly: passed.has(term) });
            }
          }
        }
        const check: FitCheck = await spend(() => checkFit(scope, items, { strict, siteType: labelled.siteType }));
        const admitted = strict ? admitTopics(grouped, check, typed) : null;
        if (check.sentToModel > 0 || check.usage.inputTokens + check.usage.outputTokens > 0) {
          const price = PRICING.llm[MODELS.EXTRACTION];
          await track(organizationId, {
            kind: "llm",
            websiteId,
            provider: "anthropic",
            model: MODELS.EXTRACTION,
            quantity: check.usage.inputTokens + check.usage.outputTokens,
            costUsd: (check.usage.inputTokens / 1000) * price.inputPer1k + (check.usage.outputTokens / 1000) * price.outputPer1k,
            metadata: { purpose: "topic_fit", keywords: check.sentToModel, rejected: check.rejected.slice(0, 50), ...(admitted?.riskyTyped.length ? { riskyTyped: admitted.riskyTyped.slice(0, 50) } : {}) },
          });
        }
        logger.info(
          {
            step: "check-topics",
            websiteId,
            checked: items.length,
            sentToModel: check.sentToModel,
            modelSkipped: check.modelSkipped,
            rejected: check.rejected.length,
            professional: check.professional.length,
            examples: check.rejected.slice(0, 10),
            ...(admitted ? { unchecked: admitted.unchecked.length, riskyTyped: admitted.riskyTyped.length, topics: admitted.clusters.length } : {}),
          },
          "Topics checked against the business's services and market",
        );
        // A topic's name is not counted: without an answer it only gives way to its keyword.
        const searched = new Set(grouped.flatMap((cluster) => [cluster.pillarKeyword, ...cluster.terms]));
        await noteUnanswered("topics", check, scopeIsKnown(scope), (decision) => searched.has(decision.term));
        if (!admitted) return { scope, rejected: check.rejected, professional: check.professional, clusters: null };

        if (admitted.riskyTyped.length > 0) await note("typed_topics_risky", "info", "topics", { risky: admitted.riskyTyped.length, typed: typed.size });
        if (admitted.unchecked.length > 0) {
          await note("topics_unchecked_dropped", "warning", "topics", { dropped: admitted.unchecked.length, of: searched.size });
          if (admitted.clusters.length === 0 && scopeIsKnown(scope)) throw new Error(TOPICS_NOT_CHECKED);
        }
        // The customer's own keywords are not rationed as "for professionals": they never were.
        return { scope, rejected: check.rejected, professional: check.professional.filter((term) => !typed.has(normalizeTerm(term))), clusters: admitted.clusters };
      });
    const beforeSaving = strict ? await checkTopics() : null;
    const topicsToSave = beforeSaving?.clusters ?? grouped;

    /*
      Safer rules: nothing may be planned, and asking again would not change
      it. The run ends here, with the reason and what to do, and the plan the
      website already has stays. It used to end as a success with an empty one.
    */
    if (strict && topicsToSave.length === 0) {
      const reason = await step.run("finish-without-topics", async () => {
        const thin = !scopeIsKnown(businessScope(profiled, await businessFactsFor(websiteId)));
        await db.update(websites).set({ status: "ready", updatedAt: new Date() }).where(eq(websites.id, websiteId));
        // Judged, and none fits: the topics an earlier run saved are not refilled from either.
        if (!thin) await db.delete(clusters).where(eq(clusters.websiteId, websiteId));
        await note("no_topic_fits", "warning", "plan", { reason: thin ? "thin_profile" : "none_fit", found: metrics.rows.length, stored: stored.length });
        // A first plan is tried again by itself (first-plan.ts): said once, not after every try.
        await notifyNoTopics(organizationId, websiteId, thin ? "thinProfile" : "noneFit", { once: trigger === "first" });
        logger.warn({ step: "finish-without-topics", websiteId, thinProfile: thin, stored: stored.length }, "No keyword may be planned - ending with the reason");
        return thin ? "thin_profile" : "none_fit";
      });
      return { websiteId, keywords: stored.length, clusters: 0, articles: 0, metricsFromProvider: metrics.configured, reason };
    }

    await step.run("save-clusters", async () => {
      // Replaced wholesale: clusters are derived, and a re-run should not leave
      // stale groupings behind. Keywords survive via ON DELETE SET NULL.
      await db.delete(clusters).where(eq(clusters.websiteId, websiteId));

      for (const group of topicsToSave) {
        const [row] = await db
          .insert(clusters)
          .values({
            websiteId,
            name: group.name,
            pillarKeyword: group.pillarKeyword,
          })
          .returning({ id: clusters.id });

        // inArray, not a raw `any(...)`: passing a JS array into raw SQL sends
        // it as a scalar and Postgres rejects it with "op ANY/ALL (array)
        // requires array on right side", leaving every keyword unclustered.
        if (group.terms.length > 0) {
          await db
            .update(keywords)
            .set({ clusterId: row.id })
            .where(
              and(
                eq(keywords.websiteId, websiteId),
                inArray(keywords.term, group.terms),
              ),
            );
        }
      }
    });

    /*
      What the site's own blog already has (lib/sites/inventory.ts), read
      when the daily copy is missing or old: the plan below moves on to new
      ideas (client, 2026-10-20, Image Studio). A site without a public
      WordPress API answers in one request and is asked again weekly.
    */
    await step.run("site-inventory", async () => {
      const [row] = await db
        .select({ inventoryCheckedAt: websites.inventoryCheckedAt, inventoryStatus: websites.inventoryStatus })
        .from(websites)
        .where(eq(websites.id, websiteId))
        .limit(1);
      if (!row || !inventoryDue(row)) return { read: false };
      // Reading the site helps the plan; failing to read it must not lose one already paid for.
      try {
        return { read: true, ...(await refreshSiteInventory(websiteId)) };
      } catch (error) {
        logger.warn({ step: "site-inventory", websiteId, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" }, "The site's own posts could not be read - planning without them");
        return { read: false };
      }
    });

    const topicCheck = beforeSaving ?? (v2 ? await checkTopics() : null);
    /*
      Quality v2: keywords for professionals (topic-fit.ts) stay, for
      expertise, but the planner gives them at most one article in five and
      never the first (dealSlots, lib/keywords/calendar.ts). Owner decision
      2026-12-01.
    */
    const professional = [...(fitted?.professional ?? []), ...(topicCheck?.professional ?? [])].map(normalizeTerm);
    const plannable =
      topicCheck && !strict
        ? withoutRejected(grouped, new Set(topicCheck.rejected.map((entry) => normalizeTerm(entry.term)))).clusters
        : topicsToSave;

    const planned = await step.run("plan-calendar", async () => {
      /**
       * Only what is left of this month, around what is kept.
       *
       * This planned the plan's FULL monthly allowance from today on every
       * run, on top of the articles already written - adding keywords on the
       * 13th of a 30-a-month plan put 30 more on the calendar beside the 12
       * already out. See lib/keywords/replan.ts.
       */
      const allowance = await articlesToPlan(websiteId);
      if (allowance.count === 0) {
        logger.info(
          { step: "plan-calendar", websiteId, planLimit: allowance.limit, planUsed: allowance.used },
          "No articles left this month - nothing new to plan",
        );
        return [];
      }
      const occupied = await keptDates(websiteId);
      const layout = await planSchedule(websiteId);

      const intents = new Map(
        stored
          .filter((keyword) => keyword.intent !== null)
          .map((keyword) => [keyword.term, keyword.intent as string]),
      );

      /*
        Not what is already covered (client, 2026-10-20: "it should search
        for the actual blog posts first, and come with a new article idea"):
        keywords the site's own articles or RepGet's earlier ones are about
        are left out, and the titles the blog has go to the planner so the new
        ones take another angle (lib/sites/covered.ts).
      */
      const covered = await coveredTopics(websiteId);
      let fresh = withoutCovered(plannable, covered);
      /*
        Everything left out: a small plan (Free keeps 10 search terms) on a
        site whose blog already has an article on each. No plan at all was the
        answer, and a website that never got its first article. Only what
        RepGet itself wrote is then left out; the planner still sees the
        site's own titles and takes another angle. Not on the safer rules:
        a covered topic does not come back, and the plan there is stays.
      */
      if (!strict && fresh.clusters.length === 0 && plannable.length > 0) {
        fresh = withoutCovered(plannable, { ...covered, siteTitles: [] });
        logger.warn({ step: "plan-calendar", websiteId, clusters: plannable.length, replanned: fresh.clusters.length }, "The site's own articles cover every keyword - planning other angles on them");
      }
      if (fresh.dropped.length > 0) {
        logger.info({ step: "plan-calendar", websiteId, covered: fresh.dropped.length, examples: fresh.dropped.slice(0, 5) }, "Keywords the site already covers were left out of the plan");
      }
      // Nothing to ask the planner, and no call to record.
      if (strict && fresh.clusters.length === 0) {
        await note("all_topics_covered", "warning", "plan", { covered: fresh.dropped.length });
        return [];
      }

      // The website's first articles lead with what it sells; everything after them is dealt as before.
      const first = await firstArticles();
      let topics = fresh.clusters;
      if (first) {
        const rows = await db
          .select({ term: keywords.term, intent: keywords.intent, score: keywords.priorityScore, source: keywords.source })
          .from(keywords)
          .where(eq(keywords.websiteId, websiteId));
        const facts: TermFacts = new Map(rows.map((row) => [normalizeTerm(row.term), { intent: row.intent, score: row.score, manual: row.source === "manual" }]));
        // A topic already written whose article is gone was deleted by the customer: not the next first article.
        const gone = await db
          .select({ keyword: calendarItems.targetKeyword })
          .from(calendarItems)
          .where(and(eq(calendarItems.websiteId, websiteId), eq(calendarItems.status, "generated"), raw`not exists (select 1 from articles ga where ga.calendar_item_id = calendar_items.id)`));
        const skip = new Set([...professional, ...gone.flatMap((item) => (item.keyword ? [normalizeTerm(item.keyword)] : []))]);
        topics = leadWithOffers(fresh.clusters, first.left, { scope: first.scope, siteType: labelled.siteType, facts, skip });
        logger.info(
          { step: "plan-calendar", websiteId, firstArticlesLeft: first.left, lead: topics.slice(0, first.left).map((topic) => topic.pillarKeyword), before: fresh.clusters.slice(0, first.left).map((topic) => topic.pillarKeyword) },
          "First articles lead with what the business sells",
        );
      }

      const titleChecks: TitleCheck[] = [];
      const titled = await spend(() =>
        planCalendar(topics, allowance.count, intents, {
          perMonth: allowance.perMonth,
          occupied,
          ...layout,
          existingTitles: [...covered.siteTitles, ...covered.writtenTitles],
          // Written and checked in the website's content language (calendar.ts languageRule, title-language.ts).
          language: profiled.language,
          brandName: profiled.brandName,
          onTitleCheck: (check) => titleChecks.push(check),
          model: plannerModel,
          ...(strict ? { guarded: true } : {}),
          ...(professional.length > 0 ? { professional: new Set(professional) } : {}),
        }),
      );
      /*
        Quality v2: a title that wanders outside the market its keyword is in
        ("... in New York" on an Italian keyword) falls back to the keyword,
        as a title the planner left out does (lib/keywords/calendar.ts). Under
        the safer rules another town of the same country counts too, and
        neither those titles nor a raw search become the title (topicTitles).
      */
      const scope = topicCheck?.scope;
      const inMarket = (article: (typeof titled)[number]) =>
        scope && marketRejection(article.title, scope) && !marketRejection(article.targetKeyword, scope) ? { ...article, title: article.targetKeyword } : article;
      const articles = strict && scope ? topicTitles(titled, scope, profiled.language) : titled.map(inMarket);

      const price = PRICING.llm[plannerModel];
      await track(organizationId, {
        kind: "llm",
        websiteId,
        provider: "anthropic",
        model: plannerModel,
        costUsd: 0.5 * price.inputPer1k + 0.5 * price.outputPer1k,
        metadata: { purpose: "calendar_planning", articles: articles.length },
      });
      await trackTitleRetry(organizationId, websiteId, plannerModel, titleChecks[0] ?? null);
      if (titleChecks[0]) logger.info({ step: "plan-calendar", websiteId, titleCheck: titleChecks[0] }, "Titles checked against the website's language");

      logger.info(
        {
          step: "plan-calendar",
          websiteId,
          clusterCount: plannable.length,
          remaining: allowance.count,
          perMonth: allowance.perMonth,
          keptFromToday: occupied.length,
          planLimit: allowance.limit,
          planUsed: allowance.used,
          plannedArticles: articles.length,
          forProfessionals: articles.filter((article) => professional.includes(normalizeTerm(article.targetKeyword))).length,
        },
        "Content calendar planned",
      );
      return articles;
    });

    const saved = await step.run("save-calendar", async () => {
      /**
       * Only items no article has started are replaced: anything queued,
       * being written, drafted or published survives a re-plan. The
       * allowance is re-counted under the lock, in case the scheduler started
       * one in the meantime. See replaceUnstartedPlan.
       */
      const result = await replaceUnstartedPlan(websiteId, planned);

      /**
       * "ready" whether or not anything was saved. A run that finished with
       * nothing new to plan left the row on "researching" once - the state the
       * content screen treats as "still working" - and the spinner never
       * stopped. The research did complete and the keywords are stored.
       */
      await db
        .update(websites)
        .set({ status: "ready", updatedAt: new Date() })
        .where(eq(websites.id, websiteId));

      if (result.saved === 0) {
        /*
          Expected when the month's articles are all used. Otherwise an empty
          plan is worth a warning: the run completed, but produced nothing.
        */
        logger[result.usedUp ? "info" : "warn"](
          { step: "save-calendar", websiteId, savedItems: 0, usedUp: result.usedUp },
          result.usedUp
            ? "This month's articles are all used - nothing new planned"
            : "No calendar items to save - nothing new planned",
        );
      } else {
        logger.info(
          {
            step: "save-calendar",
            websiteId,
            savedItems: result.saved,
            trimmed: planned.length - result.saved,
            firstScheduledFor: planned[0]?.scheduledFor ?? null,
            lastScheduledFor: planned[result.saved - 1]?.scheduledFor ?? null,
          },
          "Calendar saved, status set to ready",
        );
      }
      return result;
    });

    await step.run("notify-ready", async () => {
      // An empty plan is not "ready". Used-up articles are said below.
      if (saved.saved === 0 && !saved.usedUp) {
        await notifyNoTopics(organizationId, websiteId, "nothingNew", { once: trigger === "first" });
        return;
      }
      const planned = `${saved.saved} ${saved.saved === 1 ? "article" : "articles"} planned`;
      await notify({
        organizationId,
        type: "keywords.ready",
        /*
          A renewal run starts with nobody pressing anything, so it says what
          it was: otherwise "your search terms are ready" arrives out of the
          blue, about research the customer never asked for.
        */
        title:
          trigger === "renewal" && saved.saved > 0
            ? "Your content plan for the new month is ready"
            : "Your search terms are ready",
        body: saved.usedUp
          ? `${stored.length} terms found. This month's articles have all been used, so nothing new was planned - your content plan is rebuilt automatically when your plan renews.`
          : trigger === "renewal"
            ? `Your plan has renewed: ${planned}, with search terms refreshed (${stored.length} found).`
            : `${stored.length} terms found, and ${planned}.`,
        href: `/websites/${websiteId}`,
      });
    });

    /**
     * Start writing now rather than at tomorrow's cron.
     *
     * The scheduler runs once a day at 06:00 UTC. Without this, a customer
     * who paid at 11am had a planned calendar and an empty Articles page
     * until the following morning - nineteen hours of nothing, on the screen
     * they judge the product by. The client asked for the opposite: "we want
     * it like instant, in this way people can start using instantly this
     * feature."
     *
     * Nothing about the scheduler changes. It picks up whatever is due inside
     * its look-ahead window, which now includes today's first article because
     * planCalendar dates it now; this event just means it runs within seconds
     * of the plan existing instead of waiting for the clock.
     *
     * queueJob rather than step.sendEvent, matching every other caller in
     * this codebase: it swallows an unreachable queue rather than failing the
     * run. The research genuinely succeeded and the keywords and calendar are
     * stored - losing the kick costs a delay until the next cron, where
     * throwing here would cost the whole plan.
     */
    await step.run("start-writing", async () => {
      if (saved.saved === 0) {
        logger.info(
          { step: "start-writing", websiteId, plannedArticles: 0 },
          "Nothing planned - not waking the scheduler",
        );
        return;
      }

      /*
        The scheduler ignores this payload - it scans every website with
        something due, which is deliberate: the same run also releases
        drafts whose day has arrived on OTHER sites. The ids are carried
        anyway so the Inngest timeline says which signup triggered the run.
      */
      const sent = await queueJob({
        name: "articles/scheduled.requested",
        data: { websiteId, organizationId },
      });

      logger.info(
        { step: "start-writing", websiteId, plannedArticles: saved.saved, sent },
        sent
          ? "Scheduler woken - the first articles start now"
          : "Could not wake the scheduler - the daily run will pick these up",
      );
    });

    /**
     * The one line that answers "did this run actually produce a plan".
     *
     * Every count that matters, in a single record: if any of them is zero
     * the earlier step logs say which stage lost them.
     */
    logger.info(
      {
        step: "done",
        websiteId,
        keywords: stored.length,
        clusters: grouped.length,
        articles: saved.saved,
        metricsFromProvider: metrics.configured,
      },
      "Keyword research complete",
    );

    return {
      websiteId,
      keywords: stored.length,
      clusters: grouped.length,
      articles: saved.saved,
      metricsFromProvider: metrics.configured,
    };
  },
);
