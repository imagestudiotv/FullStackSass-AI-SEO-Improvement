import "server-only";

import { and, count, countDistinct, desc, eq, gte, inArray, isNotNull, lte, max, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { findTrafficChanges } from "@/lib/articles/decay";
import { db } from "@/lib/db";
import { articles, competitors, gscMetrics, gscPageMetrics, searchImportCoverage, sitePosts, websites } from "@/lib/db/schema";

import type { CollectInput } from "../load";
import { pageKey } from "../page";

import { STEP3_KINDS } from "./kinds";

/**
 * What Google Search Console says about the website, read from the rows the
 * daily import already stored (inngest/functions/import-analytics.ts). No
 * call to Google.
 *
 * What the stored numbers are not, and what is done about it:
 *  - Google leaves rare searches out of the rows by search. A search that is
 *    there has its own true numbers; one that is not there says nothing.
 *  - The import takes at most 25,000 rows by search, so a large website's
 *    numbers can be too low, never too high.
 *  - One search can show two pages at once, and Google then counts it once
 *    for each page. Impressions are never added up over pages.
 *  - The last days are still missing (about three). Every period ends on the
 *    newest day Google reported, and an import that stopped is not used.
 *  - A domain property covers every subdomain: only rows of the website's own
 *    host count.
 */

/** Days in a period: four whole weeks, as everywhere in the app (lib/articles/decay.ts). */
export const PERIOD_DAYS = 28;
/** A period by search needs rows on this many of its days: a new website, or an import with gaps, is not judged. */
export const MIN_DAYS_WITH_ROWS = 20;
/** Older than this, the import stopped. */
const STALE_DAYS = 7;
/** Searches seen less than this in a period are never used. */
const MIN_PAIR_IMPRESSIONS = 20;
/** The most search and page pairs read, the most shown first. */
export const MAX_PAIRS = 3000;
const MAX_POSTS = 5000;
/** Searches looked at for pages that take turns. */
const MAX_SHARED = 150;
/** The whole step's time limit. */
export const STEP3_MS = 30_000;

const DAY = 86_400_000;

/** One search and one page Google showed for it, over the period. */
export type SearchPair = {
  search: string;
  /** pageKey() of the page; with its ?search when it has one that matters, so it matches no known page. */
  key: string;
  clicks: number;
  impressions: number;
  /** Average place, weighted by impressions. */
  position: number;
  /** Days it was shown. */
  days: number;
  /** Share of the impressions at place 10 or better, 0 to 1. */
  firstPage: number;
  /** Clicks on ANY page of the website for this search. */
  searchClicks: number;
};

/** For a search with several pages: how often this page was the one highest up. */
export type TurnRow = {
  search: string;
  key: string;
  /** Days it was the highest. */
  lead: number;
  /** Times it took over from another page. */
  takeovers: number;
  /** Days it led while a second page of the website was on the first page too: two places at once, which is good. */
  both: number;
};

/** A page's clicks from Google, two periods one after the other. */
export type PageTrend = {
  key: string;
  /** Eight weeks, oldest first; the first four are the earlier period. */
  weeks: number[];
  impressionsBefore: number;
  impressionsAfter: number;
  positionBefore: number;
  positionAfter: number;
  /** The same two periods a year ago, where they are stored. */
  yearAgo: { before: number; after: number };
  /** decay.ts lists it as losing clicks, so the customer sees it under Losing Traffic too. */
  listed: boolean;
};

export type SearchData = {
  /** The website's own names, and its known competitors': searches for a business by name are left out. */
  names: string[];
  rivals: string[];
  /** Articles and blog posts: never a page of the business. */
  posts: { key: string; title: string }[];
  pairs?: SearchPair[];
  turns?: TurnRow[];
  /** Only when the import covers both periods completely. */
  trends?: PageTrend[];
};

/** What step 3 needs beyond the pages themselves. */
export type Step3Data = { search?: SearchData };

const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Added to an address by advertising and by Google itself: the same page without them. */
const TRACKING = "(utm_[a-z]+|gclid|gbraid|wbraid|gad_source|gad_campaignid|fbclid|msclkid|srsltid|_gl|mc_cid|mc_eid)=[^&#]*&?";

const hostSql = (url: AnyPgColumn) => sql`regexp_replace(lower(split_part(${url}, '/', 3)), '^www\\.', '')`;

/** "/services" of any form of the address (http, www, #part, closing slash). What is left of ?search stays. */
const pathSql = (url: AnyPgColumn): SQL<string> =>
  sql<string>`coalesce(nullif(regexp_replace(regexp_replace(regexp_replace(regexp_replace(${url}, '^https?://[^/]+', '', 'i'), '#.*$', ''), ${TRACKING}, '', 'gi'), '/*[?&]*$', ''), ''), '/')`;

const keyOf = (host: string, path: string): string => {
  const at = path.indexOf("?");
  return at < 0 ? pageKey(`https://${host}${path}`) : `${host}${path}`;
};

const weighted = (position: SQL | AnyPgColumn, impressions: SQL | AnyPgColumn) => sql<number | null>`(sum(${position} * ${impressions}) / nullif(sum(${impressions}), 0))::float`;

async function names(input: CollectInput, host: string): Promise<Pick<SearchData, "names" | "rivals">> {
  const [[site], rivals] = await Promise.all([
    db.select({ brandName: websites.brandName }).from(websites).where(eq(websites.id, input.websiteId)).limit(1),
    db.select({ domain: competitors.domain }).from(competitors).where(eq(competitors.websiteId, input.websiteId)).limit(50),
  ]);
  const label = (domain: string) => domain.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[./:]/)[0].replace(/-/g, " ");
  return { names: [site?.brandName?.trim() ?? "", label(host)].filter(Boolean), rivals: rivals.map((rival) => label(rival.domain)).filter(Boolean) };
}

