import { and, desc, eq, isNotNull, sql } from "drizzle-orm";

import { siteScope, type SiteScope } from "@/lib/articles/link-guard";
import { verifyUrl, type VerifyDeps } from "@/lib/articles/link-verify";
import { db } from "@/lib/db";
import { articles, integrations, publishLogs, sitePosts, websites } from "@/lib/db/schema";

/**
 * Where a published article lives NOW, for every link RepGet builds to it:
 * a social post (Bluesky, Pinterest...), a video Pin, an internal link from
 * another article.
 *
 * THE 404 (live test of 2026-11-29, imagestudio.com). articles.published_url
 * is the address WordPress reported when the post was delivered: a snapshot.
 * The post was then given another address on the site - its slug edited and
 * the post moved to the site's Editorial type - and WordPress never tells
 * RepGet that (the plugin reports a later address only when it moves a post
 * itself). So the article, a posted Bluesky update and a waiting suggestion
 * all kept the delivery-time address, built from the article's own slug,
 * which now answers 404. The live post was at /editorial/post/<new slug>/.
 *
 * So before a link goes out the address is checked, and when the site says
 * it is gone, the post is found again by WHAT WordPress itself knows it by -
 * its post id, recorded at delivery (publish_logs.remote_id):
 *  1. the site's own list of posts RepGet reads daily (site_posts, from its
 *     public WordPress API, custom types included), by that id;
 *  2. WordPress's own address for the id, /?p=<id>, which it redirects to
 *     the post's current address.
 * A found address is checked to be a real page, then stored as the article's
 * published_url, so the article view and every later link use it.
 *
 * Unchanged when nothing is wrong: no published address means no link, as
 * before; an address that answers is kept (or its redirect target, the
 * address WordPress itself sends readers to); an answer that proves nothing
 * (timeout, 5xx, a firewall) keeps the stored address. Only a page the site
 * says is gone, and that cannot be found again, gives null: no link at all
 * rather than a dead one.
 */

export type LiveAddress =
  | { status: "none"; url: null }
  | { status: "ok"; url: string }
  | { status: "moved"; url: string; from: string }
  | { status: "gone"; url: null; from: string }
  | { status: "unverified"; url: string };

type ArticleRow = { id: string; websiteId: string; publishedUrl: string | null; siteUrl: string; domain: string | null };

/** A page that answered as a real page of the site; its address after redirects. */
async function realPage(url: string, scope: SiteScope, deps: VerifyDeps): Promise<{ status: "ok"; url: string } | { status: "missing" | "unknown" }> {
  const verdict = await verifyUrl(url, scope, deps);
  if (verdict.status === "ok" && verdict.isHtml) {
    const final = verdict.finalUrl ?? url;
    // The home page is never an article's address (a missing post is often sent there).
    if (new URL(final).pathname.replace(/\/+$/, "") === "" && !new URL(final).search) return { status: "missing" };
    return { status: "ok", url: final };
  }
  return { status: verdict.status === "missing" ? "missing" : "unknown" };
}

/**
 * The post's address found again by its WordPress post id, or null. Only for
 * a post delivered to WordPress (the plugin or a WordPress connection): any
 * other CMS has no /?p= and is not in site_posts.
 */
export async function findMovedArticleUrl(article: { id: string; websiteId: string }, stale: string, scope: SiteScope, deps: VerifyDeps = {}): Promise<string | null> {
  const [delivered] = await db
    .select({ remoteId: publishLogs.remoteId, kind: integrations.kind })
    .from(publishLogs)
    .leftJoin(integrations, eq(publishLogs.integrationId, integrations.id))
    .where(and(eq(publishLogs.articleId, article.id), eq(publishLogs.status, "published"), isNotNull(publishLogs.remoteId)))
    .orderBy(desc(publishLogs.createdAt))
    .limit(1);
  const postId = Number(delivered?.remoteId);
  // The plugin's deliveries have no integration row; a WordPress connection's say "wordpress".
  if (!delivered || !Number.isInteger(postId) || postId <= 0 || (delivered.kind !== null && delivered.kind !== "wordpress")) return null;

  const listed = await db
    .select({ url: sitePosts.url })
    .from(sitePosts)
    .where(and(eq(sitePosts.websiteId, article.websiteId), eq(sitePosts.remoteId, postId)))
    .orderBy(desc(sitePosts.createdAt))
    .limit(3);
  const candidates = [...listed.map((row) => row.url), `${scope.origin}/?p=${postId}`].filter((url) => url !== stale);
  for (const candidate of [...new Set(candidates)]) {
    const page = await realPage(candidate, scope, deps);
    if (page.status === "ok" && page.url !== stale) return page.url;
  }
  return null;
}

