import "server-only";

import { and, asc, eq, gte, inArray, isNotNull, ne, sql } from "drizzle-orm";

import { comparableLinkUrl } from "@/lib/backlinks/follow";
import { db } from "@/lib/db";
import { backlinkRequests, backlinkTargets, pages, placements, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { ANCHOR_WINDOW_DAYS, type AnchorKind, type AnchorUse } from "./anchors";
import type { TargetPage } from "./placement";
import type { LinkEdge } from "./rules";

/**
 * Backlink matching v2: the reads the ranking needs - the network's link
 * graph, how many links hosts gave this month, the anchors used per target
 * page, and each receiving website's target pages with their crawl data.
 */

const DAY_MS = 86_400_000;

/** Every link in the network, withdrawn ones excepted: host -> receiving website, when placed. */
export async function linkEdges(executor: Pick<Executor, "select"> = db): Promise<LinkEdge[]> {
  const rows = await executor
    .select({ host: placements.hostWebsiteId, target: backlinkRequests.websiteId, at: placements.createdAt })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(and(isNotNull(placements.hostWebsiteId), ne(placements.status, "cancelled")));
  return rows.filter((row): row is { host: string; target: string; at: Date } => Boolean(row.host)).map((row) => ({ ...row, at: new Date(row.at) }));
}

/** What a host's monthly cap counts: links on their way or placed, this calendar month (database clock, UTC in production). */
const COUNTED = ["pending", "drafted", "published", "live", "unverified"];

export async function hostedThisMonth(websiteIds: string[], executor: Pick<Executor, "select"> = db): Promise<Map<string, number>> {
  const out = new Map<string, number>(websiteIds.map((id) => [id, 0]));
  if (websiteIds.length === 0) return out;
  const rows = await executor
    .select({ host: placements.hostWebsiteId, n: sql<number>`count(*)::int` })
    .from(placements)
    .where(
      and(
        inArray(placements.hostWebsiteId, websiteIds),
        inArray(placements.status, COUNTED),
        sql`${placements.createdAt} >= date_trunc('month', localtimestamp)`,
      ),
    )
    .groupBy(placements.hostWebsiteId);
  for (const row of rows) if (row.host) out.set(row.host, Number(row.n));
  return out;
}

/** Anchors used per target page (comparableLinkUrl key) within ANCHOR_WINDOW_DAYS. */
export async function anchorHistory(targetUrls: string[], now: Date = new Date()): Promise<Map<string, AnchorUse[]>> {
  const out = new Map<string, AnchorUse[]>();
  const urls = [...new Set(targetUrls)];
  if (urls.length === 0) return out;
  // Matched on the stored URL and its trailing-slash twin; grouped by the comparable form.
  const variants = [...new Set(urls.flatMap((url) => [url, url.endsWith("/") ? url.slice(0, -1) : `${url}/`]))];
  const rows = await db
    .select({ url: backlinkRequests.targetUrl, anchor: placements.anchor, kind: placements.anchorKind, at: placements.createdAt })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(
      and(
        inArray(backlinkRequests.targetUrl, variants),
        isNotNull(placements.anchor),
        ne(placements.status, "cancelled"),
        gte(placements.createdAt, new Date(now.getTime() - ANCHOR_WINDOW_DAYS * DAY_MS)),
      ),
    );
  for (const row of rows) {
    const key = comparableLinkUrl(row.url);
    const list = out.get(key) ?? [];
    list.push({ anchor: row.anchor ?? "", kind: (row.kind as AnchorKind | null) ?? null, at: new Date(row.at) });
    out.set(key, list);
  }
  return out;
}

/** A target page and what the crawl knows of it (crawled false: never crawled, facts unknown). */
export type ReceivingTarget = TargetPage & { crawled: boolean; meta: string | null; words: number | null };

export type ReceivingSite = { websiteId: string; url: string; domain: string; brandName: string | null; targets: ReceivingTarget[] };

/**
 * Each receiving website's target pages (backlink_targets, in the owner's
 * order; its homepage when it listed none), with what the crawl knows of each.
 */
export async function receivingSites(websiteIds: string[]): Promise<Map<string, ReceivingSite>> {
  const out = new Map<string, ReceivingSite>();
  if (websiteIds.length === 0) return out;
  const siteRows = await db
    .select({ id: websites.id, url: websites.url, domain: websites.domain, brandName: websites.brandName })
    .from(websites)
    .where(inArray(websites.id, websiteIds));
  const targetRows = await db
    .select({ websiteId: backlinkTargets.websiteId, url: backlinkTargets.url, note: backlinkTargets.note, priority: backlinkTargets.priority })
    .from(backlinkTargets)
    .where(inArray(backlinkTargets.websiteId, websiteIds))
    .orderBy(asc(backlinkTargets.position));

  const wanted = new Map<string, { websiteId: string; url: string; note: string | null; priority: string }[]>();
  for (const site of siteRows) {
    const own = targetRows.filter((row) => row.websiteId === site.id);
    const homepage = /^https?:\/\//i.test(site.url) ? site.url : `https://${site.domain}/`;
    wanted.set(site.id, own.length ? own : [{ websiteId: site.id, url: homepage, note: null, priority: "low" }]);
  }
  const allUrls = [...wanted.values()].flat().map((t) => t.url);
  const variants = [...new Set(allUrls.flatMap((url) => [url, url.endsWith("/") ? url.slice(0, -1) : `${url}/`]))];
  const crawl = variants.length
    ? await db
        .select({ websiteId: pages.websiteId, url: pages.url, title: pages.title, h1: pages.h1, headings: pages.headings, meta: pages.metaDescription, words: pages.wordCount })
        .from(pages)
        .where(and(inArray(pages.websiteId, websiteIds), inArray(pages.url, variants)))
    : [];
  const crawled = new Map(crawl.map((row) => [`${row.websiteId}|${comparableLinkUrl(row.url)}`, row]));

  for (const site of siteRows) {
    out.set(site.id, {
      websiteId: site.id,
      url: site.url,
      domain: site.domain,
      brandName: site.brandName,
      targets: (wanted.get(site.id) ?? []).map((target) => {
        const page = crawled.get(`${site.id}|${comparableLinkUrl(target.url)}`);
        return {
          url: target.url,
          priority: target.priority,
          note: target.note,
          title: page?.title ?? null,
          h1: page?.h1 ?? null,
          headings: page?.headings ?? null,
          crawled: Boolean(page),
          meta: page?.meta ?? null,
          words: page?.words ?? null,
        };
      }),
    });
  }
  return out;
}
