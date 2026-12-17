"use server";

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { inScope } from "@/lib/articles/link-guard";
import { recordArticlePublication } from "@/lib/backlinks/placements";
import { db } from "@/lib/db";
import { adminAuditLog, articleIndexing, articles, placements, websites } from "@/lib/db/schema";
import { cleanUrl, isHome, isPreviewUrl, markLive } from "@/lib/indexing/live-check";
import type { LiveLinkError } from "@/lib/indexing/live-link-errors";
import { confirmManual, manualArticle, readPastedUrl } from "@/lib/indexing/manual-live";

/**
 * "Mark as published" in Admin -> Articles (client, 17 Dec 2026): for an
 * article an administrator finds published on the customer's website while
 * RepGet still shows a draft. The same check and the same effects as the
 * customer's own "Paste the link" (lib/indexing/live-link-actions.ts): the
 * page must be the article; then it is live from now, so it counts as
 * published, the next Free article can follow, and it is sent for indexing.
 * The partner links it carries get its address, so they are checked.
 *
 * When the check cannot read the page, or reads it and does not recognise the
 * article (the customer rewrote it), an administrator who has looked may
 * confirm it by hand. The address must still be a page of that website.
 *
 * Undo puts back exactly what marking changed, from the entry it left in the
 * admin log - only while nothing newer has happened to the article.
 */

/** Verdicts an administrator may overrule after looking at the page. */
const BY_HAND: readonly LiveLinkError[] = ["unavailable", "refused", "mismatch"];

const WORDS: Record<LiveLinkError, string> = {
  other_site: "This address is not on the article's website.",
  preview: "This is the home page, or a preview or draft address. Use the address readers see.",
  missing: "This page does not exist (404).",
  unavailable: "RepGet could not read this page: the website did not answer, or it blocks automatic visits.",
  refused: "RepGet cannot read this address.",
  not_article: "This is not an article's page: it is a list of posts, or not a web page.",
  noindex: "This page tells search engines not to index it (noindex), so it does not count as published.",
  mismatch: "RepGet read the page and did not recognise the article: its title, headings and opening text do not match.",
  invalid: "Enter a full web address, for example https://example.com/the-article/.",
  forbidden: "You cannot change this article.",
  not_found: "This article no longer exists.",
  already_live: "This article is already recorded as published.",
  not_ready: "This article has no finished text yet.",
};

export type MarkPublishedResult =
  | { ok: true; data: { url: string; byHand: boolean } }
  /** `canConfirm`: the administrator may look at the page and confirm it by hand. */
  | { ok: false; error: string; canConfirm: boolean };