/** Records the address the site now serves the post at, unless someone recorded another in the meantime. */
async function recordAddress(articleId: string, from: string, to: string): Promise<void> {
  await db
    .update(articles)
    .set({ publishedUrl: to, updatedAt: new Date() })
    .where(and(eq(articles.id, articleId), eq(articles.publishedUrl, from)));
}

/** A post whose stored address the site says is gone: found again by its post id and recorded, or null. */
export async function recoverMovedArticle(article: { id: string; websiteId: string }, stale: string, scope: SiteScope, deps: VerifyDeps = {}): Promise<string | null> {
  const moved = await findMovedArticleUrl(article, stale, scope, deps);
  if (moved) await recordAddress(article.id, stale, moved);
  return moved;
}

async function loadArticle(articleId: string): Promise<ArticleRow | null> {
  const [row] = await db
    .select({ id: articles.id, websiteId: articles.websiteId, publishedUrl: articles.publishedUrl, siteUrl: websites.url, domain: websites.domain })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .where(eq(articles.id, articleId))
    .limit(1);
  return row ?? null;
}

/** The article's live address, checked now; see the file's comment. Never throws for a network failure. */
export async function liveArticleAddress(articleId: string, deps: VerifyDeps = {}): Promise<LiveAddress> {
  const article = await loadArticle(articleId);
  const stored = article?.publishedUrl ?? null;
  if (!article || !stored) return { status: "none", url: null };
  let scope: SiteScope;
  try {
    scope = siteScope({ url: article.siteUrl, domain: article.domain });
  } catch {
    return { status: "unverified", url: stored };
  }

  let page: Awaited<ReturnType<typeof realPage>>;
  try {
    page = await realPage(stored, scope, deps);
  } catch {
    return { status: "unverified", url: stored };
  }
  if (page.status === "ok") {
    if (page.url === stored) return { status: "ok", url: stored };
    // WordPress redirected the old address (an edited slug of a post that stayed put): use where it sends readers.
    await recordAddress(article.id, stored, page.url);
    return { status: "moved", url: page.url, from: stored };
  }
  if (page.status === "unknown") return { status: "unverified", url: stored };

  const moved = await recoverMovedArticle(article, stored, scope, deps).catch(() => null);
  return moved ? { status: "moved", url: moved, from: stored } : { status: "gone", url: null, from: stored };
}

/** The address to link to: the live one, the stored one when it cannot be checked, or null for none or a dead one. */
export async function liveArticleUrl(articleId: string, deps: VerifyDeps = {}): Promise<string | null> {
  try {
    return (await liveArticleAddress(articleId, deps)).url;
  } catch {
    // A database or parsing failure falls back to today's behaviour: the stored address.
    const [row] = await db.select({ url: articles.publishedUrl }).from(articles).where(eq(articles.id, articleId)).limit(1);
    return row?.url ?? null;
  }
}

/**
 * A social post's text and link with every address of this website's
 * articles brought up to date - for a suggestion written before the post
 * moved (the waiting Bluesky suggestion of 2026-11-29). An address that can
 * be found again is replaced; any other text is left exactly as it was.
 */
export async function freshenArticleLinks(
  websiteId: string,
  post: { body: string; link: string | null },
  deps: VerifyDeps = {},
): Promise<{ body: string; link: string | null; changed: boolean }> {
  const texts = `${post.body}\n${post.link ?? ""}`;
  const known = await db
    .select({ id: articles.id, url: articles.publishedUrl })
    .from(articles)
    .where(and(eq(articles.websiteId, websiteId), isNotNull(articles.publishedUrl), sql`strpos(${texts}, ${articles.publishedUrl}) > 0`))
    .limit(5);
  let { body, link } = post;
  for (const article of known) {
    const from = article.url as string;
    const live = await liveArticleAddress(article.id, deps).catch(() => null);
    if (live?.status !== "moved") continue;
    body = body.split(from).join(live.url);
    if (link === from) link = live.url;
  }
  return { body, link, changed: body !== post.body || link !== post.link };
}
