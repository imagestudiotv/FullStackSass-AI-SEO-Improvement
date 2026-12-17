"use server";

import { revalidatePath } from "next/cache";

import { WebsiteNotFoundError } from "@/lib/tenant";
import { requireEditor } from "@/lib/websites/require-editor";

import { markLive } from "./live-check";
import type { LiveLinkError } from "./live-link-errors";
import { confirmManual, manualArticle, readPastedUrl } from "./manual-live";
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

  const url = readPastedUrl(pasted);
  if (!url) return { ok: false, error: "invalid" };
  const found = await manualArticle(articleId, { websiteId: site.id });
  if (!found.ok) return { ok: false, error: found.error };
  const article = found.article;

  const verdict = await confirmManual(url, article);
  if (verdict.status !== "live") return { ok: false, error: verdict.status };

  if (!(await markLive({ articleId: article.id, websiteId: site.id, url: verdict.url }))) return { ok: false, error: "already_live" };
  revalidatePath(`/websites/${site.id}/articles/${article.id}`);
  revalidatePath(`/websites/${site.id}`);
  return { ok: true, data: { url: verdict.url, sendsToGoogle: await sendsToGoogle(site.id).catch(() => false) } };
}
