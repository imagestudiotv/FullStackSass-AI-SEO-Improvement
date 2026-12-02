import { blogPath } from "@/lib/blog/locale";
import type { Locale } from "@/lib/i18n/config";

/**
 * The Google News sitemap, /news-sitemap.xml (Google News readiness,
 * 2026-12-02; review-reports/2026-12-02/dec2-ticket/google-news.md), after
 * developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap:
 *
 * - only articles published in the last two days (NEWS_WINDOW_MS), at most
 *   1,000 - older ones stay in the normal sitemap (app/sitemap.ts), which is
 *   unchanged;
 * - for each: its address, the publication's name and the article's
 *   language, its first publication time (W3C format) and its title as the
 *   page shows it (the H1, not the SEO title);
 * - empty is valid: on a day without new posts it lists nothing.
 *
 * NEWS_PUBLICATION_NAME must read as the site's name in Google News: since
 * 2025 Google takes it from the site name it shows in Search ("RepGet").
 */
export const NEWS_PUBLICATION_NAME = "RepGet";
export const NEWS_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;
export const NEWS_MAX = 1000;

export type NewsSitemapPost = { slug: string; locale: Locale; title: string; publishedAt: Date };

function xml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/** The sitemap's XML for these posts (already filtered to the window, newest first). */
export function newsSitemapXml(site: string, posts: NewsSitemapPost[]): string {
  const base = site.replace(/\/+$/, "");
  const entries = posts.slice(0, NEWS_MAX).map(
    (post) => `  <url>
    <loc>${xml(`${base}${blogPath(post.locale, post.slug)}`)}</loc>
    <news:news>
      <news:publication>
        <news:name>${xml(NEWS_PUBLICATION_NAME)}</news:name>
        <news:language>${xml(post.locale)}</news:language>
      </news:publication>
      <news:publication_date>${post.publishedAt.toISOString()}</news:publication_date>
      <news:title>${xml(post.title)}</news:title>
    </news:news>
  </url>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");
}