type PlacementBefore = { id: string; status: string; liveUrl: string | null; publishedAt: string | null };
type MarkDetail = {
  url: string;
  byHand: boolean;
  markedAt: string;
  previousUrl: string | null;
  previousFirstLiveAt: string | null;
  placements: PlacementBefore[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refresh(article: { id: string; websiteId: string }) {
  for (const path of ["/admin/articles", `/admin/articles/${article.id}`, `/websites/${article.websiteId}`, `/websites/${article.websiteId}/articles/${article.id}`]) revalidatePath(path);
}

export async function markArticlePublished(input: { articleId: string; url: string; confirmedByHand?: boolean }): Promise<MarkPublishedResult> {
  const admin = await requireAdmin();
  const refuse = (error: LiveLinkError): MarkPublishedResult => ({ ok: false, error: WORDS[error], canConfirm: BY_HAND.includes(error) });
  if (!UUID.test(String(input?.articleId ?? ""))) return refuse("not_found");
  const pasted = readPastedUrl(input.url);
  if (!pasted) return refuse("invalid");
  const found = await manualArticle(input.articleId, { teamText: true });
  if (!found.ok) return refuse(found.error);
  const article = found.article;

  // Always checked first, also when confirmed by hand: a page that can be read now needs no word for it.
  const verdict = await confirmManual(pasted, article);
  let url: string;
  let byHand = false;
  if (verdict.status === "live") url = verdict.url;
  else {
    const allowed = BY_HAND.includes(verdict.status) && input.confirmedByHand === true;
    if (!allowed) return refuse(verdict.status);
    url = cleanUrl(pasted.toString());
    if (!inScope(url, article.scope)) return refuse("other_site");
    if (isPreviewUrl(url) || isHome(url)) return refuse("preview");
    byHand = true;
  }

  const before = await db
    .select({ id: placements.id, status: placements.status, liveUrl: placements.liveUrl, publishedAt: placements.publishedAt })
    .from(placements)
    .where(eq(placements.articleId, article.id));
  // Milliseconds only: what the database keeps and gives back compares equal.
  const now = new Date();
  if (!(await markLive({ articleId: article.id, websiteId: article.websiteId, url }, now))) return refuse("already_live");
  const detail: MarkDetail = {
    url,
    byHand,
    markedAt: now.toISOString(),
    previousUrl: article.publishedUrl,
    previousFirstLiveAt: article.firstLiveAt?.toISOString() ?? null,
    placements: before.map((row) => ({ ...row, publishedAt: row.publishedAt?.toISOString() ?? null })),
  };
  await recordAdminAction({
    actorEmail: admin.email,
    action: "article.marked_published",
    targetType: "article",
    targetId: article.id,
    organizationId: article.organizationId,
    summary: `Marked "${article.title}" as published at ${url}${byHand ? " (confirmed by hand: the page could not be checked)" : ""}`,
    detail,
  });
  try {
    await recordArticlePublication(article.id, url, "publish");
  } catch (error) {
    // The daily job gives the links their address anyway (discoverPublishedPlacements).
    console.error("[admin/mark-published] recording the partner links failed", error);
  }
  refresh(article);
  return { ok: true, data: { url, byHand } };
}

/** The last mark of each article that can still be undone: nothing newer was recorded since. */
async function marksOf(articleIds: string[]): Promise<Map<string, MarkDetail>> {
  const out = new Map<string, MarkDetail>();
  if (articleIds.length === 0) return out;
  const entries = await db
    .selectDistinctOn([adminAuditLog.targetId], { articleId: adminAuditLog.targetId, action: adminAuditLog.action, detail: adminAuditLog.detail })
    .from(adminAuditLog)
    .where(and(inArray(adminAuditLog.targetId, articleIds), inArray(adminAuditLog.action, ["article.marked_published", "article.marked_unpublished"])))
    .orderBy(adminAuditLog.targetId, desc(adminAuditLog.createdAt));
  const marked = entries.filter((entry) => entry.action === "article.marked_published" && entry.articleId);
  if (marked.length === 0) return out;
  const rows = await db
    .select({ id: articles.id, publishedUrl: articles.publishedUrl, firstLiveAt: articles.firstLiveAt })
    .from(articles)
    .where(inArray(articles.id, marked.map((entry) => entry.articleId as string)));
  for (const entry of marked) {
    const detail = entry.detail as MarkDetail | null;
    const row = rows.find((candidate) => candidate.id === entry.articleId);
    if (detail && row && row.publishedUrl === detail.url && row.firstLiveAt?.toISOString() === detail.markedAt) out.set(row.id, detail);
  }
  return out;
}

/** Which of these articles an administrator marked as published, and can undo, with the address given. */
export async function undoableMarks(articleIds: string[]): Promise<Record<string, { url: string; byHand: boolean }>> {
  await requireAdmin();
  const marks = await marksOf(articleIds.filter((id) => UUID.test(id)));
  return Object.fromEntries([...marks].map(([id, { url, byHand }]) => [id, { url, byHand }]));
}

export async function undoMarkPublished(articleId: string): Promise<{ ok: true; data: { undone: true } } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  const id = String(articleId ?? "");
  const mark = UUID.test(id) ? (await marksOf([id])).get(id) : undefined;
  const changed = { ok: false as const, error: "This cannot be undone any more: the article was not marked here, or something newer was recorded for it." };
  if (!mark) return changed;
  const article = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(articles)
      .set({ publishedUrl: mark.previousUrl, firstLiveAt: mark.previousFirstLiveAt ? new Date(mark.previousFirstLiveAt) : null, updatedAt: new Date() })
      .where(and(eq(articles.id, id), eq(articles.publishedUrl, mark.url), eq(articles.firstLiveAt, new Date(mark.markedAt))))
      .returning({ id: articles.id, websiteId: articles.websiteId, title: articles.title });
    if (!row) return null;
    // Its partner links, as they were: one already seen live on the page stays live.
    for (const was of mark.placements) {
      await tx
        .update(placements)
        .set({ status: was.status, liveUrl: was.liveUrl, publishedAt: was.publishedAt ? new Date(was.publishedAt) : null, updatedAt: new Date() })
        .where(and(eq(placements.id, was.id), eq(placements.liveUrl, mark.url), sql`(${placements.status} in ('published', 'unverified') or ${placements.status} = ${was.status})`));
    }
    // Not sent to Google yet: it is not sent. What was sent cannot be taken back.
    await tx.delete(articleIndexing).where(and(eq(articleIndexing.articleId, id), eq(articleIndexing.url, mark.url), eq(articleIndexing.status, "queued")));
    const [site] = await tx.select({ organizationId: websites.organizationId }).from(websites).where(eq(websites.id, row.websiteId)).limit(1);
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "article.marked_unpublished",
        targetType: "article",
        targetId: id,
        organizationId: site?.organizationId ?? null,
        summary: `Undid "marked as published" for "${row.title}" (${mark.url})`,
        detail: { url: mark.url },
      },
      tx,
    );
    return row;
  });
  if (!article) return changed;
  refresh(article);
  return { ok: true, data: { undone: true } };
}
