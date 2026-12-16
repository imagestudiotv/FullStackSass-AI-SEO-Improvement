import "server-only";

import { and, count, desc, eq, gte, isNotNull, isNull, lte, max, min, ne, sql, type SQL } from "drizzle-orm";

import { AUTO_RELEASE_ACTOR } from "@/lib/articles/first-article-release";
import { assessmentVerdict, MANDATORY_COMPONENTS, openFindings, readAssessment, type CheckStatus } from "@/lib/articles/guard-types";
import { reviewHashSql } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articles, pipelineEvents, websites } from "@/lib/db/schema";

import { requireAdmin } from "./guard";
import { waitingForReviewSql } from "./review-queue-sql";

/**
 * How article writing is doing, for Admin -> Content performance: what the
 * automatic checks decided and why, how research came out, which steps went
 * on without their result, and how long a new website waits.
 *
 * Counts and fixed codes only. Never a finding's words, a page's text or what
 * the checks compared the article with (articles.assessment is private).
 *
 * Every figure says how many rows it is of. Where nothing was recorded the
 * value is null and the page says "Not measurable", never zero.
 */

export const HEALTH_PERIODS = [7, 30, 90] as const;
export type HealthPeriod = (typeof HEALTH_PERIODS)[number];

/** The most recently checked articles that are read; the page says when there are more. */
const MAX_ASSESSED = 1000;

/** A 95th percentile of fewer is only the slowest one. */
const P95_FROM = 20;

/** Codes are lower_snake_case words of ours. Anything else is not shown. */
const codeOf = (value: unknown): string => (typeof value === "string" && /^[a-z0-9_]{1,80}$/.test(value) ? value : "other");

type OpenStatus = Exclude<CheckStatus, "pass" | "not_applicable">;
const OPEN: readonly string[] = ["block", "unavailable", "warning"];
const isOpen = (value: unknown): value is OpenStatus => typeof value === "string" && OPEN.includes(value);

export type HoldingCheck = {
  code: string;
  /** Texts it was open on at the moment they were written. */
  whenWritten: number;
  /** Articles it is open on now, after edits and rewrites. */
  now: number;
  /** The worst result it gave: "block" is a serious finding. */
  worst: OpenStatus;
};

export type Durations = {
  /** Hours; null when nothing was measured. */
  medianHours: number | null;
  /** Hours; null under P95_FROM measurements. */
  p95Hours: number | null;
  measured: number;
  /** It happened, but when was not recorded. */
  unrecorded: number;
  /** Not yet. */
  waiting: number;
};

export type PipelineHealth = {
  days: HealthPeriod;
  since: Date;
  until: Date;
  /** The first event ever recorded; null: none yet, so nothing read from events can be measured. */
  recordedSince: Date | null;
  /** The checks' result at the moment each text was saved. */
  whenWritten: { clear: number; held: number; blocked: number };
  /** The same articles' result now; "unreadable": stored in a shape this version does not read. */
  now: { clear: number; held: number; blocked: number; unreadable: number; capped: boolean };
  checks: HoldingCheck[];
  /** Articles written in the period by research status; "none": no research saved. */
  research: { status: string; outcome: string | null; articles: number }[];
  offers: { found: number; none: number; reasons: { code: string; articles: number }[] };
  /** What a step could not do, with the work going on without it. */
  fallbacks: { stage: string; code: string; level: "info" | "warning" | "error"; times: number; articles: number; websites: number; lastAt: Date }[];
  /** Articles that wait for the team now, whatever the period. */
  waiting: { count: number; unrecorded: number; oldest: { id: string; writtenAt: Date } | null };
  /** Approved by a person in the period, against the first text RepGet wrote. */
  acceptance: { unchanged: number; changed: number; unrecorded: number };
  /** Websites added in the period. */
  websites: { added: number; firstDraft: Durations; live: Durations };
};

const HOUR = 60 * 60 * 1000;

/** Median and 95th percentile (nearest rank) of some durations in milliseconds. */
export function durations(values: number[], rest: { unrecorded: number; waiting: number }): Durations {
  const sorted = values.filter((value) => Number.isFinite(value) && value >= 0).sort((a, b) => a - b);
  const middle = sorted.length / 2;
  const median = sorted.length === 0 ? null : sorted.length % 2 ? sorted[Math.floor(middle)]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return {
    medianHours: median === null ? null : median / HOUR,
    p95Hours: sorted.length < P95_FROM ? null : sorted[Math.ceil(sorted.length * 0.95) - 1]! / HOUR,
    measured: sorted.length,
    // A moment before the website existed is a wrong record, not a fast one.
    unrecorded: rest.unrecorded + (values.length - sorted.length),
    waiting: rest.waiting,
  };
}

/** A saved run of the writer; ":kept" marks the text a rewrite replaced (rewrite-context.ts). */
const writtenVersion = sql.raw(`v.generation_run is not null and v.generation_run not like '%:kept'`);