async function posts(websiteId: string): Promise<SearchData["posts"]> {
  const [own, written] = await Promise.all([
    db.select({ url: sitePosts.url, title: sitePosts.title }).from(sitePosts).where(eq(sitePosts.websiteId, websiteId)).limit(MAX_POSTS),
    db.select({ url: articles.publishedUrl, title: articles.title }).from(articles).where(and(eq(articles.websiteId, websiteId), isNotNull(articles.publishedUrl))).limit(MAX_POSTS),
  ]);
  return [...own, ...written].flatMap((row) => (row.url ? [{ key: pageKey(row.url), title: row.title }] : []));
}

/** The period the rows by search cover, or null when they are old, few or full of gaps. */
async function searchPeriod(input: CollectInput, host: string): Promise<{ from: string; to: string } | null> {
  const { websiteId } = input;
  const [[coverage], [newest]] = await Promise.all([
    db.select().from(searchImportCoverage).where(eq(searchImportCoverage.websiteId, websiteId)).limit(1),
    db.select({ date: max(gscPageMetrics.date) }).from(gscPageMetrics).where(eq(gscPageMetrics.websiteId, websiteId)),
  ]);
  const to = newest?.date ?? null;
  if (!coverage || !to || input.now.getTime() - Date.parse(`${to}T00:00:00Z`) > (STALE_DAYS + 1) * DAY) return null;
  const from = shift(to, 1 - PERIOD_DAYS);
  if (coverage.startDate > from || coverage.endDate < to) return null;
  // The rows by search are written after the rest: an import that stopped in between leaves them behind.
  const [rows] = await db
    .select({ days: countDistinct(gscMetrics.date), last: max(gscMetrics.date) })
    .from(gscMetrics)
    .where(and(eq(gscMetrics.websiteId, websiteId), gte(gscMetrics.date, from), lte(gscMetrics.date, to), isNotNull(gscMetrics.query), sql`${hostSql(gscMetrics.pageUrl)} = ${host}`));
  if (!rows?.last || Number(rows.days) < MIN_DAYS_WITH_ROWS || rows.last < shift(to, -3)) return null;
  return { from, to };
}

/** One row per search, page and day: the address in all its forms is one page. */
function daily(websiteId: string, host: string, period: { from: string; to: string }) {
  const g = gscMetrics;
  const rows = db
    .select({
      search: sql<string>`regexp_replace(trim(lower(${g.query})), '\\s+', ' ', 'g')`.as("search"),
      path: pathSql(g.pageUrl).as("path"),
      date: g.date,
      clicks: g.clicks,
      impressions: g.impressions,
      position: g.position,
    })
    .from(g)
    .where(and(eq(g.websiteId, websiteId), gte(g.date, period.from), lte(g.date, period.to), isNotNull(g.query), sql`${g.position} >= 1`, sql`${hostSql(g.pageUrl)} = ${host}`))
    .as("rows");
  return db
    .select({
      search: rows.search,
      path: rows.path,
      date: rows.date,
      clicks: sql<number>`sum(${rows.clicks})`.as("day_clicks"),
      // Not added up: a #part of a page shown under the page is the same time shown.
      impressions: sql<number>`max(${rows.impressions})`.as("day_impressions"),
      position: weighted(sql`${rows.position}`, sql`${rows.impressions}`).as("day_position"),
    })
    .from(rows)
    .groupBy(rows.search, rows.path, rows.date)
    .as("daily");
}

