import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";

import { siteScope } from "@/lib/articles/link-guard";
import { customerTitleSql, heldFromCustomerSql, liveOnSiteSql } from "@/lib/articles/review";
import { recordArticlePublication } from "@/lib/backlinks/placements";
import { db } from "@/lib/db";
import { articles, publicationDispatches, websites } from "@/lib/db/schema";
import { articleHeadings, articleVersionSql, confirmLive, deliveredPostIdSql, markLive, type LiveCheckDeps } from "@/lib/indexing/live-check";
import { fingerprint } from "@/lib/indexing/live-discovery";

/**
 * "Somebody published your post here" - the WordPress plugin's report
 * (1.11.0, POST /api/plugin/published with event "status") that a post RepGet
 * delivered went live, stopped being live, or changed its address on the
 * website (client, 16 Dec 2026: articles published by hand stayed "draft").
 *
 * A hint, not a fact. It only says where to look: the page itself is fetched
 * and must be the article (or that very post), exactly as in the daily check
 * (lib/indexing/live-check.ts), before anything is recorded - and must be gone
 * before an article stops counting as published. A report that cannot be
 * confirmed changes nothing; the plugin asks again, and the daily check looks
 * anyway. Two reports can cross while their pages are fetched: one whose
 * article was changed since it began looking is not recorded over the newer
 * one, and is asked again.
 *
 * Nothing is announced: the customer did this themselves.
 */
export type PostStatusReport = {
  articleId: string;
  /** The WordPress post the report is about. */
  remoteId: string | null;
  /** Its address, for a live one. */
  url: string | null;
  /** The post status WordPress holds: publish, draft, private, trash... */
  status: string;
};

export type PostStatusOutcome =
  /** Not this website's article, or not the post RepGet delivered (a copy of it, say). Nothing to ask again. */
  | "unknown"
  | "published"
  | "moved"
  | "unpublished"
  /** Already recorded that way. */
  | "unchanged"
  /** The page does not show it (yet), or something newer was recorded meanwhile: asked again. */
  | "not_confirmed";

/** What a page answers once its post is no longer public. No answer at all (a timeout, a firewall) proves nothing. */
const GONE = ["missing", "preview", "mismatch", "not_article"];

export async function applyPostStatus(websiteId: string, report: PostStatusReport, deps: LiveCheckDeps = {}): Promise<PostStatusOutcome> {
  const [article] = await db
    .select({
      id: articles.id,
      publishedUrl: articles.publishedUrl,
      live: liveOnSiteSql,
      version: articleVersionSql,
      postId: deliveredPostIdSql,
      title: sql<string>`${customerTitleSql}`,
      body: sql<string | null>`(case when ${heldFromCustomerSql} then ${articles.approvedRevision} ->> 'bodyHtml' else ${articles.bodyHtml} end)`,
      siteUrl: websites.url,
      domain: websites.domain,
    })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .where(and(eq(articles.id, report.articleId), eq(articles.websiteId, websiteId)))
    .limit(1);
  // The delivered post only: a plugin that duplicates posts copies the article's tag with them.
  if (!article || !article.postId || article.postId !== report.remoteId) return "unknown";

  const scope = siteScope({ url: article.siteUrl, domain: article.domain });
  const look = (url: string) =>
    confirmLive(url, scope, { title: article.title, headings: articleHeadings(article.body), fingerprint: fingerprint(article.body), postId: article.postId }, deps);

  if (report.status === "publish") {
    const verdict = await look(report.url ?? `${scope.origin}/?p=${article.postId}`);
    if (verdict.status !== "live") return "not_confirmed";
    if (article.live && verdict.url === article.publishedUrl) return "unchanged";
    if (!(await markLive({ articleId: article.id, websiteId, url: verdict.url }, new Date(), article.version))) {
      // Not known to be live when this began, and still not recorded: something newer was.
      if (!article.live) return "not_confirmed";
      // Known to be live already: only its address may be new.
      if (verdict.url === article.publishedUrl) return "unchanged";
      const moved = await db
        .update(articles)
        .set({ publishedUrl: verdict.url, updatedAt: new Date() })
        .where(and(eq(articles.id, article.id), eq(articleVersionSql, article.version)))
        .returning({ id: articles.id });
      if (moved.length === 0) return "not_confirmed";
    }
    // The links it carries are checked at this address (lib/backlinks/placements.ts).
    await recordArticlePublication(article.id, verdict.url, "publish");
    return article.live ? "moved" : "published";
  }

  if (!article.live) return "unchanged";
  const verdict = await look(article.publishedUrl ?? `${scope.origin}/?p=${article.postId}`);
  if (!GONE.includes(verdict.status)) return "not_confirmed";
  /*
    Off the website, by its owner's hand: back to what it was before - a draft
    the site holds, with its address kept, so it is recognised when it is
    published again and never handed over as a new post. The last delivery now
    stands as that status, which is what a Publish press goes by.
  */
  return db.transaction(async (tx): Promise<PostStatusOutcome> => {
    const taken = await tx
      .update(articles)
      .set({ firstLiveAt: null, status: sql`case when ${articles.status} = 'published' then 'draft' else ${articles.status} end`, updatedAt: new Date() })
      .where(and(eq(articles.id, article.id), eq(articleVersionSql, article.version)))
      .returning({ id: articles.id });
    if (taken.length === 0) return "not_confirmed";
    const [last] = await tx
      .select({ id: publicationDispatches.id })
      .from(publicationDispatches)
      .where(and(eq(publicationDispatches.articleId, article.id), eq(publicationDispatches.status, "sent"), eq(publicationDispatches.late, false)))
      .orderBy(desc(publicationDispatches.claimedAt))
      .limit(1);
    if (last) await tx.update(publicationDispatches).set({ remoteStatus: report.status }).where(eq(publicationDispatches.id, last.id));
    return "unpublished";
  });
}
