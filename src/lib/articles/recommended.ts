import { and, desc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";

import type { RecommendedLink } from "@/lib/articles/article-blocks";
import { inScope, siteScope } from "@/lib/articles/link-guard";
import { keyWords, overlap, pathWords } from "@/lib/articles/link-words";
import { customerTitleSql, publicRevisionSql } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articles, websites } from "@/lib/db/schema";
import { liveArticleUrl } from "@/lib/publishing/live-address";

/**
 * The "Recommended" list at the end of an article (Article Settings, Daniel's
 * benchmark article, 2026-11-30): 3-4 of the website's OWN related articles
 * that are published, at the address they live at now.
 *
 * Candidates are the website's articles RepGet published there - the same
 * ones the internal links may use (lib/articles/link-inventory.ts): status
 * published with a published address, not a translation (an article lists
 * articles in its own language), not held with nothing to show, and never
 * the article itself. Ranked by the distinctive words their title and
 * address share with this article's title and keyword (link-words.ts), the
 * most recent first among equals; an article sharing no word is not related
 * and is never listed.
 *
 * Each is then checked live (lib/publishing/live-address.ts): an address the
 * site says is gone is found again by its WordPress post id, or the article
 * is left out - never a dead link. An address that cannot be checked right
 * now is kept, as the internal links keep it.
 *
 * None found: an empty list, and the article has no Recommended block.
 */

export const MAX_RECOMMENDED = 4;
/** Articles checked live at most, so a site with many gone posts cannot slow the run. */
const MAX_CHECKED = 8;
/** At least this many distinctive words shared with the article: one is enough for a related article on a small site. */
const MIN_SHARED = 1;

export type RecommendedInput = {
  websiteId: string;
  /** The article being written: never recommended to itself. */
  articleId: string;
  /** What the article is about: its title and target keyword. */
  subject: string;
  limit?: number;
};

export async function recommendedArticles(
  input: RecommendedInput,
  deps: { liveUrl?: (articleId: string) => Promise<string | null> } = {},
): Promise<RecommendedLink[]> {
  const limit = Math.max(0, Math.min(MAX_RECOMMENDED, Math.floor(input.limit ?? MAX_RECOMMENDED)));
  if (limit === 0) return [];
  const [site] = await db
    .select({ url: websites.url, domain: websites.domain })
    .from(websites)
    .where(eq(websites.id, input.websiteId))
    .limit(1);
  if (!site) return [];
  let scope: ReturnType<typeof siteScope>;
  try {
    scope = siteScope(site);
  } catch {
    return [];
  }

  const published = await db
    .select({ id: articles.id, url: articles.publishedUrl, title: customerTitleSql })
    .from(articles)
    .where(
      and(
        eq(articles.websiteId, input.websiteId),
        ne(articles.id, input.articleId),
        eq(articles.status, "published"),
        isNotNull(articles.publishedUrl),
        isNull(articles.translationOf),
        sql`${publicRevisionSql}`,
      ),
    )
    .orderBy(sql`${articles.firstLiveAt} desc nulls last`, desc(articles.createdAt))
    .limit(300);

  const subject = keyWords(input.subject);
  const ranked = published
    .map((row, order) => ({
      row,
      order,
      score: overlap(subject, new Set([...keyWords(row.title ?? ""), ...keyWords(pathWords(row.url ?? ""))])),
    }))
    .filter(({ row, score }) => score >= MIN_SHARED && row.url && row.title?.trim() && inScope(row.url, scope))
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, MAX_CHECKED);

  const live = deps.liveUrl ?? liveArticleUrl;
  const found: RecommendedLink[] = [];
  const urls = new Set<string>();
  for (const { row } of ranked) {
    if (found.length >= limit) break;
    const url = await live(row.id).catch(() => row.url);
    if (!url || urls.has(url) || !inScope(url, scope)) continue;
    urls.add(url);
    found.push({ url, title: (row.title as string).replace(/\s+/g, " ").trim() });
  }
  return found;
}