async function searchPairs(websiteId: string, host: string, period: { from: string; to: string }): Promise<SearchPair[]> {
  const d = daily(websiteId, host, period);
  const pairs = db
    .select({
      search: d.search,
      path: d.path,
      clicks: sql<number>`sum(${d.clicks})::int`.as("pair_clicks"),
      impressions: sql<number>`sum(${d.impressions})::int`.as("pair_impressions"),
      position: weighted(sql`${d.position}`, sql`${d.impressions}`).as("pair_position"),
      days: sql<number>`count(*)::int`.as("pair_days"),
      firstPage: sql<number>`(coalesce(sum(${d.impressions}) filter (where ${d.position} <= 10), 0)::float / nullif(sum(${d.impressions}), 0))`.as("pair_first"),
      searchClicks: sql<number>`(sum(sum(${d.clicks})) over (partition by ${d.search}))::int`.as("search_clicks"),
    })
    .from(d)
    .groupBy(d.search, d.path)
    .as("pairs");
  const rows = await db
    .select()
    .from(pairs)
    .where(sql`${pairs.impressions} >= ${MIN_PAIR_IMPRESSIONS}`)
    .orderBy(desc(pairs.impressions), pairs.search, pairs.path)
    .limit(MAX_PAIRS);
  return rows.map(({ path, ...row }) => ({
    search: row.search,
    key: keyOf(host, path),
    clicks: Number(row.clicks),
    impressions: Number(row.impressions),
    position: Number(row.position),
    days: Number(row.days),
    firstPage: Number(row.firstPage),
    searchClicks: Number(row.searchClicks),
  }));
}

/** For the searches with several pages: which one was highest, day by day. */
async function pageTurns(websiteId: string, host: string, period: { from: string; to: string }, pairs: SearchPair[]): Promise<TurnRow[]> {
  const pages = new Map<string, number>();
  for (const pair of pairs) if (pair.days >= 5) pages.set(pair.search, (pages.get(pair.search) ?? 0) + 1);
  const shared = [...pages].filter(([, n]) => n >= 2).map(([search]) => search).slice(0, MAX_SHARED);
  if (shared.length === 0) return [];
  const d = daily(websiteId, host, period);
  const ranked = db
    .select({
      search: d.search,
      path: d.path,
      date: d.date,
      place: sql<number>`row_number() over (partition by ${d.search}, ${d.date} order by ${d.position}, ${d.impressions} desc, ${d.path})`.as("place"),
      firsts: sql<number>`count(*) filter (where ${d.position} <= 10) over (partition by ${d.search}, ${d.date})`.as("firsts"),
    })
    .from(d)
    .where(inArray(d.search, shared))
    .as("ranked");
  const leaders = db
    .select({ search: ranked.search, path: ranked.path, firsts: ranked.firsts, previous: sql<string | null>`lag(${ranked.path}) over (partition by ${ranked.search} order by ${ranked.date})`.as("previous") })
    .from(ranked)
    .where(sql`${ranked.place} = 1`)
    .as("leaders");
  const rows = await db
    .select({
      search: leaders.search,
      path: leaders.path,
      lead: count(),
      takeovers: sql<number>`count(*) filter (where ${leaders.previous} <> ${leaders.path})::int`,
      both: sql<number>`count(*) filter (where ${leaders.firsts} >= 2)::int`,
    })
    .from(leaders)
    .groupBy(leaders.search, leaders.path)
    .limit(MAX_PAIRS);
  return rows.map((row) => ({ search: row.search, key: keyOf(host, row.path), lead: Number(row.lead), takeovers: Number(row.takeovers), both: Number(row.both) }));
}

