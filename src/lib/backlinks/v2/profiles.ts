import "server-only";

import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import { readOneAuthority } from "@/lib/authority/metric";
import { ownBlogConnectedSql } from "@/lib/blog/made-with/network-connection";
import { db } from "@/lib/db";
import {
  articles,
  backlinkSiteProfiles,
  integrationKeys,
  integrations,
  networkSites,
  pages,
  placements,
  siteDailyMetrics,
  sitePosts,
  websites,
} from "@/lib/db/schema";
import { isPublishingConnection } from "@/lib/publishing/kinds";

import { eligibility, readQuality, spamWords, THIN_WORDS, type EligibilityReason, type SiteQuality } from "./quality";
import { averageEmbedding, extractTopics, headingTexts, readVector, type Topic } from "./topics";

/**
 * Backlink matching v2: building and reading a website's profile
 * (backlink_site_profiles). Everything comes from data RepGet already holds -
 * the crawl (pages), the WordPress inventory (site_posts), the connection,
 * Domain Authority, analytics and the network's own placements. No AI call,
 * no request to the website: recomputing is a few reads per website.
 *
 * Recomputed weekly for every Partner Network website
 * (inngest/functions/backlink-matching-v2.ts) and on an administrator's
 * request (Operations -> Backlink matching v2 -> Recompute profiles).
 */

/** Pages read per website for topics and quality: the longest first. */
const PAGES_READ = 400;
/** Pages whose embeddings are averaged into the topic embedding: the longest ones that have one. */
const EMBEDDED_PAGES = 20;
const DAY_MS = 86_400_000;

export type SiteProfile = {
  websiteId: string;
  topics: Topic[];
  embedding: number[] | null;
  quality: SiteQuality;
  eligible: boolean;
  reasons: EligibilityReason[];
  computedAt: Date;
};

const iso = (date: Date | null | undefined) => (date ? new Date(date).toISOString() : null);
const latest = (...dates: (string | null)[]) => dates.filter((d): d is string => Boolean(d)).sort().at(-1) ?? null;

