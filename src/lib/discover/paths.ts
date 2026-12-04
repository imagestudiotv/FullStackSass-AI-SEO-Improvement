import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";

/**
 * The customer directory's addresses. Since the Network (Daniel,
 * 2026-12-04; docs/network.md) the directory is /network/explore and a
 * business is /@<slug> - the old /discover addresses redirect there
 * (lib/seo/network-routes.ts) - so every link built here (the stories'
 * "see the profile", the language switcher, the sitemap) points at the new
 * addresses. In another language under its prefix (/it/@<slug>).
 */
export function discoverPath(locale: Locale, slug?: string): string {
  const prefix = locale === DEFAULT_LOCALE ? "" : `/${locale}`;
  return slug ? `${prefix}/@${slug}` : `${prefix}/network/explore`;
}

/**
 * hreflang for a profile: its page in every language with a published
 * version of it, plus x-default - the English page when there is one,
 * otherwise the first. Nothing when fewer than two (as a blog category's,
 * lib/blog/locale.ts categoryAlternates).
 */
export function discoverAlternates(slug: string, locales: readonly Locale[]): Record<string, string> | undefined {
  if (locales.length < 2) return undefined;
  const map: Record<string, string> = Object.fromEntries(locales.map((locale) => [locale, discoverPath(locale, slug)]));
  map["x-default"] = map[DEFAULT_LOCALE] ?? discoverPath(locales[0], slug);
  return map;
}
