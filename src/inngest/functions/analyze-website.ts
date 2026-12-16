import { and, eq } from "drizzle-orm";
import { NonRetriableError } from "inngest";

import { inngest } from "@/inngest/client";
import { MODELS } from "@/lib/ai/client";
import {
  paidCall,
  releaseUnspent,
  type Reservation,
} from "@/lib/billing/spend-quota";
import { db } from "@/lib/db";
import { planFirstIfDue } from "@/lib/keywords/first-plan";
import { startFreeAutomatically } from "@/lib/plans/auto-free";
import { QUESTIONS_WAIT_MS } from "@/lib/quality/questions";
import { businessSheets, competitors, pages, websites } from "@/lib/db/schema";
import { keepLiveDomains } from "@/lib/websites/verify-domain";
import { PRICING, track } from "@/lib/usage";
import { recordPipelineEvent, type PipelineEvent } from "@/lib/pipeline-events";
import { effectiveMarket } from "@/lib/providers/dataforseo-markets";
import { CrawlError, isTransient, readProblemOf, snapshotProblem } from "@/lib/websites/crawl";
import { fetchHomepageOrPublic } from "@/lib/websites/public-read";
import { cleanDomain, extractProfile } from "@/lib/websites/extract";
import { isPublicWebsiteUrl } from "@/lib/websites/url";
import { GOOGLE_LOCAL_SOURCE } from "@/lib/geo/competitor-sources";
import { lookUpGoogle, profileFromPages, storeSiteRead } from "@/lib/quality/analysis";
import { onlyHomepageReason, readSite } from "@/lib/quality/site-reader";
import { isQualityV2 } from "@/lib/quality/switch";
import { articleGuardOn } from "@/lib/articles/article-guard";
import { siteScope } from "@/lib/articles/link-guard";
import { sitemapCandidates } from "@/lib/articles/link-inventory";
import { discoverSitePages } from "@/lib/articles/site-pages";
import { guessMark, isEmptyProfile, profileIsGuess } from "@/lib/keywords/fallback-profile";
import { ensureClubProfileForWebsite } from "@/lib/club/profiles";
import { fillProfileImagesFromSite } from "@/lib/club/funnel";

/**
 * Website onboarding analysis: fetch the homepage, extract a profile, save it.
 *
 * Split into steps because Inngest memoises each one. A failure in extraction
 * replays the function from the top but returns the fetch's stored result
 * instead of re-running it, so a retry does not re-crawl the customer's site
 * or re-bill the model call that already succeeded.
 *
 * What was read, refused or skipped is recorded as pipeline events (stage
 * "analysis"), so "only the homepage was read" says why. The newest of
 * homepage_read, homepage_thin and site_not_read is the website's reading
 * state; the Business settings page explains it to the customer.
 */

/** No sitemap file is asked for after this long when the key pages are looked for (the wider reading). */
const SITEMAP_TIME_MS = 12_000;

/**
 * Marks the saved profile as a guess (lib/keywords/fallback-profile.ts): the
 * homepage gave no text and no other page was read, so it rests on a title
 * and an address. The customer is asked to check it.
 */
async function markProfileAsGuess(websiteId: string): Promise<void> {
  const [saved] = await db
    .select({ industry: websites.industry, country: websites.country, description: websites.description, services: websites.services })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!saved) return;
  const profileModel = guessMark(saved);
  await db
    .insert(businessSheets)
    .values({ websiteId, profileModel })
    .onConflictDoUpdate({ target: businessSheets.websiteId, set: { profileModel, updatedAt: new Date() } });
}

