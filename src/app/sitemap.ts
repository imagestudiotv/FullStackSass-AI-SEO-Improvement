import type { MetadataRoute } from "next";

import { blogPath, categoryPath } from "@/lib/blog/locale";
import { listSitemapPosts } from "@/lib/blog/posts";
import { discoverPath } from "@/lib/discover/paths";
import { discoverSitemapProfiles } from "@/lib/discover/profiles";
import { SCREEN_PATHS } from "@/lib/club/network-screens";
import { clubSitemapProfiles } from "@/lib/club/profiles";
import { impactPath } from "@/lib/impact/links";
import { impactInMenus } from "@/lib/impact/menu";
import { portfolioPath } from "@/lib/impact/page-links";
import { impactSitemap } from "@/lib/impact/public-pages";
import { indexableScreenPaths } from "@/lib/club/screen-index";
import { profilePath } from "@/lib/club/links";
import { DEFAULT_LOCALE, localePath, PREFIXED_LOCALES, TRANSLATED_PATHS } from "@/lib/i18n/config";
import { INTEGRATION_DOC_PAGES, PUBLIC_PAGES, TOOL_PAGES } from "@/lib/seo/public-pages";
import { siteUrl as canonicalSiteUrl } from "@/lib/site-url";
import { successStoryPath } from "@/lib/success-stories/fields";
import { listPublishedSuccessStories } from "@/lib/success-stories/stories";

/**
 * Sitemap.
 *
 * Only public marketing pages belong here. Signed-in routes are behind auth and
 * would be crawled to a redirect, and /audit takes a query parameter — listing
 * the bare page invites crawls of a form that fetches arbitrary websites.
 *
 * It would be difficult to justify selling SEO from a site with no sitemap.
 */

/** Falls back to the production domain so a missing env var cannot emit localhost URLs. */
function baseUrl(): string {
  return canonicalSiteUrl();
}

