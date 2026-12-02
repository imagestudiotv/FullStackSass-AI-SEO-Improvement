import { and, desc, eq, gte, inArray } from "drizzle-orm";

import { blogLocale } from "@/lib/blog/locale";
import { NEWS_MAX, NEWS_WINDOW_MS, newsSitemapXml, type NewsSitemapPost } from "@/lib/blog/news-sitemap";
import { db, isDatabaseConfigured } from "@/lib/db";
import { blogPosts } from "@/lib/db/schema";
import { LOCALES } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/site-url";

/**
 * /news-sitemap.xml - the blog's posts of the last two days, for Google News
 * (lib/blog/news-sitemap.ts). Listed in robots.txt beside the main sitemap.
 * Per request, like the sitemap; a database failure answers 503 so a crawler
 * retries instead of reading an empty list.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  let posts: NewsSitemapPost[] = [];
  if (isDatabaseConfigured()) {
    try {
      const rows = await db
        .select({ slug: blogPosts.slug, locale: blogPosts.locale, title: blogPosts.title, publishedAt: blogPosts.publishedAt })
        .from(blogPosts)
        .where(
          and(
            eq(blogPosts.status, "published"),
            inArray(blogPosts.locale, [...LOCALES]),
            gte(blogPosts.publishedAt, new Date(Date.now() - NEWS_WINDOW_MS)),
          ),
        )
        .orderBy(desc(blogPosts.publishedAt), desc(blogPosts.id))
        .limit(NEWS_MAX);
      posts = rows.flatMap((row) => (row.publishedAt ? [{ slug: row.slug, locale: blogLocale(row.locale), title: row.title, publishedAt: row.publishedAt }] : []));
    } catch (error) {
      console.error("[news-sitemap] blog posts unavailable", error);
      return new Response("Temporarily unavailable", { status: 503, headers: { "retry-after": "600" } });
    }
  }
  return new Response(newsSitemapXml(siteUrl(), posts), {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      // Ten minutes at the edge: a new post shows up quickly.
      "cache-control": "public, max-age=0, s-maxage=600, stale-while-revalidate=3600",
    },
  });
}