/** Reads every fact and computes one website's profile, without storing it. */
export async function computeProfile(websiteId: string, now: Date = new Date()): Promise<SiteProfile | null> {
  const [site] = await db.select({ id: websites.id, domain: websites.domain }).from(websites).where(eq(websites.id, websiteId)).limit(1);
  if (!site) return null;

  const pageRows = await db
    .select({
      title: pages.title,
      h1: pages.h1,
      headings: pages.headings,
      meta: pages.metaDescription,
      words: pages.wordCount,
      statusCode: pages.statusCode,
      crawledAt: pages.crawledAt,
    })
    .from(pages)
    .where(eq(pages.websiteId, websiteId))
    .orderBy(sql`${pages.wordCount} desc nulls last`, asc(pages.url))
    .limit(PAGES_READ);
  const ok = pageRows.filter((page) => page.statusCode === null || (page.statusCode >= 200 && page.statusCode < 300));

  const embeddingRows = await db
    .select({ embedding: pages.embedding })
    .from(pages)
    .where(and(eq(pages.websiteId, websiteId), isNotNull(pages.embedding)))
    .orderBy(sql`${pages.wordCount} desc nulls last`, asc(pages.url))
    .limit(EMBEDDED_PAGES);
  const embedding = averageEmbedding(embeddingRows.map((row) => readVector(row.embedding)).filter((v): v is number[] => v !== null));

  const [{ inventory }] = await db.select({ inventory: sql<number>`count(*)::int` }).from(sitePosts).where(eq(sitePosts.websiteId, websiteId));

  const since90 = new Date(now.getTime() - 90 * DAY_MS).toISOString();
  const [live] = await db
    .select({
      total: sql<number>`count(*)::int`,
      recent: sql<number>`count(*) filter (where ${articles.firstLiveAt} >= ${since90}::timestamp)::int`,
      newest: sql<Date | null>`max(${articles.firstLiveAt})`,
    })
    .from(articles)
    .where(and(eq(articles.websiteId, websiteId), isNotNull(articles.firstLiveAt)));

  const [plugin] = await db
    .select({ seen: sql<Date | null>`max(${integrationKeys.lastUsedAt})` })
    .from(integrationKeys)
    .where(and(eq(integrationKeys.websiteId, websiteId), isNull(integrationKeys.revokedAt)));
  const [cms] = await db
    .select({ seen: sql<Date | null>`max(greatest(${integrations.verifiedAt}, ${integrations.updatedAt}))`, n: sql<number>`count(*)::int` })
    .from(integrations)
    .where(and(eq(integrations.websiteId, websiteId), isPublishingConnection()));
  const pluginSeen = iso(plugin?.seen ?? null);
  const newestLive = iso(live?.newest ?? null);
  // A CMS connection does not check in: it is seen when verified, changed, or when an article went out through it.
  // RepGet's own website publishes by posting to its blog (lib/blog/made-with/network-connection.ts): seen when an article went out.
  const [own] = await db.select({ connected: ownBlogConnectedSql(sql`${websiteId}::uuid`) }).from(sql`(select 1) as one`);
  const cmsSeen = Number(cms?.n ?? 0) > 0 || own?.connected ? latest(iso(cms?.seen ?? null), newestLive) : null;
  const connection: SiteQuality["connection"] = pluginSeen && (!cmsSeen || pluginSeen >= cmsSeen) ? "plugin" : cmsSeen ? "cms" : pluginSeen ? "plugin" : "none";
  const connectionSeenAt = connection === "plugin" ? pluginSeen : connection === "cms" ? cmsSeen : null;

  const since28 = new Date(now.getTime() - 28 * DAY_MS).toISOString().slice(0, 10);
  const [traffic] = await db
    .select({
      days: sql<number>`count(*)::int`,
      total: sql<number>`coalesce(sum(coalesce(${siteDailyMetrics.gscClicks}, 0) + coalesce(${siteDailyMetrics.gaSessions}, 0)), 0)::int`,
    })
    .from(siteDailyMetrics)
    .where(and(eq(siteDailyMetrics.websiteId, websiteId), sql`${siteDailyMetrics.date} >= ${since28}::date`));

  const [hosted] = await db
    .select({
      recent: sql<number>`count(*) filter (where ${placements.createdAt} >= ${since90}::timestamp)::int`,
      live: sql<number>`count(*) filter (where ${placements.status} = 'live' and ${placements.removedDetectedAt} is null)::int`,
      gone: sql<number>`count(*) filter (where ${placements.status} in ('removed', 'unverified') or ${placements.removedDetectedAt} is not null)::int`,
    })
    .from(placements)
    .where(and(eq(placements.hostWebsiteId, websiteId), sql`${placements.status} <> 'cancelled'`));

  const authority = await readOneAuthority(site.domain);

  const words = ok.map((page) => page.words).filter((w): w is number => typeof w === "number");
  const spam = spamWords(ok.flatMap((page) => [page.title, page.h1, page.meta, ...headingTexts(page.headings)]));
  const liveTotal = Number(live?.total ?? 0);
  const liveRecent = Number(live?.recent ?? 0);
  const keptBase = Number(hosted?.live ?? 0) + Number(hosted?.gone ?? 0);
  const newestCrawl = iso(ok.map((page) => page.crawledAt).filter((d): d is Date => Boolean(d)).sort((a, b) => +b - +a)[0] ?? null);

  const quality: SiteQuality = {
    authority: authority?.status === "ok" ? authority.value : null,
    traffic28d: Number(traffic?.days ?? 0) > 0 ? Number(traffic?.total ?? 0) : null,
    pages: ok.length,
    inventoryPosts: Number(inventory ?? 0),
    thinShare: words.length ? Math.round((words.filter((w) => w < THIN_WORDS).length / words.length) * 1000) / 1000 : null,
    avgWords: words.length ? Math.round(words.reduce((sum, w) => sum + w, 0) / words.length) : null,
    avgHeadings: ok.length ? Math.round((ok.reduce((sum, page) => sum + headingTexts(page.headings).length, 0) / ok.length) * 10) / 10 : null,
    metaShare: ok.length ? Math.round((ok.filter((page) => Boolean(page.meta?.trim())).length / ok.length) * 1000) / 1000 : null,
    spamHits: spam.hits,
    spamTerms: spam.terms,
    outboundPerArticle: liveRecent > 0 ? Math.round((Number(hosted?.recent ?? 0) / liveRecent) * 100) / 100 : null,
    liveArticles: liveTotal,
    connection,
    connectionSeenAt,
    lastActivityAt: latest(connectionSeenAt, newestLive, newestCrawl),
    keptRatio: keptBase > 0 ? Math.round((Number(hosted?.live ?? 0) / keptBase) * 1000) / 1000 : null,
  };
  const verdict = eligibility(quality, now);
  return {
    websiteId,
    topics: extractTopics(ok),
    embedding,
    quality,
    eligible: verdict.eligible,
    reasons: verdict.reasons,
    computedAt: now,
  };
}