/**
 * Built per request, like the blog, so a post published in Admin -> Blog is
 * listed at once. It is fast because every read below is light and runs at
 * the same time (it took 3.4-6.5 s live when it read the whole blog five
 * times, one language after another).
 *
 * Not `revalidate`: with `revalidate = 3600` (PR #186) Vercel served the
 * sitemap built at deploy time for good - live 2026-11-29: Age 28 400 s,
 * X-Vercel-Cache HIT, no X-Nextjs-Prerender, the day's new post missing in
 * all five languages - while route handlers and pages with the same setting
 * refreshed. The background refresh never ran for this metadata route.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = baseUrl();
  const now = new Date();

  /**
   * Every read, together: the posts of every language in one query of the
   * columns listed here (it used to be one full read per language, bodies
   * included, one after the other), the directory's profiles and the
   * success stories.
   */
  const [everyPost, profileRows, storyRows, clubRows, screens, impact] = await Promise.all([listSitemapPosts(), discoverSitemapProfiles(), listPublishedSuccessStories(), clubSitemapProfiles(), indexableScreenPaths(), impactInMenus().then((open) => (open ? impactSitemap() : null))]);

  /** The public pages, from the list the language-prefix redirect also reads (lib/seo/public-pages.ts). */
  const pages: MetadataRoute.Sitemap = PUBLIC_PAGES.map((page) => ({
    url: `${base}${page.path}`,
    lastModified: now,
    priority: page.priority,
  }));

  /** The Network's newer screens, each once it is finished and has something on it (lib/club/screen-index.ts); until then the page itself says noindex. */
  const networkScreens: MetadataRoute.Sitemap = screens.map((path) => ({ url: `${base}${path}`, lastModified: now, priority: 0.5 }));
  /** RepGet Impact (docs/impact.md): nothing while its switch is off, and the list of reports only once it has a real one. */
  const impactPaths = impact ? ["/impact", ...(impact.reports.length ? ["/network/impact"] : [])] : [];
  const impactPages: MetadataRoute.Sitemap = impactPaths.map((path) => ({ url: `${base}${path}`, lastModified: now, priority: path === "/impact" ? 0.7 : 0.5 }));
  const listed = (path: string) => (SCREEN_PATHS.has(path) ? screens.includes(path) : !["/impact", "/network/impact"].includes(path) || impactPaths.includes(path));

  /** The public reports and portfolios, at their English address, as the other languages name it their canonical. */
  const impactReports: MetadataRoute.Sitemap = [
    ...(impact?.reports ?? []).map((report) => ({ url: `${base}${impactPath(DEFAULT_LOCALE, report.slug)}`, lastModified: report.updatedAt, priority: 0.5 })),
    ...(impact?.portfolios ?? []).map((portfolio) => ({ url: `${base}${portfolioPath(DEFAULT_LOCALE, portfolio.handle)}`, lastModified: portfolio.updatedAt, priority: 0.4 })),
  ];

  /**
   * Free tools, from the same registry the hub renders from. Listed here
   * rather than by hand: three of them were missing before, because a tool
   * added to the registry never reached a hardcoded list. The results pages
   * take a query parameter, so only the forms are listed.
   */
  const tools: MetadataRoute.Sitemap = TOOL_PAGES.map((path) => ({
    url: `${base}${path}`,
    lastModified: now,
    priority: 0.6,
  }));

  /** One page per publishing integration, for the same reason. */
  const docs: MetadataRoute.Sitemap = INTEGRATION_DOC_PAGES.map((path) => ({
    url: `${base}${path}`,
    lastModified: now,
    priority: 0.5,
  }));

  const published = everyPost.filter((post) => post.locale === DEFAULT_LOCALE);

  const posts: MetadataRoute.Sitemap = published.map((post) => ({
    url: `${base}/blog/${post.slug}`,
    // The post's own date, not the build's: a build date on every URL tells a
    // crawler everything changed, which is both false and unhelpful.
    lastModified: new Date(`${post.updatedAt ?? post.publishedAt}T00:00:00Z`),
    priority: 0.7,
  }));

  /**
   * Blog categories that HAVE posts, read from the posts already loaded rather
   * than from the category list: an empty category page is thin content, and
   * advertising one to search engines invites them to judge the blog by it.
   * Dated by its newest post, for the same reason posts carry their own date.
   */
  const newestBySlug = new Map<string, string>();
  for (const post of published) {
    const date = post.updatedAt ?? post.publishedAt;
    const seen = newestBySlug.get(post.categorySlug);
    if (!seen || date > seen) newestBySlug.set(post.categorySlug, date);
  }
  const categories: MetadataRoute.Sitemap = [...newestBySlug].map(([slug, date]) => ({
    url: `${base}/blog/category/${slug}`,
    lastModified: new Date(`${date}T00:00:00Z`),
    priority: 0.5,
  }));

  /**
   * Translated pages. Listed so search engines find them without having to
   * discover the prefix by following a switcher link, which they may not.
   * Every page with an app/(localized)/[locale] route: TRANSLATED_PATHS, the
   * same list that declares hreflang alternates (lib/i18n/config.ts), so a
   * newly translated page is listed without anyone remembering to.
   */
  const translated: MetadataRoute.Sitemap = PREFIXED_LOCALES.flatMap((locale) =>
    [...TRANSLATED_PATHS].filter(listed).map((path) => ({
      url: `${base}${localePath(locale, path)}`,
      lastModified: now,
      // The homepage first, then pricing; the rest are supporting pages.
      priority: path === "/" ? 0.9 : path === "/pricing" ? 0.7 : 0.5,
    })),
  );

  /** Posts in other languages (lib/blog/locale.ts); their blog pages are in `translated` above. */
  const otherLanguages = PREFIXED_LOCALES.map((locale) => ({ locale, posts: everyPost.filter((post) => post.locale === locale) }));
  const translatedPosts: MetadataRoute.Sitemap = otherLanguages.flatMap(({ locale, posts: list }) => [
    ...list.map((post) => ({
      url: `${base}${blogPath(locale, post.slug)}`,
      lastModified: new Date(`${post.updatedAt ?? post.publishedAt}T00:00:00Z`),
      priority: 0.6,
    })),
  ]);

  /**
   * Each language's category pages (/it/blog/category/<slug>, client
   * 2026-10-15), by the same rule as the English ones: only those with a post
   * in that language, dated by its newest. A language's page with none in it
   * is marked noindex and is not listed.
   */
  const translatedCategories: MetadataRoute.Sitemap = otherLanguages.flatMap(({ locale, posts: list }) => {
    const newest = new Map<string, string>();
    for (const post of list) {
      const date = post.updatedAt ?? post.publishedAt;
      const seen = newest.get(post.categorySlug);
      if (!seen || date > seen) newest.set(post.categorySlug, date);
    }
    return [...newest].map(([slug, date]) => ({
      url: `${base}${categoryPath(locale, slug)}`,
      lastModified: new Date(`${date}T00:00:00Z`),
      priority: 0.4,
    }));
  });

  /**
   * The customer directory's business profiles (lib/discover/profiles.ts), in
   * each language they are published in - not the pages that only show the
   * English profile, which name it as their canonical.
   */
  const clubHandles = new Set(clubRows.map((row) => row.handle));
  const profiles: MetadataRoute.Sitemap = profileRows
    // A business that has a Network profile under the same handle is listed once, below.
    .filter((profile) => !clubHandles.has(profile.slug))
    .map((profile) => ({
      url: `${base}${discoverPath(profile.locale, profile.slug)}`,
      lastModified: profile.updatedAt,
      priority: 0.5,
    }));

  /** The Network's profiles, /@<handle> (docs/network.md), at their English address; the other languages are in their hreflang. */
  const clubProfiles: MetadataRoute.Sitemap = clubRows.map((row) => ({
    url: `${base}${profilePath(DEFAULT_LOCALE, row.handle)}`,
    lastModified: row.updatedAt,
    priority: 0.5,
  }));

  /**
   * The published success stories from Admin -> Success stories (client,
   * 2026-11-19), at their English address only: each is written in one
   * language, and the other languages' pages name the English one as their
   * canonical. Drafts have no public page.
   */
  const stories: MetadataRoute.Sitemap = storyRows.map((story) => ({
    url: `${base}${successStoryPath("en", story.slug)}`,
    lastModified: story.updatedAt,
    priority: 0.6,
  }));

  return [...pages, ...impactPages, ...networkScreens, ...tools, ...docs, ...posts, ...categories, ...translated, ...translatedPosts, ...translatedCategories, ...profiles, ...clubProfiles, ...impactReports, ...stories];
}
