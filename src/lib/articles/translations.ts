import "server-only";

import { randomUUID } from "node:crypto";

import * as cheerio from "cheerio";
import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { MODELS } from "@/lib/ai/client";
import { articleGuardOn, readGuardSettings } from "@/lib/articles/article-guard";
import { designedBlockLinks, endBlockLinks } from "@/lib/articles/article-blocks";
import { reassessArticle } from "@/lib/articles/final-check";
import { ASSESSMENT_POLICY, type ArticleAssessment, type AssessmentBasis, type AssessmentCheck } from "@/lib/articles/guard-types";
import { siteScope } from "@/lib/articles/link-guard";
import { unwrapOutsideLinks } from "@/lib/articles/outside-links";
import { liveOnSiteAs, reviewHash, reviewHashSql, reviewStatusForNewDraft, twoStepOffSql, type ReviewFields } from "@/lib/articles/review";
import { placementUrlsForArticle } from "@/lib/backlinks/placements";
import { isEntitledToSpend } from "@/lib/billing/entitled";
import { db } from "@/lib/db";
import { articles, articleTranslationAttempts, articleVersions, brandVoice, spendReservations, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { recordPipelineEvent } from "@/lib/pipeline-events";
import { ArticleInFlightError, lockForEdit } from "@/lib/publishing/dispatch";
import { servicePause } from "@/lib/spending/limits";
import { isServicePause } from "@/lib/spending/services";
import { articleAllowanceKey, track } from "@/lib/usage";
import { normalizeLanguage } from "@/lib/websites/languages";

import { blockTexts, type TranslationProblem } from "./translation-check";
import { languageName } from "./translation-languages";
import { readableHash, translationSource, translationState, type PermittedSource, type TranslationLedger } from "./translation-source";
import { translateArticle, TranslationError, type TranslatedArticle } from "./translate-article";

/**
 * A customer's articles in the website's other languages (client,
 * 2026-10-20, Image Studio: "note that we have other 2 additional
 * languages: italian and spanish").
 *
 * Article Settings, "Also publish in", lists the languages the site's own
 * inventory found (websites.site_languages, from its hreflang links). Each
 * article that goes live from then on is translated into each chosen one -
 * once, from the text that went live, so a review or an edit before it went
 * out is in the translation - and saved as an article of its own:
 * articles.translation_of names the original, language_code the language.
 *
 *  - Sent only by the WordPress plugin, 1.9.0 or later, which files it under
 *    its language in WPML, linked to the original's post (repget-connector,
 *    "Translations"); no other path publishes one (claimDispatch holds it).
 *    Nothing is translated for a site without that plugin.
 *  - It takes no article from the plan: a released reservation of its own
 *    covers it in the article ledger (lib/usage.ts uncoveredArticles), so
 *    neither the allowance trigger nor the count charges it.
 *  - Not on the free articles: like every other paid call after them, it
 *    needs an active plan (isEntitledToSpend).
 *  - The RepGet team's review applies as to any new draft
 *    (reviewStatusForNewDraft); without it, it goes out on the next check.
 *  - Claude Haiku 5.5 (lib/articles/translate-article.ts), about $0.01-0.03
 *    each, recorded in usage_events against the website. At most
 *    TRANSLATION_MAX_TRIES tries per article and language, an hour apart.
 *  - Made from one approved revision (translationSource) and saved only while
 *    the original still is that revision: an edit in between means a new try.
 *  - Compared with the original before it is saved (translation-check.ts). A
 *    number, date or currency that is certainly wrong never goes out, on any
 *    website: it is tried again, and after the last try saved for the RepGet
 *    team with what was found. Under the safer rules (article-guard.ts) one
 *    repair replaces the next try, and a doubt holds it for the team too.
 *  - Under the safer rules, one never sent whose original was edited since
 *    waits (translation-source.ts) until a new translation takes its place,
 *    at most TRANSLATION_MAX_REPLACEMENTS times; after that, or when a person
 *    worked on it, the team decides (replaceOutdatedTranslation).
 */

export const TRANSLATION_MAX_TRIES = 3;
export const TRANSLATION_RETRY_MS = 60 * 60 * 1000;
export const TRANSLATIONS_PER_RUN = 10;
export const TRANSLATION_MAX_REPLACEMENTS = 2;

/** How long a started translation keeps a second run away: longer than a job may take. */
const IN_PROGRESS_MS = 20 * 60 * 1000;
const IN_PROGRESS = "In progress";

export type TranslationDue = { articleId: string; websiteId: string; organizationId: string; language: string };

/**
 * Live originals still missing a chosen language, oldest first: on a site
 * whose RepGet plugin is 1.9.0 or later, live since the language was
 * chosen, and not tried TRANSLATION_MAX_TRIES times or within the hour.
 */
export async function translationsDue(limit = TRANSLATIONS_PER_RUN, now: Date = new Date()): Promise<TranslationDue[]> {
  const retryAfter = new Date(now.getTime() - TRANSLATION_RETRY_MS);
  const result = await db.execute(sql`
    select a.id as "articleId", a.website_id as "websiteId", w.organization_id as "organizationId", l.code as "language"
    from ${articles} a
    join ${websites} w on w.id = a.website_id
    cross join lateral jsonb_array_elements_text(w.extra_languages) as l(code)
    where a.translation_of is null
      and a.status not in ('queued', 'generating', 'failed')
      and ${liveOnSiteAs("a")}
      and a.published_url is not null
      and a.body_html is not null
      and a.first_live_at is not null
      and w.extra_languages_since is not null
      and a.first_live_at >= w.extra_languages_since
      and not exists (select 1 from ${articles} t where t.translation_of = a.id and t.language_code = l.code)
      and not exists (
        select 1 from ${articleTranslationAttempts} x
        where x.article_id = a.id and x.language = l.code
          and (x.attempts >= ${TRANSLATION_MAX_TRIES} or x.last_tried_at > ${retryAfter.toISOString()}::timestamp)
      )
      -- An original waiting for an approval (translationSource) takes no place of one that can be translated.
      and (not ${twoStepOffSql} or exists (
        select 1 from ${articles} where ${articles.id} = a.id
          and (${articles.reviewStatus} is null or (${articles.reviewStatus} = 'approved' and ${articles.reviewApprovedHash} = ${reviewHashSql}))
          and (not ${articles.researchReviewRequired} or ${articles.assessment} is null or ${articles.researchApprovedHash} = ${reviewHashSql})
      ))
      and exists (
        select 1 from integration_keys k
        where k.website_id = w.id and k.revoked_at is null
          and string_to_array(substring(k.site_info from 'plugin ([0-9]+[.][0-9]+[.][0-9]+)'), '.')::int[] >= array[1, 9, 0]
      )
    order by a.first_live_at asc
    limit ${limit}`);
  const rows = (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as TranslationDue[];
  return rows.map((row) => ({ articleId: row.articleId, websiteId: row.websiteId, organizationId: row.organizationId, language: row.language }));
}

const wordsIn = (html: string) => cheerio.load(`<div>${html}</div>`)("div").text().split(/\s+/).filter(Boolean).length;

/**
 * The checks a held translation is saved with: what differs from the original
 * as findings on the review page, the free local checks on the translated
 * text, and the original as what it may say (its amounts are approved).
 */
function heldAssessment(input: {
  translation: ReviewFields;
  source: ReviewFields;
  sourceAssessment: ArticleAssessment | null;
  problems: (Omit<TranslationProblem, "code"> & { code: string })[];
  to: string;
  brandName: string | null;
  siteHosts: ReadonlySet<string>;
}): ArticleAssessment {
  const own = input.sourceAssessment?.basis;
  const links = cheerio.load(input.translation.bodyHtml ?? "", null, false);
  const basis: AssessmentBasis = {
    topic: own?.topic ?? { title: input.source.title, targetKeyword: null, intent: null },
    seller: own?.seller ?? {
      ownNames: input.brandName ? [input.brandName] : [], ownHosts: [...input.siteHosts], industry: null, services: [], country: null,
      language: input.to, area: null, places: [], servesWidely: false, competitors: [], allowedCompetitors: [],
    },
    excludedSellers: own?.excludedSellers ?? [],
    offers: own?.offers ?? [],
    voice: own?.voice ?? { person: "neutral", basis: "default" },
    language: input.to,
    ownStatements: [...(own?.ownStatements ?? []), input.source.title, input.source.metaDescription ?? "", ...blockTexts(input.source.bodyHtml ?? "")].filter((text) => /\d/.test(text)),
    links: {
      allowedUrls: [...new Set(links("a[href]").toArray().map((el) => links(el).attr("href") ?? ""))],
      internalLinkTarget: 0,
      sources: own?.links.sources ?? false,
    },
  };
  // Kept as "evidence": a check that runs again leaves those results with the text they are about (reassessArticle).
  const findings = input.problems.slice(0, 12).map((problem): AssessmentCheck => ({
    component: "evidence",
    status: problem.severity === "wrong" ? "block" : "warning",
    code: `translation_${problem.code}`,
    field: problem.field,
    detail: `Translation into ${input.to}: ${problem.detail}`,
    excerpt: problem.excerpt,
  }));
  return reassessArticle(
    {
      version: 1,
      policy: ASSESSMENT_POLICY,
      revision: reviewHash(input.translation),
      assessedAt: new Date().toISOString(),
      checks: [
        ...findings,
        { component: "format", status: "not_applicable", code: "translation", field: null, detail: "The format was checked in the original.", excerpt: null },
      ],
      basis,
    },
    input.translation,
    null,
  );
}

type TranslationUsage = TranslationError["usage"];

export type TranslationOutcome =
  | { status: "made"; translationId: string; costUsd: number }
  /** Saved, but only the RepGet team's approval lets it go out. */
  | { status: "held"; translationId: string; error: string; costUsd: number }
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string; costUsd: number };

type Site = { language: string | null; url: string; domain: string; brandName: string | null };

async function siteOf(websiteId: string): Promise<Site | null> {
  const [site] = await db
    .select({ language: websites.language, url: websites.url, domain: websites.domain, brandName: websites.brandName })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  return site ?? null;
}

async function recordCost(due: TranslationDue, usage: TranslationUsage, extra: Record<string, unknown>): Promise<void> {
  if (usage.calls === 0) return;
  await track(due.organizationId, {
    kind: "llm",
    websiteId: due.websiteId,
    provider: "anthropic",
    model: MODELS.ARTICLE_TRANSLATION,
    quantity: usage.inputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens,
    costUsd: usage.costUsd,
    metadata: { purpose: "article_translation", articleId: due.articleId, originalId: due.articleId, language: due.language, ...usage, ...extra },
  });
}

/** Problems for a pipeline event: how many of each kind, never their words. */
const countsOf = (problems: TranslationProblem[]) =>
  Object.fromEntries([...new Set(problems.map((problem) => problem.code))].map((code) => [code, problems.filter((problem) => problem.code === code).length]));

/** The first problems in words, the certain ones first. */
const reasonOf = (problems: TranslationProblem[]) =>
  [...problems].sort((a, b) => Number(b.severity === "wrong") - Number(a.severity === "wrong")).slice(0, 3).map((problem) => problem.detail).join(" ");

/** The paid calls for one permitted original. */
function askForTranslation(site: Site, permitted: Extract<PermittedSource, { ok: true }>, to: string, repair: boolean): Promise<TranslatedArticle> {
  const { source } = permitted;
  // A product's name is kept when it reads as one ("Sunset Package"); a description of it is translated.
  const productNames = (permitted.assessment?.basis.offers ?? []).map((offer) => offer.name.trim()).filter((name) => /^\p{Lu}\S*(?: \p{Lu}\S*)+$/u.test(name));
  return translateArticle({
    title: source.title,
    slug: source.slug,
    metaDescription: source.metaDescription,
    imageAlt: source.imageAlt,
    bodyHtml: source.bodyHtml ?? "",
    from: normalizeLanguage(site.language) ?? "English",
    to,
    siteHosts: siteScope(site).hosts,
    names: [site.brandName?.trim() ?? "", ...productNames].filter(Boolean),
    repair,
  });
}

/** The translation as it is saved. */
async function finishedTranslation(due: TranslationDue, site: Site, source: ReviewFields, translated: TranslatedArticle): Promise<ReviewFields> {
  /*
    No links to other websites, as in every article RepGet writes (lib/
    articles/outside-links.ts): an original that went live before that rule
    may still carry research links. The original's Partner Network
    placements and the business's own social profiles stay, and so does the
    original's "Sources" list (Article Settings; lib/articles/article-blocks.ts)
    and the links in its designed blocks (the map card's "Get directions").
  */
  const [voice] = await db
    .select({ socialLinks: brandVoice.socialLinks })
    .from(brandVoice)
    .where(eq(brandVoice.websiteId, due.websiteId))
    .limit(1);
  const socialUrls = Array.isArray(voice?.socialLinks)
    ? (voice.socialLinks as { url?: unknown }[]).flatMap((link) => (typeof link?.url === "string" ? [link.url] : []))
    : [];
  const bodyHtml = unwrapOutsideLinks(translated.bodyHtml, {
    scope: siteScope(site),
    keep: [
      ...(await placementUrlsForArticle(due.articleId)),
      ...socialUrls,
      ...endBlockLinks(source.bodyHtml ?? "", "sources"),
      // The map card's "Get directions" and the other designed blocks' links: only their words are translated.
      ...designedBlockLinks(source.bodyHtml ?? ""),
    ],
  }).html;
  return {
    title: translated.title,
    slug: translated.slug,
    metaDescription: translated.metaDescription,
    bodyHtml,
    imageUrl: source.imageUrl,
    imageAlt: translated.imageAlt ?? source.imageAlt,
  };
}

/** Translates one live article into one language and saves it. Never throws for a translation that fails: the outcome says so. */
export async function translateLiveArticle(due: TranslationDue): Promise<TranslationOutcome> {
  const entitled = await isEntitledToSpend(due.websiteId);
  if (!entitled.ok) return { status: "skipped", reason: "no active plan" };

  const site = await siteOf(due.websiteId);
  const to = languageName(due.language);
  if (!site || !to) return { status: "skipped", reason: !to ? "not a language RepGet writes" : "no article" };
  const guarded = await articleGuardOn(due.websiteId);
  const permitted = await translationSource(db, due, guarded);
  if (!permitted.ok) return { status: "skipped", reason: permitted.reason };
  const { source } = permitted;
  const sourceHash = reviewHash(source);

  const existing = (executor: Pick<Executor, "select">) =>
    executor
      .select({ id: articles.id })
      .from(articles)
      .where(and(eq(articles.translationOf, due.articleId), eq(articles.languageCode, due.language)))
      .limit(1);
  if ((await existing(db)).length > 0) return { status: "skipped", reason: "already translated" };
  // A paused service takes no try: the next run, 20 minutes later, looks again.
  if (await servicePause("anthropic")) return { status: "skipped", reason: "the writing service is paused" };

  /*
    The try counts before anything is spent: a job that dies mid-call still
    used one. And it is taken by one run only: a second one, started beside
    it or by a retried step, finds it in progress and pays for nothing.
  */
  const ofThis = and(eq(articleTranslationAttempts.articleId, due.articleId), eq(articleTranslationAttempts.language, due.language));
  const started = new Date();
  const [tried] = await db
    .insert(articleTranslationAttempts)
    .values({ articleId: due.articleId, language: due.language, attempts: 1, lastTriedAt: started, lastError: IN_PROGRESS })
    .onConflictDoUpdate({
      target: [articleTranslationAttempts.articleId, articleTranslationAttempts.language],
      set: { attempts: sql`${articleTranslationAttempts.attempts} + 1`, lastTriedAt: started, lastError: IN_PROGRESS },
      setWhere: and(
        lt(articleTranslationAttempts.attempts, TRANSLATION_MAX_TRIES),
        or(
          sql`${articleTranslationAttempts.lastError} is distinct from ${IN_PROGRESS}`,
          isNull(articleTranslationAttempts.lastTriedAt),
          lt(articleTranslationAttempts.lastTriedAt, new Date(started.getTime() - IN_PROGRESS_MS)),
        ),
      ),
    })
    .returning({ attempts: articleTranslationAttempts.attempts });
  if (!tried) {
    const [row] = await db.select({ attempts: articleTranslationAttempts.attempts }).from(articleTranslationAttempts).where(ofThis).limit(1);
    return { status: "skipped", reason: (row?.attempts ?? 0) >= TRANSLATION_MAX_TRIES ? "tried enough" : "being translated already" };
  }

  const record = (usage: TranslationUsage, extra: Record<string, unknown>) => recordCost(due, usage, { sourceHash, ...extra });
  const event = (code: string, level: "info" | "warning" | "error", problems: TranslationProblem[] = []) =>
    recordPipelineEvent({
      stage: "translation",
      code,
      level,
      websiteId: due.websiteId,
      articleId: due.articleId,
      detail: {
        language: due.language,
        attempt: tried.attempts,
        ...countsOf(problems),
      },
      dedupeKey: `${due.articleId}:${due.language}:${tried.attempts}:translation:${code}`,
    });

  // A repair is a second translation of what failed, so it takes the place of one of the later tries.
  const mayRepair = guarded && tried.attempts < TRANSLATION_MAX_TRIES;
  const failed = async (error: string, usage: TranslationUsage | null, code: string, problems: TranslationProblem[] = [], repaired = false): Promise<TranslationOutcome> => {
    if (usage) await record(usage, { outcome: code });
    const attempts = Math.min(TRANSLATION_MAX_TRIES, tried.attempts + (repaired ? 1 : 0));
    await db.update(articleTranslationAttempts).set({ attempts, lastError: error.slice(0, 500) }).where(ofThis);
    await event(attempts >= TRANSLATION_MAX_TRIES ? `${code}_given_up` : code, attempts >= TRANSLATION_MAX_TRIES ? "error" : "warning", problems);
    return { status: "failed", error, costUsd: usage?.costUsd ?? 0 };
  };

  let translated;
  try {
    translated = await askForTranslation(site, permitted, to, mayRepair);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The translation failed.";
    if (isServicePause(error)) {
      // Paused in between: what was spent is recorded, and the try comes back.
      if (error instanceof TranslationError && error.usage.costUsd > 0) await record(error.usage, { outcome: "paused" });
      await db.update(articleTranslationAttempts).set({ attempts: tried.attempts - 1, lastError: message.slice(0, 500) }).where(ofThis);
      return { status: "skipped", reason: "the writing service is paused" };
    }
    return error instanceof TranslationError ? failed(message, error.usage, "failed", [], error.repaired) : failed(message, null, "failed");
  }

  const { problems } = translated;
  const reason = reasonOf(problems);
  const hold = guarded ? problems.length > 0 : problems.some((problem) => problem.severity === "wrong");
  // Without the repair, the next try is the second chance. The last one is saved for the team, never thrown away.
  if (hold && !translated.repaired && tried.attempts < TRANSLATION_MAX_TRIES) return failed(reason, translated.usage, "wrong_values", problems);

  const translationId = randomUUID();
  let saved: "saved" | "taken" | "source_changed";
  try {
    const translation = await finishedTranslation(due, site, source, translated);
    const assessment = hold
      ? heldAssessment({ translation, source, sourceAssessment: permitted.assessment, problems, to, brandName: site.brandName, siteHosts: siteScope(site).hosts })
      : null;

    saved = await db.transaction(async (tx) => {
      // The original stays as it is until this is saved, and a second run waits here and then finds this translation.
      await tx.select({ id: articles.id }).from(articles).where(eq(articles.id, due.articleId)).for("no key update");
      if ((await existing(tx)).length > 0) return "taken";
      const now = await translationSource(tx, due, guarded);
      if (!now.ok || reviewHash(now.source) !== sourceHash) return "source_changed";
      /*
        Its own reservation, released at once: the article ledger then knows
        this row and does not charge it (the allowance trigger and
        uncoveredArticles skip an article whose own reservation exists, in any
        state; only reserved and consumed ones count).
      */
      const at = new Date();
      await tx.insert(spendReservations).values({
        key: articleAllowanceKey(due.websiteId),
        operation: "article.translation",
        organizationId: due.organizationId,
        websiteId: due.websiteId,
        state: "released",
        limitValue: 0,
        countedAt: at,
        releasedAt: at,
        releaseReason: "translation_takes_no_article",
        subjectId: translationId,
        // The revisions this translation is bound to, as reviewHash: the original's and its own.
        metadata: {
          articleId: translationId, originalId: due.articleId, language: due.language,
          sourceHash, sourceTextHash: readableHash(source), targetHash: reviewHash(translation),
        },
      });
      const reviewStatus = await reviewStatusForNewDraft(tx, due.websiteId);
      await tx.insert(articles).values({
        id: translationId,
        websiteId: due.websiteId,
        translationOf: due.articleId,
        languageCode: due.language,
        ...translation,
        wordCount: wordsIn(translation.bodyHtml ?? ""),
        status: "draft",
        // Held: the team's, whatever the website's review setting, with the reasons on their review page.
        ...(assessment ? { reviewStatus: "pending", researchReviewRequired: true, assessment } : { reviewStatus }),
      });
      await tx.update(articleTranslationAttempts).set({ lastError: hold ? reason.slice(0, 500) : null }).where(ofThis);
      return "saved";
    });
  } catch (error) {
    // Paid for, so recorded; the next try makes it again.
    console.error("[translations] a translation could not be saved", error instanceof Error ? error.name : "unknown");
    return failed("The translation could not be saved.", translated.usage, "not_saved", [], translated.repaired);
  }
  if (saved === "source_changed") {
    return failed("The article changed while it was being translated.", translated.usage, "source_changed", [], translated.repaired);
  }
  await record(translated.usage, { outcome: saved === "taken" ? "duplicate" : hold ? "held" : "made", articleId: saved === "saved" ? translationId : undefined });
  if (saved === "taken") return { status: "skipped", reason: "already translated" };
  if (hold) {
    await event("held", "warning", problems);
    return { status: "held", translationId, error: reason, costUsd: translated.usage.costUsd };
  }
  if (problems.length > 0) await event("made_with_doubts", "info", problems);
  return { status: "made", translationId, costUsd: translated.usage.costUsd };
}

/* ------------------------- an original edited since ------------------------- */

export type OutdatedTranslation = TranslationDue & { translationId: string };

/**
 * Never-sent translations, on websites with the safer rules, whose original
 * is another revision than the one they were last compared with. Whether its
 * words changed too is seen when each is handled (translationState); the one
 * looked at longest ago comes first.
 */
export async function outdatedTranslations(limit = TRANSLATIONS_PER_RUN): Promise<OutdatedTranslation[]> {
  const settings = await readGuardSettings();
  if (settings.mode === "off" || (settings.mode === "chosen" && settings.websiteIds.length === 0)) return [];
  const result = await db.execute(sql`
    select t.id as "translationId", ${articles.id} as "articleId", t.website_id as "websiteId", w.organization_id as "organizationId", t.language_code as "language"
    from ${articles}
    join ${articles} t on t.translation_of = ${articles.id}
    join ${websites} w on w.id = t.website_id
    join ${spendReservations} r on r.operation = 'article.translation' and r.subject_id = t.id::text
    where r.metadata ->> 'sourceTextHash' is not null
      and r.metadata ->> 'sourceHash' is distinct from ${reviewHashSql}
      and ${articles.reviewStatus} is distinct from 'pending'
      and t.status = 'draft' and t.published_url is null and t.first_live_at is null
      and not exists (select 1 from publication_dispatches pd where pd.article_id = t.id and pd.status in ('sent', 'in_flight'))
      and ${settings.mode === "chosen" ? inArray(articles.websiteId, settings.websiteIds) : sql`true`}
    order by r.updated_at asc
    limit ${limit}`);
  return [...((Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as OutdatedTranslation[])];
}

/**
 * The original was edited after this translation was saved, and the
 * translation was never sent: a new one takes its place. Never over a
 * person's work, and at most TRANSLATION_MAX_REPLACEMENTS times, each counted
 * before it is paid for; otherwise the team gets the translation with the
 * reason, and their approval is for the original as it is now.
 */
export async function replaceOutdatedTranslation(item: OutdatedTranslation): Promise<TranslationOutcome> {
  const found = await translationState(db, item);
  if (!found) return { status: "skipped", reason: "nothing to compare" };
  const remember = (executor: Executor, values: TranslationLedger) =>
    executor
      .update(spendReservations)
      .set({ metadata: sql`${spendReservations.metadata} || ${JSON.stringify(values)}::jsonb`, updatedAt: new Date() })
      .where(eq(spendReservations.id, found.ledgerId));
  if (!found.outdated) {
    // Another cover address or link, the same words.
    await remember(db, { sourceHash: found.sourceHash });
    return { status: "skipped", reason: "the original reads the same" };
  }
  const site = await siteOf(item.websiteId);
  const to = languageName(item.language);
  if (!site || !to) return { status: "skipped", reason: "no article" };

  const used = found.ledger.replacements ?? 0;
  const event = (code: string, problems: TranslationProblem[] = []) =>
    recordPipelineEvent({
      stage: "translation",
      code,
      level: code === "outdated_replaced" ? "info" : "warning",
      websiteId: item.websiteId,
      articleId: item.translationId,
      detail: { language: item.language, replacements: used, ...countsOf(problems) },
    });

  /** Locks both, and tells whether they still are what was read: no edit, approval or send since. */
  const stillOutdated = async (tx: Executor) => {
    await tx.select({ id: articles.id }).from(articles).where(eq(articles.id, item.articleId)).for("no key update");
    await lockForEdit(tx, item.translationId);
    const now = await translationState(tx, item);
    return now?.outdated === true && now.sourceHash === found.sourceHash
      && now.translation.reviewStatus === found.translation.reviewStatus && reviewHash(now.translation) === reviewHash(found.translation);
  };
  /** An approval was for another text, or for another original. */
  const unapproved = {
    reviewApprovedAt: null, reviewApprovedBy: null, reviewApprovedHash: null, approvedRevision: null,
    researchApprovedHash: null, researchApprovedBy: null, researchApprovedAt: null, reviewVersion: sql`${articles.reviewVersion} + 1`,
  };
  const heldFor = (translation: ReviewFields, problems: Parameters<typeof heldAssessment>[0]["problems"]) => ({
    reviewStatus: "pending",
    researchReviewRequired: true,
    assessment: heldAssessment({ translation, source: found.source, sourceAssessment: found.assessment, problems, to, brandName: site.brandName, siteHosts: siteScope(site).hosts }),
  });

  let teamReason: string | null = null;
  if (reviewHash(found.translation) !== found.ledger.targetHash) {
    teamReason = "The original was changed after this translation was edited. Compare the two before approving.";
  } else if (found.translation.reviewStatus === "approved") {
    teamReason = "The original was changed after this translation was approved. Compare the two before approving again.";
  } else if (used >= TRANSLATION_MAX_REPLACEMENTS) {
    teamReason = "The original was changed after this translation was made, and RepGet used its new tries. Compare the two before approving.";
  } else if (!(await isEntitledToSpend(item.websiteId)).ok) {
    teamReason = "The original was changed after this translation was made, and the website has no active plan for a new one. Compare the two before approving.";
  }
  if (teamReason) {
    const reason = teamReason;
    const held = await db
      .transaction(async (tx) => {
        if (!(await stillOutdated(tx))) return false;
        await tx
          .update(articles)
          .set({ ...unapproved, ...heldFor(found.translation, [{ severity: "doubt", code: "original_changed", field: "body", detail: reason, excerpt: null }]) })
          .where(eq(articles.id, item.translationId));
        // The team now decides about this original: once approved, the translation goes out.
        await remember(tx, { sourceHash: found.sourceHash, sourceTextHash: found.textHash });
        return true;
      })
      .catch(leftInFlight);
    if (!held) return { status: "skipped", reason: "changed meanwhile" };
    await event("outdated_for_team");
    return { status: "held", translationId: item.translationId, error: reason, costUsd: 0 };
  }

  if (await servicePause("anthropic")) return { status: "skipped", reason: "the writing service is paused" };

  // Counted, and taken by one run only, before anything is spent.
  const started = new Date();
  const taken = await db
    .update(spendReservations)
    .set({
      metadata: sql`${spendReservations.metadata} || ${JSON.stringify({ replacements: used + 1, replacingSince: started.toISOString() })}::jsonb`,
      updatedAt: started,
    })
    .where(
      and(
        eq(spendReservations.id, found.ledgerId),
        sql`coalesce((${spendReservations.metadata} ->> 'replacements')::int, 0) = ${used}`,
        sql`coalesce(${spendReservations.metadata} ->> 'replacingSince', '') < ${new Date(started.getTime() - IN_PROGRESS_MS).toISOString()}`,
      ),
    )
    .returning({ id: spendReservations.id });
  if (taken.length === 0) return { status: "skipped", reason: "being translated already" };

  const cost = { sourceHash: found.sourceHash, articleId: item.translationId, replacement: used + 1 };
  const failed = async (error: string, usage: TranslationUsage | null, code: string): Promise<TranslationOutcome> => {
    if (usage) await recordCost(item, usage, { ...cost, outcome: code });
    await remember(db, { replacingSince: null });
    await event(code);
    return { status: "failed", error, costUsd: usage?.costUsd ?? 0 };
  };

  let translated: TranslatedArticle;
  try {
    translated = await askForTranslation(site, { ok: true, source: found.source, assessment: found.assessment }, to, true);
  } catch (error) {
    return failed(error instanceof Error ? error.message : "The translation failed.", error instanceof TranslationError ? error.usage : null, "outdated_failed");
  }
  const { problems } = translated;
  const hold = problems.length > 0;
  let saved: boolean;
  try {
    const translation = await finishedTranslation(item, site, found.source, translated);
    saved = await db
      .transaction(async (tx) => {
        if (!(await stillOutdated(tx))) return false;
        const { title, slug, metaDescription, bodyHtml, imageUrl, imageAlt } = found.translation;
        await tx.insert(articleVersions).values({
          articleId: item.translationId, bodyHtml, revisionHash: reviewHash(found.translation), fields: { title, slug, metaDescription, imageUrl, imageAlt },
        });
        const reviewStatus = await reviewStatusForNewDraft(tx, item.websiteId);
        await tx
          .update(articles)
          .set({
            ...translation,
            wordCount: wordsIn(translation.bodyHtml ?? ""),
            ...unapproved,
            ...(hold ? heldFor(translation, problems) : { reviewStatus, researchReviewRequired: false, assessment: null }),
          })
          .where(eq(articles.id, item.translationId));
        await remember(tx, { sourceHash: found.sourceHash, sourceTextHash: found.textHash, targetHash: reviewHash(translation), replacingSince: null });
        return true;
      })
      .catch(leftInFlight);
  } catch (error) {
    console.error("[translations] a new translation could not be saved", error instanceof Error ? error.name : "unknown");
    return failed("The translation could not be saved.", translated.usage, "outdated_not_saved");
  }
  if (!saved) return failed("The article or its translation changed meanwhile.", translated.usage, "outdated_changed_meanwhile");
  await recordCost(item, translated.usage, { ...cost, outcome: hold ? "held" : "replaced" });
  await event(hold ? "outdated_replaced_held" : "outdated_replaced", problems);
  return hold
    ? { status: "held", translationId: item.translationId, error: reasonOf(problems), costUsd: translated.usage.costUsd }
    : { status: "made", translationId: item.translationId, costUsd: translated.usage.costUsd };
}

/** On its way to the website after all: the translation is left as it is. */
function leftInFlight(error: unknown): false {
  if (error instanceof ArticleInFlightError) return false;
  throw error;
}
