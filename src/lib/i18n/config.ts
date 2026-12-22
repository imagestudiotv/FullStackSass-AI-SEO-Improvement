/**
 * Marketing site languages.
 *
 * The brief: "To completely translate the website in 4 more languages for
 * major reach, not just google translate but a proper translation /es, /it,
 * etc." — Spanish, French, Italian, German.
 *
 * MARKETING PAGES ONLY. The brief says "the website" and gives /es and /it as
 * examples, which are public URLs: those are the pages Google indexes and the
 * ones "major reach" refers to. Translating the signed-in app is a much larger
 * job — every form, error and empty state — and it reaches nobody who has not
 * already signed up.
 *
 * English has no prefix. Adding /en would break every existing link, and the
 * canonical tags already point at unprefixed URLs.
 */

export const DEFAULT_LOCALE = "en" as const;

export const LOCALES = ["en", "es", "fr", "it", "de", "ro"] as const;

export type Locale = (typeof LOCALES)[number];

/** Language names in their own language, for the switcher. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  es: "Español",
  fr: "Français",
  it: "Italiano",
  de: "Deutsch",
  ro: "Română",
};

/**
 * Locales other than the default, i.e. the ones that appear in a URL.
 * `/es/pricing` is Spanish; `/pricing` is English.
 */
export const PREFIXED_LOCALES = LOCALES.filter(
  (locale) => locale !== DEFAULT_LOCALE,
);

/**
 * The language of the site page last read, for the pages whose address cannot say
 * (sign-in and sign-up, lib/i18n/app-locale.ts). A preference, holding only the
 * language's code, and it measures nothing, so it does not wait for the cookie banner.
 */
export const SITE_LANGUAGE_COOKIE = "repget_site_language";

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/**
 * Splits a pathname into its locale and the rest.
 *
 * "/es/pricing" -> { locale: "es", path: "/pricing" }
 * "/pricing"    -> { locale: "en", path: "/pricing" }
 */
export function splitLocale(pathname: string): {
  locale: Locale;
  path: string;
} {
  /*
    "/index" IS THE HOME PAGE. When the deployed site regenerates the cached
    home page (it revalidates), Next renders it under its internal route name,
    so usePathname() returns "/index" on the server while the browser has "/".
    The language switcher hides itself on paths it cannot translate, so the
    served HTML had no switcher, the browser rendered one, and React threw
    hydration error #418 on every visit to https://www.repget.com/ - then
    re-rendered the whole page in the browser, which is what Lighthouse
    counted as blocking time. Nothing in the app is called "index", so a
    trailing "index" segment always means the page itself.
  */
  const segments = pathname.split("/").filter(Boolean);
  if (segments.at(-1) === "index") segments.pop();
  const first = segments[0];

  if (first && isLocale(first) && first !== DEFAULT_LOCALE) {
    return { locale: first, path: `/${segments.slice(1).join("/")}` };
  }

  return { locale: DEFAULT_LOCALE, path: `/${segments.join("/")}` };
}

/**
 * The pages that exist in every language: the home page and the folders
 * under app/(localized)/[locale] (config.test.ts keeps the two in step).
 * Everything else - the legal pages - is English-only and has no /es/...
 * address. The blog's front page and the team's author page are here
 * (/it/blog and /it/blog/author/repget-team list the Italian posts, then
 * the English ones while there are none); its posts and category pages are
 * not: they are database pages, with addresses and hreflang of their own in
 * each language (lib/blog/locale.ts).
 */
/**
 * The integration guides (lib/publishing/docs.ts), by slug. Listed here
 * rather than imported: this module reaches the browser, and the guides'
 * text must not (config.test.ts keeps the two lists equal).
 */
export const INTEGRATION_GUIDE_SLUGS = ["wordpress-plugin", "wordpress", "ghost", "shopify", "webflow", "wix", "webhook"] as const;

/** The free tools under /tools (lib/tools/registry.ts), copied for the same reason. */
export const TOOL_SLUGS = [
  "robots-checker",
  "sitemap-checker",
  "meta-tag-checker",
  "ai-crawler-checker",
  "llms-txt-generator",
  "llm-html-checker",
  "snippet-preview",
  "keyword-density",
  "meta-description-generator",
  // The guest Growth Copilot as a free tool (client, 2026-11-11).
  "growth-copilot",
  // The free AI Social Media Post Generator (client, 2026-11-13).
  "social-media-post-generator",
  // The free AI Blog Writer (owner, 2026-11-27).
  "blog-writer",
] as const;