/** When the article's text was last written by RepGet; null when that was not recorded. Needs a joined select, so `articles` stays named. */
const lastWrittenAtSql: SQL<Date | null> = sql<Date | null>`(
  select max(v.created_at) from article_versions v where v.article_id = articles.id and ${writtenVersion}
)`.mapWith(articles.createdAt);

/** Administrator-only and read-only. No provider calls. */
export async function getPipelineHealth(days: HealthPeriod = 30, now: Date = new Date()): Promise<PipelineHealth> {
  await requireAdmin();
  const since = new Date(now.getTime() - days * 24 * HOUR);
  const inPeriod = and(gte(pipelineEvents.createdAt, since), lte(pipelineEvents.createdAt, now));
  const checkResult = sql`${pipelineEvents.stage} = 'checks' and ${pipelineEvents.code} in ('article_held', 'article_clear')`;
  const ownOffers = sql`starts_with(${pipelineEvents.code}, 'own_offers_')`;
  const assessedAt = sql<string>`${articles.assessment} ->> 'assessedAt'`;

  const [first, results, assessed, research, offerReasons, fallbacks, waiting, approved, added] = await Promise.all([
    db.select({ at: min(pipelineEvents.createdAt) }).from(pipelineEvents),
    db.select({ code: pipelineEvents.code, detail: pipelineEvents.detail }).from(pipelineEvents).where(and(inPeriod, checkResult)),
    // The saved time is ISO in UTC, so it compares as text: a malformed one can only be left out.
    db
      .select({ assessment: articles.assessment, revision: reviewHashSql })
      .from(articles)
      .innerJoin(websites, eq(websites.id, articles.websiteId))
      .where(and(isNotNull(articles.assessment), sql`${assessedAt} >= ${since.toISOString()}`, sql`${assessedAt} <= ${now.toISOString()}`))
      .orderBy(desc(assessedAt))
      .limit(MAX_ASSESSED + 1),
    db
      .select({
        status: sql<string>`coalesce(${articles.research} ->> 'status', 'none')`,
        outcome: sql<string | null>`${articles.research} #>> '{diagnostics,outcome}'`,
        articles: count(),
      })
      .from(articles)
      .innerJoin(websites, eq(websites.id, articles.websiteId))
      .where(and(isNull(articles.translationOf), sql`exists (
        select 1 from article_versions v where v.article_id = articles.id and ${writtenVersion}
          and v.created_at >= ${since.toISOString()}::timestamp and v.created_at <= ${now.toISOString()}::timestamp
      )`))
      .groupBy(sql`1`, sql`2`)
      .orderBy(sql`3 desc`, sql`1`, sql`2`),
    db
      .select({ code: pipelineEvents.code, articles: sql<number>`count(distinct ${pipelineEvents.articleId})::int` })
      .from(pipelineEvents)
      .where(and(inPeriod, ownOffers))
      .groupBy(pipelineEvents.code)
      .orderBy(sql`2 desc`, pipelineEvents.code),
    db
      .select({
        stage: pipelineEvents.stage, code: pipelineEvents.code, level: pipelineEvents.level,
        times: count(),
        articles: sql<number>`count(distinct ${pipelineEvents.articleId})::int`,
        websites: sql<number>`count(distinct ${pipelineEvents.websiteId})::int`,
        lastAt: max(pipelineEvents.createdAt),
      })
      .from(pipelineEvents)
      .where(and(inPeriod, sql`not (${checkResult})`, sql`not ${ownOffers}`))
      .groupBy(pipelineEvents.stage, pipelineEvents.code, pipelineEvents.level)
      .orderBy(pipelineEvents.stage, sql`4 desc`, pipelineEvents.code),
    db
      .select({ id: articles.id, writtenAt: lastWrittenAtSql })
      .from(articles)
      .innerJoin(websites, eq(websites.id, articles.websiteId))
      .where(waitingForReviewSql),
    db
      .select({
        approved: articles.reviewApprovedHash,
        written: sql<string | null>`(
          select v.revision_hash from article_versions v where v.article_id = articles.id and ${writtenVersion}
          order by v.created_at, v.id limit 1
        )`,
      })
      .from(articles)
      .innerJoin(websites, eq(websites.id, articles.websiteId))
      .where(and(
        eq(articles.reviewStatus, "approved"), gte(articles.reviewApprovedAt, since), lte(articles.reviewApprovedAt, now),
        isNotNull(articles.reviewApprovedBy), ne(articles.reviewApprovedBy, AUTO_RELEASE_ACTOR),
      )),
    db
      .select({
        createdAt: websites.createdAt,
        written: sql<boolean>`exists (select 1 from articles a where a.website_id = websites.id and a.translation_of is null and a.body_html is not null)`,
        writtenAt: sql<Date | null>`(
          select min(v.created_at) from article_versions v join articles a on a.id = v.article_id
          where a.website_id = websites.id and a.translation_of is null and ${writtenVersion}
        )`.mapWith(websites.createdAt),
        live: sql<boolean>`exists (select 1 from articles a where a.website_id = websites.id and a.translation_of is null and (a.status = 'published' or a.first_live_at is not null))`,
        liveAt: sql<Date | null>`(
          select min(a.first_live_at) from articles a where a.website_id = websites.id and a.translation_of is null
        )`.mapWith(websites.createdAt),
      })
      .from(websites)
      .where(and(gte(websites.createdAt, since), lte(websites.createdAt, now))),
  ]);

  const whenWritten = { clear: 0, held: 0, blocked: 0 };
  const current = { clear: 0, held: 0, blocked: 0, unreadable: 0, capped: assessed.length > MAX_ASSESSED };
  const offers = { found: 0, none: 0, reasons: offerReasons.map((row) => ({ code: codeOf(row.code), articles: row.articles })) };
  const checks = new Map<string, HoldingCheck>();
  const open = (code: string, status: OpenStatus, when: "whenWritten" | "now") => {
    const row = checks.get(code) ?? { code, whenWritten: 0, now: 0, worst: status };
    row[when] += 1;
    if (OPEN.indexOf(status) < OPEN.indexOf(row.worst)) row.worst = status;
    checks.set(code, row);
  };

  for (const { code, detail } of results) {
    const found = Object.entries((detail ?? {}) as Record<string, unknown>).filter((entry): entry is [string, OpenStatus] => isOpen(entry[1]));
    if (code === "article_clear") whenWritten.clear += 1;
    else if (found.some(([, status]) => status === "block")) whenWritten.blocked += 1;
    else whenWritten.held += 1;
    for (const [check, status] of found) open(codeOf(check), status, "whenWritten");
  }

  for (const row of assessed.slice(0, MAX_ASSESSED)) {
    const assessment = readAssessment(row.assessment);
    if (!assessment) {
      current.unreadable += 1;
      continue;
    }
    const verdict = assessmentVerdict(assessment, row.revision);
    current[verdict === "review" ? "held" : verdict] += 1;
    if (assessment.basis.offers.length > 0) offers.found += 1;
    else offers.none += 1;

    // Once per article and check, the most serious first (openFindings' order).
    const seen = new Set<string>();
    for (const finding of openFindings(assessment)) {
      const code = codeOf(finding.code);
      if (seen.has(code) || !isOpen(finding.status)) continue;
      seen.add(code);
      open(code, finding.status, "now");
    }
    if (assessment.revision !== row.revision) open("text_changed_since_check", "unavailable", "now");
    const present = new Set(assessment.checks.map((check) => check.component));
    if (MANDATORY_COMPONENTS.some((component) => !present.has(component))) open("check_without_result", "unavailable", "now");
  }

  const dated = waiting.filter((row): row is { id: string; writtenAt: Date } => row.writtenAt !== null);
  const acceptance = { unchanged: 0, changed: 0, unrecorded: 0 };
  for (const row of approved) {
    if (!row.written || !row.approved) acceptance.unrecorded += 1;
    else if (row.written === row.approved) acceptance.unchanged += 1;
    else acceptance.changed += 1;
  }

  const elapsed = (at: Date | null, from: Date) => (at ? [at.getTime() - from.getTime()] : []);
  return {
    days, since, until: now,
    recordedSince: first[0]?.at ?? null,
    whenWritten,
    now: current,
    checks: [...checks.values()].sort((a, b) => b.whenWritten - a.whenWritten || b.now - a.now || a.code.localeCompare(b.code)),
    research: research.map((row) => ({ status: codeOf(row.status), outcome: row.outcome === null ? null : codeOf(row.outcome), articles: row.articles })),
    offers,
    fallbacks: fallbacks.map((row) => ({
      ...row, stage: codeOf(row.stage), code: codeOf(row.code), level: row.level as "info" | "warning" | "error", lastAt: row.lastAt ?? now,
    })),
    waiting: {
      count: waiting.length,
      unrecorded: waiting.length - dated.length,
      oldest: dated.sort((a, b) => a.writtenAt.getTime() - b.writtenAt.getTime())[0] ?? null,
    },
    acceptance,
    websites: {
      added: added.length,
      firstDraft: durations(added.flatMap((site) => elapsed(site.writtenAt, site.createdAt)), {
        unrecorded: added.filter((site) => site.written && !site.writtenAt).length,
        waiting: added.filter((site) => !site.written && !site.writtenAt).length,
      }),
      live: durations(added.flatMap((site) => elapsed(site.liveAt, site.createdAt)), {
        unrecorded: added.filter((site) => site.live && !site.liveAt).length,
        waiting: added.filter((site) => !site.live).length,
      }),
    },
  };
}