export const analyzeWebsite = inngest.createFunction(
  {
    id: "analyze-website",
    retries: 2,
    triggers: [{ event: "website/analyze.requested" }],
    // One analysis per website at a time; a double-click must not double-spend.
    concurrency: { key: "event.data.websiteId", limit: 1 },
    onFailure: async ({ event, error, logger }) => {
      // Runs after retries are exhausted, so the row never sticks on
      // "crawling" and the UI can offer a retry.
      const websiteId = event.data.event.data.websiteId as string;

      /*
        The terminal record for this website: every retry is spent and the
        row is now "failed". Logged with the same `websiteId` field as the
        rest of the function so one filter shows the whole history.
      */
      logger.error(
        { step: "on-failure", websiteId, reason: error.message },
        "Analysis failed after all retries - website marked failed",
      );
      const failedRun = event.data.run_id as string | undefined;
      await recordPipelineEvent({
        stage: "analysis", code: "analysis_failed", level: "error", websiteId,
        ...(failedRun ? { dedupeKey: `${failedRun}:analysis:analysis_failed` } : {}),
      });

      await db
        .update(websites)
        .set({ status: "failed", updatedAt: new Date() })
        .where(eq(websites.id, websiteId));

      /*
        Only an analysis that never reached the model hands its slot back. One
        that paid for extraction and failed afterwards has spent it.
      */
      await releaseUnspent(
        event.data.event.data.reservations as Reservation[] | undefined,
        "job_failed_before_spend",
      );
    },
  },
  async ({ event, step, logger, runId }) => {
    const { websiteId, organizationId, reservations } = event.data as {
      websiteId: string;
      /** The website's owner: whoever pays. */
      organizationId: string;
      reservations?: Reservation[];
    };

    /**
     * Logged as an OBJECT, not an interpolated string.
     *
     * Inngest indexes the fields of a structured log, so `websiteId` becomes
     * something you can filter a run list by. A template string collapses the
     * same information into prose that can only be eyeballed, which is no use
     * when the question is "what happened to this one site".
     *
     * Every log line in this function carries `step`, so the run timeline
     * reads as a sequence: which stage was reached, and what it produced.
     */
    logger.info({ step: "start", websiteId, organizationId }, "Analysis started");

    /** Fixed codes and counts only, once per run (lib/pipeline-events.ts). Never throws. */
    const record = (code: string, level: PipelineEvent["level"], detail: PipelineEvent["detail"] = {}) =>
      recordPipelineEvent({ stage: "analysis", code, level, websiteId, detail, ...(runId ? { dedupeKey: `${runId}:analysis:${code}` } : {}) });

    const site = await step.run("load-website", async () => {
      const [found] = await db
        .select({ id: websites.id, url: websites.url, domain: websites.domain, sitemapUrl: websites.sitemapUrl, createdAt: websites.createdAt })
        .from(websites)
        .where(eq(websites.id, websiteId))
        .limit(1);
      if (!found) throw new Error(`Website ${websiteId} not found`);
      /*
        Quality v2 (lib/quality/switch.ts), decided once per run: every later
        step reads this, so a run never mixes the two pipelines. Off - the
        default - is today's analysis, step for step.

        `guarded`: the safer article writer (lib/articles/article-guard.ts),
        read once per run too. On: more of the site is read (shops, missing
        kinds of pages, one more try), and what the owner set is kept.
      */
      const guarded = await articleGuardOn(websiteId);
      const row = { id: found.id, url: found.url, domain: found.domain, sitemapUrl: found.sitemapUrl, quality: isQualityV2(found), guarded };

      await db
        .update(websites)
        .set({ status: "crawling", updatedAt: new Date() })
        .where(eq(websites.id, websiteId));

      logger.info(
        { step: "load-website", websiteId, url: row.url },
        "Website loaded, status set to crawling",
      );
      return row;
    });

    const snapshot = await step.run("fetch-homepage", async () => {
      const startedAt = Date.now();
      try {
        // Re-validated per redirect hop: an open redirect on the customer's
        // site must not walk us onto a private address.
        /*
          A site that refuses automated visitors (403, a challenge) is read
          from its public WordPress API or feed instead, when it has one
          (lib/websites/public-read.ts); page.readFrom says so.
        */
        const page = await fetchHomepageOrPublic(site.url, isPublicWebsiteUrl, { wide: site.guarded });
        const problem = snapshotProblem(page);
        await record(problem ? "homepage_thin" : "homepage_read", problem ? "warning" : "info", {
          reason: problem, words: page.wordCount, links: page.internalUrls.length, from: page.readFrom ?? "page",
        });

        /**
         * The shape of what came back, not just "ok".
         *
         * A crawl can succeed and still be useless — a 200 that is a cookie
         * wall or a JS shell returns almost no text, and the profile
         * extracted from it is thin for reasons nothing downstream explains.
         * Recording wordCount and htmlBytes here makes that visible at the
         * point it happens rather than three steps later.
         */
        logger.info(
          {
            step: "fetch-homepage",
            websiteId,
            url: site.url,
            finalUrl: page.finalUrl,
            statusCode: page.statusCode,
            wordCount: page.wordCount,
            htmlBytes: page.htmlBytes,
            readFrom: page.readFrom ?? "page",
            internalLinks: page.internalLinks.length,
            durationMs: Date.now() - startedAt,
          },
          "Homepage fetched",
        );
        return page;
      } catch (error) {
        if (error instanceof CrawlError) {
          /**
           * The KIND of failure, as its own field.
           *
           * This is the line that would have answered the imagestudio.com
           * outage in seconds instead of days: the run history showed only
           * "The site returned 403" with no indication of whether the site
           * was down, blocking us, or unreachable — and the site loaded fine
           * in every browser. `kind` separates those cases, and durationMs
           * distinguishes an instant refusal from a timeout.
           */
          logger.error(
            {
              step: "fetch-homepage",
              websiteId,
              url: site.url,
              kind: error.kind,
              reason: error.message,
              durationMs: Date.now() - startedAt,
            },
            "Crawl failed",
          );
          await record("site_not_read", "error", { reason: readProblemOf(error), status: error.status ?? null });

          /*
            Not while another try is coming: the customer read "failed" and
            pressed "Try again" on an analysis that was still going. After the
            last try onFailure says it.
          */
          if (!isTransient(error)) {
            await db
              .update(websites)
              .set({ status: "failed", updatedAt: new Date() })
              .where(eq(websites.id, websiteId));
          }

          /**
           * A REFUSAL IS PERMANENT. DO NOT RETRY IT.
           *
           * 401/403/451 are the site deciding not to serve us, and sites run
           * by enterprise bot management — DataDome, Akamai, Cloudflare Bot
           * Management — refuse every automated client on principle:
           * hermes.com and rolex.com answer 403 to a real Chrome user-agent
           * from a residential IP, not just to us. Trying twice more changes
           * nothing except the delay before the customer is told, and each
           * attempt bills another crawl.
           *
           * Everything else still retries. A timeout, a refused connection
           * or a 5xx is a site having a moment, and those genuinely do come
           * back on the second attempt.
           */
          const message = `Crawl failed (${error.kind}): ${error.message}`;
          throw error.status === 401 ||
            error.status === 403 ||
            error.status === 451
            ? new NonRetriableError(message)
            : new Error(message);
        }

        logger.error(
          {
            step: "fetch-homepage",
            websiteId,
            url: site.url,
            err: error,
            durationMs: Date.now() - startedAt,
          },
          "Crawl failed with an unexpected error",
        );
        throw error;
      }
    });

    await step.run("record-page", async () => {
      const pageRow = {
        title: snapshot.title,
        metaDescription: snapshot.metaDescription,
        h1: snapshot.h1,
        headings: snapshot.headings,
        wordCount: snapshot.wordCount,
        statusCode: snapshot.statusCode,
        internalLinks: snapshot.internalLinks,
        crawledAt: new Date(),
      };

      // Upsert: re-analysing a site must refresh the snapshot for that URL,
      // not append a second row that later page counts would double-count.
      await db
        .insert(pages)
        .values({ websiteId, url: snapshot.finalUrl, ...pageRow })
        .onConflictDoUpdate({
          target: [pages.websiteId, pages.url],
          set: pageRow,
        });

      await track(organizationId, {
        kind: "crawl",
        websiteId,
        quantity: 1,
        costUsd: PRICING.crawl.default.perPage,
        metadata: { url: snapshot.finalUrl, status: snapshot.statusCode },
      });
    });

    /*
      Quality v2 only: the key pages, the profile and facts sheet from all of
      them with the profile model (lib/quality/site-profile.ts), and Google's
      view. Separate steps, so a retry re-runs none that succeeded. Google's
      view never fails the run: without a key, or when it fails, it is null.
    */
    let v2: Awaited<ReturnType<typeof profileFromPages>> | null = null;
    let google: Awaited<ReturnType<typeof lookUpGoogle>> | null = null;
    let otherPagesRead = 0;
    if (site.quality) {
      const sitePages = await step.run("read-key-pages", async () => {
        const { pages: read, counts } = await readSite(
          snapshot,
          site.guarded
            ? {
                wide: true,
                // The site's own list with its pages and categories first, robots.txt and the www twin included.
                sitemapUrls: () =>
                  sitemapCandidates(siteScope({ url: snapshot.finalUrl, domain: site.domain }), site.sitemapUrl, { shop: true, stopAt: Date.now() + SITEMAP_TIME_MS }),
              }
            : {},
        );
        logger.info({ step: "read-key-pages", websiteId, pages: read.length, roles: read.map((p) => p.role), ...counts }, "Key pages read");
        if (read.length > 1) await record("pages_read", "info", counts);
        else await record("only_homepage_read", "warning", { reason: onlyHomepageReason(counts), ...counts });
        return read;
      });
      otherPagesRead = sitePages.length - 1;
      v2 = await step.run("extract-site-profile", async () => {
        const read = await profileFromPages(sitePages, snapshot, { websiteId, organizationId, reservations });
        logger.info(
          {
            step: "extract-site-profile",
            websiteId,
            model: read.model,
            fellBack: read.fellBack,
            facts: read.facts.length,
            dropped: read.dropped,
            industry: read.profile.industry ?? null,
            country: read.profile.country ?? null,
            area: read.market?.area ?? null,
          },
          "Site profile extracted",
        );
        if (read.fellBack) await record("profile_from_homepage_only", "warning", { pages: sitePages.length });
        return read;
      });
      const read = v2;
      google = await step.run("google-view", async () => {
        const view = await lookUpGoogle(read, site, { websiteId, organizationId, reservations });
        logger.info(
          { step: "google-view", websiteId, found: Boolean(view), listing: Boolean(view?.listing), competitors: view?.competitors.length ?? 0 },
          view ? "Google's view found" : "No Google's view",
        );
        return view;
      });
    }

    const profile = v2 ? v2.profile : await step.run("extract-profile", async () => {
      // The paid call. Analysis is free to the customer, so there is no plan
      // to re-check - the reservation it was admitted under is the gate.
      const extracted = await paidCall(reservations, () =>
        extractProfile(snapshot),
      );

      /**
       * Cost is recorded from the model's own token counts rather than an
       * estimate, so per-tenant unit economics stay real as prompts change.
       * Token counts are not returned by extractProfile, so this is an
       * approximation of the input size until it surfaces usage.
       */
      const price = PRICING.llm[MODELS.EXTRACTION];
      const approxInputK = snapshot.text.length / 4 / 1000;
      await track(organizationId, {
        kind: "llm",
        websiteId,
        provider: "anthropic",
        model: MODELS.EXTRACTION,
        quantity: 1,
        costUsd: approxInputK * price.inputPer1k + 0.5 * price.outputPer1k,
        metadata: { purpose: "onboarding_extraction" },
      });

      /**
       * Which fields the model actually filled, rather than the values.
       *
       * The profile can contain a customer's business description, so the
       * content stays out of the logs; what matters operationally is whether
       * extraction produced a usable profile at all. An empty brandName or
       * industry here is what later starves keyword research, so this is the
       * step where that becomes visible.
       */
      logger.info(
        {
          step: "extract-profile",
          websiteId,
          brandName: extracted.brandName ?? null,
          industry: extracted.industry ?? null,
          country: extracted.country ?? null,
          language: extracted.language ?? null,
          services: extracted.services?.length ?? 0,
          competitorsSuggested: extracted.competitors?.length ?? 0,
          hasDescription: Boolean(extracted.description),
          model: MODELS.EXTRACTION,
        },
        "Profile extracted",
      );

      return extracted;
    });

    const saved = await step.run("save-profile", async () => {
      /**
       * A language the customer set by hand wins over detection.
       *
       * Detection reads whichever version of the site was served, which is not
       * always the one they write for — a business may run an English site
       * while wanting Spanish articles for a Spanish market. Overwriting their
       * choice on every re-analysis would silently switch their content back,
       * and they would have no idea why.
       *
       * Every other field is refreshed: those are descriptions of the site as
       * it is now, where newer detection is genuinely better.
       *
       * With the safer article writer (`guarded`) whatever is filled in stays,
       * unless it is only our own guess. An analysis runs again after one that
       * failed, which is when the customer has typed the details by hand: the
       * second run used to write over their market and their list of services.
       */
      const [current] = await db
        .select({
          language: websites.language,
          brandName: websites.brandName,
          industry: websites.industry,
          country: websites.country,
          description: websites.description,
          targetAudience: websites.targetAudience,
          services: websites.services,
        })
        .from(websites)
        .where(eq(websites.id, websiteId))
        .limit(1);
      const own = site.guarded && current && !(await profileIsGuess(websiteId)) ? current : null;
      const typed = (value: string | null | undefined) => (value?.trim() ? value : null);
      const ownServices: unknown = own?.services;
      const result = {
        brandName: typed(own?.brandName) ?? profile.brandName,
        industry: typed(own?.industry) ?? profile.industry,
        country: typed(own?.country) ?? profile.country,
        language: current?.language ?? profile.language,
        description: typed(own?.description) ?? profile.description,
        targetAudience: typed(own?.targetAudience) ?? profile.targetAudience,
        services: Array.isArray(ownServices) && ownServices.length > 0 ? ownServices : profile.services,
      };

      await db
        .update(websites)
        .set({
          ...result,
          status: "ready",
          updatedAt: new Date(),
        })
        .where(eq(websites.id, websiteId));

      /**
       * Only competitors that actually exist are stored.
       *
       * This is the one extracted field the model is allowed to infer, and it
       * duly invents plausible domains: in a real account 7 of 20 suggestions
       * did not resolve, four with no DNS record at all. Presenting those as
       * "your competitors" is a claim about someone's market that we made up,
       * and keyword research reads this list — so an imaginary rival would
       * quietly shape real articles.
       */
      /*
        Quality v2: real local competitors from Google's view, when it found
        any with a website, take the place of the ones guessed from the site
        (an Italian studio was given US rivals). Checked against DNS like any.
      */
      const fromGoogle = [
        ...new Set(
          (google?.competitors ?? []).flatMap((c) => (c.url ? [cleanDomain(c.url)] : [])).filter((d): d is string => d !== null),
        ),
      ];
      let checked = await keepLiveDomains(fromGoogle.length > 0 ? fromGoogle : profile.competitors);
      let source = fromGoogle.length > 0 ? GOOGLE_LOCAL_SOURCE : "ai_suggested";
      if (source === GOOGLE_LOCAL_SOURCE && checked.live.length === 0) {
        // None of Google's resolved: the site's own guesses, as without it.
        checked = await keepLiveDomains(profile.competitors);
        source = "ai_suggested";
      }
      if (checked.dropped.length > 0) {
        /*
          logger, not console: console output is not attached to the run, so
          this warning was invisible in the Inngest timeline that explains the
          rest of the analysis.
        */
        logger.warn(
          {
            step: "save-profile",
            websiteId,
            droppedCount: checked.dropped.length,
            keptCount: checked.live.length,
            dropped: checked.dropped.map((d) => ({
              domain: d.domain,
              reason: d.reason,
            })),
          },
          "Dropped unreachable competitor domains",
        );
      }

      if (checked.live.length > 0) {
        if (source === GOOGLE_LOCAL_SOURCE) {
          // Earlier guesses go; the customer's own, AI visibility's and dismissed markers stay.
          await db.delete(competitors).where(and(eq(competitors.websiteId, websiteId), eq(competitors.source, "ai_suggested")));
        }
        await db
          .insert(competitors)
          .values(
            checked.live.map((domain) => ({
              websiteId,
              domain,
              source,
            })),
          )
          // Needs an explicit target: without one there is no constraint to
          // match and every re-run inserts the same rivals again.
          .onConflictDoNothing({
            target: [competitors.websiteId, competitors.domain],
          });
      }

      logger.info(
        {
          step: "save-profile",
          websiteId,
          competitorsStored: checked.live.length,
          languageKeptFromUser: Boolean(current?.language),
        },
        "Profile saved, status set to ready",
      );

      // Where Google has no search data for this market, said instead of found out from odd topics.
      const market = effectiveMarket(result, v2?.market ?? null);
      if (market.issue) {
        await record(`market_${market.issue}`, market.issue === "no_country" ? "info" : "warning", {
          substitute: market.substitute?.location ?? null,
        });
      }

      /*
        Nothing of the site was read: the profile rests on a title and an
        address. Marked after the facts sheet where there is one, which
        writes the same field.
      */
      const guessed = site.guarded && snapshotProblem(snapshot) !== null && otherPagesRead === 0 && (!own || isEmptyProfile(own));
      if (guessed && !v2) await markProfileAsGuess(websiteId);
      return { industry: result.industry, country: result.country, guessed };
    });

    /*
      Quality v2: the business facts sheet, the brand voice where it is
      empty, and whether the two short questions are asked. Before the first
      plan, which waits for the questions when they are open.
    */
    if (v2) {
      const read = v2;
      await step.run("save-business-sheet", async () => {
        // "??": a run that began before save-profile returned anything.
        const stored = await storeSiteRead(websiteId, read, google, { industry: saved?.industry ?? profile.industry, country: saved?.country ?? profile.country });
        if (saved?.guessed) await markProfileAsGuess(websiteId);
        logger.info({ step: "save-business-sheet", websiteId, ...stored }, "Business facts sheet saved");
        return stored;
      });
    }

    /*
      A website that already has a plan (Free started before the analysis
      finished, or paid) gets its first content plan now, without waiting for
      the onboarding step (lib/keywords/first-plan.ts). After save-profile,
      because research reads the profile and the competitors. A failure here
      is the sweep's to retry: it never fails the analysis.

      A website nobody chose a plan for starts Free first (lib/plans/
      auto-free.ts, setting auto_free): otherwise nothing is ever written for a
      customer who stopped at the plan step, or for a workspace's second
      website. Never over a plan, a trial or a checkout under way. In the same
      step, so the analysis keeps its steps.

      Not before sign-up is finished (owner, 2026-12-08): with no confirmed
      email and no plan chosen it is deferred ("sign_up_unfinished"), and the
      every-10-minutes sweep (first-content-plan.ts) starts it once the email
      is confirmed. Never for a platform's domain (shopify.com...).
    */
    /*
      The site's pages, discovered and verified BEFORE the first plan starts
      the first article (lib/articles/site-pages.ts), so that article has
      internal links ready - on 2026-12-02 a new customer's first article,
      written minutes after sign-up, had none. After save-profile, so the
      customer's profile is not kept waiting. Bounded (at most 8 sitemap
      files, then 15 pages checked within 20 s; the home page's links come
      from the read above, public-read path included), and it never fails
      the analysis: a failure only leaves the cache as it was, and the
      article's own link step looks again.
    */
    await step.run("discover-link-pages", async () => {
      try {
        const [own] = await db
          .select({ sitemapUrl: websites.sitemapUrl, url: websites.url, domain: websites.domain })
          .from(websites)
          .where(eq(websites.id, websiteId))
          .limit(1);
        if (!own) return null;
        const found = await discoverSitePages(
          { id: websiteId, url: own.url, domain: own.domain, sitemapUrl: own.sitemapUrl },
          { navigation: snapshot.internalUrls ?? [], ...(site.guarded ? { shop: true } : {}) },
        );
        await record(found.verified > 0 ? "link_pages_found" : "link_pages_none", found.verified > 0 ? "info" : "warning", found);
        logger.info({ step: "discover-link-pages", websiteId, ...found }, "Website pages discovered for internal links");
        return found;
      } catch (error) {
        logger.warn({ step: "discover-link-pages", websiteId, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" }, "Website pages not discovered - the article's link step looks again");
        await record("link_pages_failed", "warning");
        return null;
      }
    });

    /*
      The website's public Network profile (Daniel, 2026-12-04: one for
      every new website, free and paid; docs/network.md), now that its
      name and description are known. Never fails the analysis: the daily
      Network job creates any that is missed.
    */
    await step.run("network-profile", async () => {
      try {
        const profile = await ensureClubProfileForWebsite(websiteId, "onboarding");
        /*
          Its picture and cover from the website (client, 2026-12-08): the
          favicon and og:image the homepage read found, where the profile
          has none. The owner checks them on "Review your profile".
        */
        if (profile) await fillProfileImagesFromSite(profile.id, { faviconUrl: snapshot.faviconUrl, coverUrl: snapshot.ogImageUrl });
        return profile;
      } catch (error) {
        logger.warn({ step: "network-profile", websiteId, reason: error instanceof Error ? error.message.slice(0, 200) : "unknown" }, "Network profile not created - the daily job retries");
        await record("network_profile_failed", "warning");
        return null;
      }
    });

    const startFirstPlan = async (id: string) =>
      step.run(id, async () => {
        try {
          const free = await startFreeAutomatically(websiteId).catch((error) => {
            logger.warn({ step: id, websiteId, error: String(error) }, "Free not started automatically - the sweep retries");
            return "failed" as const;
          });
          if (free === "started") logger.info({ step: id, websiteId }, "Free plan started automatically");
          else if (free === "sign_up_unfinished") logger.info({ step: id, websiteId }, "Free not started yet: sign-up not finished (the sweep starts it once the email is confirmed)");
          else if (free === "platform_domain") logger.info({ step: id, websiteId }, "Free not started: a platform's domain");
          return await planFirstIfDue(websiteId);
        } catch (error) {
          logger.warn({ step: id, websiteId, error: String(error) }, "First content plan not started - the sweep retries");
          await record("first_plan_not_started", "warning");
          return "failed" as const;
        }
      });
    let firstPlan = await startFirstPlan("start-first-plan");

    /*
      The two short questions are open (lib/quality/questions.ts): the plan
      waits for the answers for QUESTIONS_WAIT_MS at most, then starts from
      here - not on the next sweep, which could add ten minutes. Answering or
      skipping starts it earlier; this call then finds it planned.
    */
    if (firstPlan === "awaiting_answers") {
      await step.sleep("wait-for-answers", QUESTIONS_WAIT_MS + 5_000);
      firstPlan = await startFirstPlan("start-first-plan-after-questions");
    }

    logger.info(
      { step: "done", websiteId, status: "ready", firstPlan },
      "Analysis complete",
    );
    return { websiteId, status: "ready", profile };
  },
);