/** Computes and stores one website's profile. */
export async function refreshProfile(websiteId: string, now: Date = new Date()): Promise<SiteProfile | null> {
  const profile = await computeProfile(websiteId, now);
  if (!profile) return null;
  const values = {
    topics: profile.topics,
    topicEmbedding: profile.embedding,
    quality: profile.quality as unknown as Record<string, unknown>,
    eligible: profile.eligible,
    reasons: profile.reasons,
    computedAt: now,
  };
  await db
    .insert(backlinkSiteProfiles)
    .values({ websiteId, ...values })
    .onConflictDoUpdate({ target: backlinkSiteProfiles.websiteId, set: values });
  return profile;
}

/** Every Partner Network website, for the weekly recompute. */
export async function networkWebsiteIds(): Promise<string[]> {
  const rows = await db
    .select({ id: networkSites.websiteId })
    .from(networkSites)
    .where(eq(networkSites.acceptingLinks, true))
    .orderBy(asc(networkSites.websiteId));
  return rows.map((row) => row.id);
}

/** Stored profiles for these websites (missing ones are simply absent). */
export async function readProfiles(websiteIds: string[]): Promise<Map<string, SiteProfile>> {
  const out = new Map<string, SiteProfile>();
  const ids = [...new Set(websiteIds)];
  if (ids.length === 0) return out;
  const rows = await db.select().from(backlinkSiteProfiles).where(inArray(backlinkSiteProfiles.websiteId, ids));
  for (const row of rows) {
    out.set(row.websiteId, {
      websiteId: row.websiteId,
      topics: Array.isArray(row.topics) ? row.topics.filter((t) => t && typeof t.term === "string" && typeof t.weight === "number") : [],
      embedding: readVector(row.topicEmbedding),
      quality: readQuality(row.quality),
      eligible: row.eligible,
      reasons: (Array.isArray(row.reasons) ? row.reasons : []) as EligibilityReason[],
      computedAt: row.computedAt,
    });
  }
  return out;
}

/** When profiles were last computed, and how many are eligible - for the Operations panel. */
export async function profileSummary(): Promise<{ total: number; eligible: number; lastComputedAt: Date | null }> {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      eligible: sql<number>`count(*) filter (where ${backlinkSiteProfiles.eligible})::int`,
      last: sql<Date | null>`max(${backlinkSiteProfiles.computedAt})`,
    })
    .from(backlinkSiteProfiles);
  return { total: Number(row?.total ?? 0), eligible: Number(row?.eligible ?? 0), lastComputedAt: row?.last ? new Date(row.last) : null };
}

