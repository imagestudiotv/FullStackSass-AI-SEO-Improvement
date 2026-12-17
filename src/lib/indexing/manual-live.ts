import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { siteScope, type SiteScope } from "@/lib/articles/link-guard";
import { customerTitleSql, heldFromCustomerSql, takenOfflineSql } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articles, websites } from "@/lib/db/schema";

import { articleHeadings, confirmLive, deliveredPostIdSql, LIVE_CHECK_STATUSES } from "./live-check";
import { fingerprint } from "./live-discovery";
import type { LiveLinkError } from "./live-link-errors";

/**
 * The check of an address a PERSON gave for an article published by hand: the
 * customer's "Paste the link" (live-link-actions.ts) and an administrator's
 * "Mark as published" (lib/admin/mark-published.ts). Neither records anything
 * here; each then calls markLive with the address returned.
 */

/** The address as typed: with or without its scheme. Null when it is not a web address. */
export function readPastedUrl(pasted: unknown): URL | null {
  const raw = typeof pasted === "string" ? pasted.trim() : "";
  if (!raw || raw.length > 2000) return null;
  let url: URL;
  try {
    // "imagestudio.com/blog/post" pasted without its scheme is still an address.
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  return url.protocol === "https:" || url.protocol === "http:" ? url : null;
}

export type ManualArticle = {
  id: string;
  websiteId: string;
  organizationId: string;
  title: string;
  body: string;
  publishedUrl: string | null;
  firstLiveAt: Date | null;
  scope: SiteScope;
  domain: string;
  postId: string | null;
};

/**
 * The article, when it can be confirmed as published: written, and not known
 * to be live already. Its title and text are what the customer holds; with
 * `teamText` (administrators only) an article the customer never received
 * falls back to the text as it stands.
 */
export async function manualArticle(
  articleId: string,
  options: { websiteId?: string; teamText?: boolean } = {},
): Promise<{ ok: true; article: ManualArticle } | { ok: false; error: Extract<LiveLinkError, "not_found" | "already_live" | "not_ready"> }> {
  const [row] = await db
    .select({
      id: articles.id,
      websiteId: articles.websiteId,
      organizationId: websites.organizationId,
      status: articles.status,
      publishedUrl: articles.publishedUrl,
      firstLiveAt: articles.firstLiveAt,
      takenOffline: takenOfflineSql,
      postId: deliveredPostIdSql,
      title: sql<string>`${customerTitleSql}`,
      ownTitle: articles.title,
      body: sql<string | null>`(case when ${heldFromCustomerSql} then ${articles.approvedRevision} ->> 'bodyHtml' else ${articles.bodyHtml} end)`,
      ownBody: articles.bodyHtml,
      held: heldFromCustomerSql,
      url: websites.url,
      domain: websites.domain,
    })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .where(and(eq(articles.id, articleId), options.websiteId ? eq(articles.websiteId, options.websiteId) : undefined))
    .limit(1);
  const team = Boolean(options.teamText) && row?.body === null;
  if (!row || (row.held && row.body === null && !team)) return { ok: false, error: "not_found" };
  if (row.firstLiveAt && !row.takenOffline) return { ok: false, error: "already_live" };
  const body = team ? row.ownBody : row.body;
  if (!LIVE_CHECK_STATUSES.includes(row.status) || body === null) return { ok: false, error: "not_ready" };
  const { id, websiteId, organizationId, publishedUrl, firstLiveAt, domain, postId } = row;
  return {
    ok: true,
    article: { id, websiteId, organizationId, publishedUrl, firstLiveAt, domain, postId, title: team ? row.ownTitle : row.title, body, scope: siteScope({ url: row.url, domain }) },
  };
}

/** Is the article live at this address? The page itself decides (live-check.ts confirmLive). */
export function confirmManual(url: URL, article: ManualArticle) {
  return confirmLive(url.toString(), article.scope, {
    title: article.title,
    headings: articleHeadings(article.body),
    // Its opening paragraphs too: a page that renamed the title and headings is still found (live-discovery.ts).
    fingerprint: fingerprint(article.body),
    postId: article.postId,
  });
}
