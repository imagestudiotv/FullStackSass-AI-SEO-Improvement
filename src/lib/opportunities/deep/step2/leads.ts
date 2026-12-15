import { pathOfUrl } from "../page";
import type { PageFacts } from "../types";

import { isHome, languageOf } from "./pages";
import { isLanguageName, isLegal } from "./words";

/** A link on a translated page to another language's page that the website also has in the reader's own language. Pure. */
export type LeadsAway = {
  page: PageFacts;
  language: string;
  linkText: string;
  /** Where it leads. */
  target: { key: string; path: string };
  /** The same page in the reader's language. */
  own: { key: string; url: string; path: string };
  /** That page was read, and both name each other as the same page. False: the collector opens it first. */
  sure: boolean;
};

export function leadsAway(pages: readonly PageFacts[]): LeadsAway[] {
  if (!pages[0]) return [];
  const main = languageOf(pages[0]);
  const read = new Map(pages.map((page) => [page.key, page]));
  // "es|key of the English page" -> the Spanish page that names it as its other version, for targets not read.
  const partner = new Map<string, PageFacts>();
  for (const page of pages) {
    const language = languageOf(page);
    if (!language || page.noindex) continue;
    for (const version of page.versions) if (version.lang !== language && version.key !== page.key) partner.set(`${language}|${version.key}`, page);
  }
  const found = new Map<string, LeadsAway>();
  for (const page of pages) {
    const language = languageOf(page);
    if (!language || language === main || page.noindex) continue;
    for (const link of page.links) {
      const path = pathOfUrl(link.url);
      const once = `${language}|${link.key}`;
      if (found.has(once) || !link.internal || !link.text || isHome(path) || isLegal(path) || isLanguageName(link.text)) continue;
      // The same page in another language: a language switcher, whatever it is called.
      if (link.key === page.key || page.versions.some((version) => version.key === link.key)) continue;
      const target = read.get(link.key);
      const named = target?.versions.find((version) => version.lang === language);
      const own = named ? read.get(named.key) : partner.get(once);
      if (target) {
        const other = languageOf(target);
        if (other === null || other === language || !named || target.noindex) continue;
      }
      if (own && (own.key === page.key || own.noindex || languageOf(own) !== language || !own.versions.some((version) => version.key === link.key))) continue;
      if (!own && (!named || named.key === page.key || named.key === link.key || isHome(pathOfUrl(named.url)))) continue;
      const there = own ? { key: own.key, url: own.url, path: own.path } : { key: named?.key ?? "", url: named?.url ?? "", path: pathOfUrl(named?.url ?? "") };
      found.set(once, { page, language, linkText: link.text, target: { key: link.key, path }, own: there, sure: own !== undefined });
    }
  }
  return [...found.values()];
}