export const TRANSLATED_PATHS: ReadonlySet<string> = new Set([
  "/",
  "/pricing",
  // Everything RepGet does, tool by tool (client, 2026-11-27; lib/marketing/product-tools.ts).
  "/features",
  "/about",
  "/faq",
  "/contact",
  "/success-stories",
  // lib/marketing/case-study-image-studio.ts CASE_STUDY_PATH (client, 2026-10-15: the first case study).
  "/success-stories/image-studio",
  // The Network (Daniel, 2026-12-04; docs/network.md): the feed and the directory. Its profiles,
  // /@<handle>, are database pages (lib/club/links.ts). /discover redirects to /network/explore.
  "/network",
  "/network/explore",
  // design trendingPage: every topic and the most upvoted discussions (components/network/trending-page.tsx).
  "/network/trending",
  // The redesign's screens (16 Dec 2026; lib/club/network-screens.ts).
  "/network/meet",
  "/network/opportunities",
  "/network/search",
  "/network/rankings",
  "/affiliate",
  // The cash partner program (lib/partners/presentation/copy.ts).
  "/partners",
  "/blog",
  // lib/blog/shared.ts TEAM_AUTHOR_PATH (client, 2026-10-15: the author page in every language).
  "/blog/author/repget-team",
  // lib/blog/authors.ts DUMITRU_AUTHOR_PATH (Daniel, 2026-12-02: Dumitru Culiuc as the blog's named author).
  "/blog/author/dumitru-culiuc",
  "/backlinks",
  "/rank-on-chatgpt",
  // The AI Blog Writer product page (lib/i18n/ai-blog-writer.ts, client 2026-11-27).
  "/ai-blog-writer",
  "/docs/integrations",
  ...INTEGRATION_GUIDE_SLUGS.map((slug) => `/docs/integrations/${slug}`),
  "/tools",
  ...TOOL_SLUGS.map((slug) => `/tools/${slug}`),
  "/audit",
  // Website builds and redesigns (lib/marketing/website-creation/copy.ts).
  "/website-creation",
  // Fixes and improvements to an existing website (lib/marketing/website-improvements/copy.ts, Dec 8 ticket).
  "/website-improvements",
  // RepGet Impact (19 Dec 2026, docs/impact.md): its landing page and the list of public reports. Both are a 404
  // while its switch is off, and then no menu, switcher or sitemap leads to them. The reports, portfolios and
  // "Check a report" below /impact are not here: they are canonical in English or not for search engines.
  "/impact",
  "/network/impact",
  // The 30-day plan funnel (Daniel, 22 Dec 2026: "make this link visible to Google"): its first screen only;
  // the later screens say noindex (app/(funnel)/plan/plan-page.tsx planMetadata).
  "/plan",
]);

/**
 * Pages that exist ONLY in the languages listed, under app/(localized)/[locale]
 * like the translated ones but with no English page and no other translation:
 * a campaign's landing page written for one market (the Italian Google Ads
 * pilot, 2026-11-16). Not in TRANSLATED_PATHS, so they declare no hreflang
 * alternates, offer no language switch and get no sitemap entry in the other
 * languages - each of those would advertise a page that 404s.
 */
export const LOCALE_ONLY_PATHS: Readonly<Record<string, readonly Locale[]>> = {
  "/social-publishing": ["it"],
};

/**
 * Pages in every language that are never public: one visitor's own page,
 * noindex. localePath prefixes them like a translated page, but they are not
 * in TRANSLATED_PATHS, so they declare no hreflang, offer no language switch
 * and are never in the sitemap. The growth plan (/growth-plan?domain=,
 * client 2026-11-18): the homepage field's website, researched. The start
 * funnel (/start, client 2026-12-17): where ads lead, in its own frame
 * (app/(funnel)). (/plan, the other funnel, is public since 23 Dec 2026.) RepGet Impact's "Check a report" (/impact/verify,
 * docs/impact.md): a form with one visitor's answer on it.
 */
export const PRIVATE_TRANSLATED_PATHS: ReadonlySet<string> = new Set(["/growth-plan", "/start", "/impact/verify"]);

/**
 * Builds a path for a locale. English stays unprefixed, and so does any page
 * that is English-only: a Spanish page links to /audit, not to an /es/audit
 * that does not exist. Every translated page's "free check" button and its
 * tools and docs links used to be exactly that - 404s (found by the 404
 * logging review, 2026-10-04). A ?query or #fragment is kept.
 * A LOCALE_ONLY_PATHS page is prefixed in its own languages only.
 */
export function localePath(locale: Locale, path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (locale === DEFAULT_LOCALE) return clean;
  const cut = clean.search(/[?#]/);
  const pathname = cut === -1 ? clean : clean.slice(0, cut);
  const suffix = cut === -1 ? "" : clean.slice(cut);
  if (!TRANSLATED_PATHS.has(pathname) && !PRIVATE_TRANSLATED_PATHS.has(pathname) && !LOCALE_ONLY_PATHS[pathname]?.includes(locale)) return clean;
  return `/${locale}${pathname === "/" ? "" : pathname}${suffix}`;
}

/**
 * The hreflang alternates for one page: its address in every locale, plus
 * x-default for searchers whose language we do not serve.
 *
 * ONE DEFINITION FOR BOTH SIDES. hreflang only counts when it is reciprocal:
 * Google ignores a translation that points at the original unless the
 * original points back. The localised pages declared their alternates and the
 * English ones did not, so the whole set was discarded (client's launch
 * review, 2026-10-03). Every page - English and translated - now reads this,
 * so the two sides cannot drift apart again.
 *
 * x-default is the English, unprefixed page: the one served to anybody whose
 * language is not in LOCALES.
 */
export function languageAlternates(
  path: string,
): Record<Locale | "x-default", string> {
  const byLocale = Object.fromEntries(
    LOCALES.map((locale) => [locale, localePath(locale, path)]),
  ) as Record<Locale, string>;
  return { ...byLocale, "x-default": localePath(DEFAULT_LOCALE, path) };
}
