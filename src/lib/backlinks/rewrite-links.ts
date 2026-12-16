import "server-only";

import * as cheerio from "cheerio";
import { and, asc, eq, inArray } from "drizzle-orm";

import { linkPhrase, linkTextFor, siteScope } from "@/lib/articles/link-guard";
import { storedRevision } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articles, backlinkRequests, placements, websites } from "@/lib/db/schema";

import { comparableLinkUrl } from "./follow";
import { suggestForTarget } from "./v2/exchange";
import { articleParagraphs, paragraphOfLink } from "./v2/placement";

/**
 * A REWRITE KEEPS THE PARTNER LINKS OF ITS ARTICLE (docs/specs/article-links).
 *
 * A rewrite is written from scratch, and until 16 Dec 2026 nothing told it
 * which links the article had been promised to carry: the new text lost them
 * while the placement stayed recorded on the article, and a requester could
 * stay charged for a link that was gone. Now, in this order:
 *
 *  1. the writer is asked to include the link (the brief's backlink);
 *  2. a link still missing afterwards is put back by restoreCarriedLinks, on
 *     its old words, or else in the most relevant paragraph;
 *  3. a link nothing could carry is settled by settleCarriedLinks: one never
 *     sent to a website waits for the next article again; one that is or may
 *     be live is left to the verifier, as before (no automatic refunds,
 *     client 2026-10-01).
 *
 * Only a link that IS in the article's text is carried: one the owner took
 * out by hand is not written back. No credits move here.
 */

/** Recorded on the article and already out of "pending" (which the writer takes by itself). */
const RECORDED = ["drafted", "published", "live", "unverified"];

/** Whether the text links to this page, however the writer spelled the address (a slash at the end): never a second link to it. */
function hasLinkTo(html: string, url: string): boolean {
  const wanted = comparableLinkUrl(url);
  const $ = cheerio.load(html, null, false);
  return $("a[href]")
    .toArray()
    .some((el) => comparableLinkUrl($(el).attr("href") ?? "") === wanted);
}

export type CarriedLink = {
  /** Null for a team link (articles.team_links), which has no placement. */
  placementId: string | null;
  url: string;
  anchor: string | null;
  /** Whether the text being rewritten has the link. */
  inText: boolean;
};

/** The partner and team links this article is recorded as carrying, read before a rewrite replaces its text. */
export async function carriedLinks(articleId: string): Promise<CarriedLink[]> {
  const [article] = await db
    .select({ bodyHtml: articles.bodyHtml, teamLinks: articles.teamLinks })
    .from(articles)
    .where(eq(articles.id, articleId))
    .limit(1);
  if (!article) return [];
  const rows = await db
    .select({ placementId: placements.id, url: backlinkRequests.targetUrl, anchor: placements.anchor })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(and(eq(placements.articleId, articleId), inArray(placements.status, RECORDED)))
    .orderBy(asc(placements.createdAt), asc(placements.id));

  const body = article.bodyHtml ?? "";
  const seen = new Set<string>();
  const links: CarriedLink[] = [];
  for (const row of [...rows, ...(article.teamLinks ?? []).map((link) => ({ placementId: null, url: link.url, anchor: null }))]) {
    if (seen.has(row.url)) continue;
    seen.add(row.url);
    links.push({ placementId: row.placementId, url: row.url, anchor: linkTextFor(body, row.url) || row.anchor, inText: hasLinkTo(body, row.url) });
  }
  return links;
}

/**
 * The links a person added to the text by hand (lib/articles/rewrite-keep.ts
 * personEdits), carried through a rewrite like a team link: put back on their
 * words when the new text has them, and no placement to settle.
 */
export function withHandMadeLinks(carried: readonly CarriedLink[], handMade: readonly { url: string; anchor: string }[]): CarriedLink[] {
  const known = new Set(carried.map((link) => comparableLinkUrl(link.url)));
  return [
    ...carried,
    ...handMade.filter((link) => !known.has(comparableLinkUrl(link.url))).map((link) => ({ placementId: null, url: link.url, anchor: link.anchor, inText: true })),
  ];
}

/** Links `phrase`, unless its first occurrence is in a designed block (the Sources list, a banner). */
function linkInText(html: string, phrase: string, url: string, hosts: ReadonlySet<string>): string | null {
  const linked = linkPhrase(html, phrase, url, hosts);
  if (!linked.linked) return null;
  const index = paragraphOfLink(linked.html, url);
  return index !== null && articleParagraphs(linked.html).find((paragraph) => paragraph.index === index)?.linkable ? linked.html : null;
}

/** Puts every carried link the new text left out back into it. `missing`: those no paragraph could carry. */
export async function restoreCarriedLinks(input: {
  html: string;
  links: readonly CarriedLink[];
  hostWebsiteId: string;
}): Promise<{ html: string; restored: number; missing: number }> {
  let html = input.html;
  let restored = 0;
  let missing = 0;
  const lost = input.links.filter((link) => link.inText && !hasLinkTo(html, link.url));
  if (lost.length === 0) return { html, restored, missing };
  const [host] = await db.select({ url: websites.url, domain: websites.domain }).from(websites).where(eq(websites.id, input.hostWebsiteId)).limit(1);
  if (!host) return { html, restored, missing: lost.length };
  const { hosts } = siteScope(host);

  for (const link of lost) {
    let next = link.anchor ? linkInText(html, link.anchor, link.url, hosts) : null;
    if (!next && link.placementId) {
      const suggestion = await suggestForTarget(html, { placementId: link.placementId, targetUrl: link.url });
      next = suggestion ? linkInText(html, suggestion.anchor, link.url, hosts) : null;
    }
    if (next) {
      html = next;
      restored += 1;
    } else missing += 1;
  }
  return { html, restored, missing };
}

/**
 * After the rewrite is saved: each placement's words and place as they are in
 * the new text, and an automatic link the text does not have sent back to
 * wait for the host's next article ("pending", as when a first article's
 * writer leaves it out). Only one that never left RepGet: not if the article
 * was ever sent to the website, nor while an approved earlier revision that
 * has the link may still be published. Returns how many wait again.
 */
export async function settleCarriedLinks(articleId: string, html: string, now: Date = new Date()): Promise<number> {
  const [article] = await db
    .select({ publishedUrl: articles.publishedUrl, approvedRevision: articles.approvedRevision })
    .from(articles)
    .where(eq(articles.id, articleId))
    .limit(1);
  if (!article) return 0;
  const approved = storedRevision(article.approvedRevision)?.bodyHtml ?? null;
  const rows = await db
    .select({ id: placements.id, status: placements.status, managed: placements.managed, anchor: placements.anchor, url: backlinkRequests.targetUrl })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(and(eq(placements.articleId, articleId), inArray(placements.status, RECORDED)));
  let waiting = 0;
  for (const row of rows) {
    if (hasLinkTo(html, row.url)) {
      const anchor = linkTextFor(html, row.url);
      if (anchor && anchor !== row.anchor) {
        await db
          .update(placements)
          .set({ anchor, anchorKind: null, paragraphIndex: paragraphOfLink(html, row.url), updatedAt: now })
          .where(eq(placements.id, row.id));
      }
      continue;
    }
    if (row.status !== "drafted" || row.managed || article.publishedUrl || (approved && hasLinkTo(approved, row.url))) continue;
    const returned = await db
      .update(placements)
      .set({ status: "pending", articleId: null, updatedAt: now })
      .where(and(eq(placements.id, row.id), eq(placements.status, "drafted"), eq(placements.articleId, articleId)))
      .returning({ id: placements.id });
    waiting += returned.length;
  }
  return waiting;
}
