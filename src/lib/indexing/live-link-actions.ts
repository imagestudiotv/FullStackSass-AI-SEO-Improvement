"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { siteScope } from "@/lib/articles/link-guard";
import { customerTitleSql, heldFromCustomerSql, takenOfflineSql } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articles } from "@/lib/db/schema";
import { WebsiteNotFoundError } from "@/lib/tenant";
import { requireEditor } from "@/lib/websites/require-editor";

import { articleHeadings, confirmLive, deliveredPostIdSql, LIVE_CHECK_STATUSES, markLive } from "./live-check";
import { fingerprint } from "./live-discovery";
import type { LiveLinkError } from "./live-link-errors";
import { sendsToGoogle } from "./run";

/**
 * "Published it yourself? Paste the link" (client, 2026-12-08): the customer
 * gives the public address of an article they published by hand - in
 * WordPress after a draft delivery, or on a site that is not connected. The
 * address must be on the website's own host (or its www twin); the page is
 * fetched (SSRF-safe, within the site only) and must be the article - its
 * title, its headings, its opening paragraphs, or the WordPress post it was
 * delivered as - and not a preview or noindex page. Then the
 * article is live from now: the indexing job sends it to Google when the
 * website's plan (or the administrators' switch) allows.
 *
 * Errors are returned as codes; the page says them in the reader's language
 * (lib/i18n/live-link.ts).
 */
export async function confirmPublishedLink(
  websiteId: string,
  articleId: string,
  pasted: string,
): Promise<{ ok: true; data: { url: string; sendsToGoogle: boolean } } | { ok: false; error: LiveLinkError }> {
  let editor;
  try {
    editor = await requireEditor(websiteId);
  } catch (error) {
    if (error instanceof WebsiteNotFoundError) return { ok: false, error: "not_found" };
    throw error;
  }
  if (!editor.ok) return { ok: false, error: "forbidden" };
  const site = editor.context.site;

  const raw = typeof pasted === "string" ? pasted.trim() : "";
  if (!raw || raw.length > 2000) return { ok: false, error: "invalid" };
  let url: URL;
  try {
    // "imagestudio.com/blog/post" pasted without its scheme is still an address.
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { ok: false, error: "invalid" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "invalid" };

  const [article] = await db
    .select({
      id: articles.id,
      status: articles.status,
      firstLiveAt: articles.firstLiveAt,
      takenOffline: takenOfflineSql,
      postId: deliveredPostIdSql,
      title: sql<string>`${customerTitleSql}`,
      body: sql<string | null>`(case when ${heldFromCustomerSql} then ${articles.approvedRevision} ->> 'bodyHtml' else ${articles.bodyHtml} end)`,
      held: heldFromCustomerSql,
    })
    .from(articles)
    .where(and(eq(articles.id, articleId), eq(articles.websiteId, site.id)))
    .limit(1);
  if (!article || (article.held && article.body === null)) return { ok: false, error: "not_found" };
  if (article.firstLiveAt && !article.takenOffline) return { ok: false, error: "already_live" };
  if (!LIVE_CHECK_STATUSES.includes(article.status) || article.body === null) return { ok: false, error: "not_ready" };

  const verdict = await confirmLive(url.toString(), siteScope({ url: site.url, domain: site.domain }), {
    title: article.title,
    headings: articleHeadings(article.body),
    // Its opening paragraphs too: a page that renamed the title and headings is still found (live-discovery.ts).
    fingerprint: fingerprint(article.body),
    postId: article.postId,
  });
  if (verdict.status !== "live") return { ok: false, error: verdict.status };

  if (!(await markLive({ articleId: article.id, websiteId: site.id, url: verdict.url }))) return { ok: false, error: "already_live" };
  revalidatePath(`/websites/${site.id}/articles/${article.id}`);
  revalidatePath(`/websites/${site.id}`);
  return { ok: true, data: { url: verdict.url, sendsToGoogle: await sendsToGoogle(site.id).catch(() => false) } };
}