/** Clicks per page and week in the last two periods; undefined when they cannot be compared. */
async function pageTrends(input: CollectInput, host: string): Promise<PageTrend[] | undefined> {
  const { websiteId } = input;
  // The same periods, the same test for a complete import and the same list as the customer's Losing Traffic page.
  const report = await findTrafficChanges(websiteId, input.now);
  if (report.dataStatus !== "ready" || !report.windowEnd) return undefined;
  const to = report.windowEnd;
  const from = shift(to, 1 - 2 * PERIOD_DAYS);
  const middle = shift(to, 1 - PERIOD_DAYS);
  const p = gscPageMetrics;
  const base = db
    .select({ path: pathSql(p.pageUrl).as("path"), date: p.date, clicks: p.clicks, impressions: p.impressions, position: p.position })
    .from(p)
    .where(and(eq(p.websiteId, websiteId), sql`${hostSql(p.pageUrl)} = ${host}`, sql`(${p.date} between ${from}::date and ${to}::date or ${p.date} between ${shift(from, -364)}::date and ${shift(to, -364)}::date)`))
    .as("base");
  const total = (value: SQL, start: string, end: string) => sql<number>`coalesce(sum(${value}) filter (where ${base.date} between ${start}::date and ${end}::date), 0)`;
  const week = (index: number) => total(sql`${base.clicks}`, shift(from, index * 7), shift(from, index * 7 + 6));
  const between = (start: string, end: string) => ({
    impressions: total(sql`${base.impressions}`, start, end),
    placed: total(sql`${base.position} * ${base.impressions}`, start, end),
  });
  const before = between(from, shift(middle, -1));
  const after = between(middle, to);
  const rows = await db
    .select({
      path: base.path,
      w0: week(0), w1: week(1), w2: week(2), w3: week(3), w4: week(4), w5: week(5), w6: week(6), w7: week(7),
      impressionsBefore: before.impressions,
      impressionsAfter: after.impressions,
      placedBefore: before.placed,
      placedAfter: after.placed,
      yearBefore: total(sql`${base.clicks}`, shift(from, -364), shift(middle, -365)),
      yearAfter: total(sql`${base.clicks}`, shift(middle, -364), shift(to, -364)),
    })
    .from(base)
    .groupBy(base.path)
    .orderBy(desc(sql`sum(${base.clicks})`), base.path)
    .limit(MAX_PAIRS);
  const listed = new Set(report.losingClicks.map((change) => pageKey(change.pageUrl)));
  return rows.map((row) => {
    const key = keyOf(host, row.path);
    const impressionsBefore = Number(row.impressionsBefore);
    const impressionsAfter = Number(row.impressionsAfter);
    return {
      key,
      weeks: [row.w0, row.w1, row.w2, row.w3, row.w4, row.w5, row.w6, row.w7].map(Number),
      impressionsBefore,
      impressionsAfter,
      positionBefore: impressionsBefore > 0 ? Number(row.placedBefore) / impressionsBefore : 0,
      positionAfter: impressionsAfter > 0 ? Number(row.placedAfter) / impressionsAfter : 0,
      yearAgo: { before: Number(row.yearBefore), after: Number(row.yearAfter) },
      listed: listed.has(key),
    };
  });
}

async function read(input: CollectInput): Promise<Step3Data> {
  const host = new URL(input.homepageUrl).hostname.toLowerCase().replace(/^www\./, "");
  const bySearch = ["search_not_clicked", "almost_first_page", "unanswered_searches", "competing_pages"].some((kind) => input.kinds.has(kind));
  const period = bySearch ? await searchPeriod(input, host) : null;
  const trends = input.kinds.has("losing_visitors") ? await pageTrends(input, host) : undefined;
  if (!period && !trends) return {};
  const data: SearchData = { ...(await names(input, host)), posts: await posts(input.websiteId), ...(trends ? { trends } : {}) };
  if (period) {
    data.pairs = await searchPairs(input.websiteId, host, period);
    if (input.kinds.has("competing_pages")) data.turns = await pageTurns(input.websiteId, host, period, data.pairs);
  }
  return { search: data };
}

/** Read once per scan, only when one of the step's kinds is wanted. It never throws: what cannot be read is left out, and its rules stay quiet. */
export async function collectStep3(input: CollectInput, limitMs = STEP3_MS): Promise<Step3Data> {
  if (!STEP3_KINDS.some((kind) => input.kinds.has(kind))) return {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read(input),
      new Promise<Step3Data>((resolve) => {
        timer = setTimeout(() => resolve({}), limitMs);
      }),
    ]);
  } catch (error) {
    console.error("[opportunities] Search Console rows could not be read", error instanceof Error ? error.message : error);
    return {};
  } finally {
    clearTimeout(timer);
  }
}
