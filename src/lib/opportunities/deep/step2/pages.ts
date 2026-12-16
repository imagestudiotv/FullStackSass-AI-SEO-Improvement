import type { DeepSite } from "../rules";
import type { PageFacts } from "../types";

import { isNotSelling, isPlaceFolder, isServiceFolder, pathLanguage, plain, stems } from "./words";

/** Which of the pages read matter, by address, menu and heading. Pure: the collector and the rules use the same. */

/** Two pages are compared only when both are surely in the same language. Null: the address and the page disagree. */
export function languageOf(page: Pick<PageFacts, "lang" | "path">): string | null {
  const folder = pathLanguage(page.path);
  if (folder && page.lang && folder !== page.lang) return null;
  return page.lang ?? folder ?? "";
}

/** "/", "/it/": the homepage of a language. */
export const isHome = (path: string): boolean => /^\/?$/.test(path) || (pathLanguage(path) !== null && path.split("/").filter(Boolean).length === 1);

/** The address's parts without the language folder and a file ending. */
export function segmentsOf(path: string): string[] {
  const parts = path.split("/").filter(Boolean).map((part) => part.replace(/\.(html?|php|aspx?)$/i, ""));
  if (pathLanguage(path) !== null) parts.shift();
  return parts.filter((part) => !/^index$/i.test(part));
}

/** A page that could sell something: not a homepage, hidden from Google, contact, legal, a gallery, a list, a person's profile... */
export function canSell(page: PageFacts): boolean {
  const parts = segmentsOf(page.path);
  if (isHome(page.path) || page.noindex || parts.length === 0 || parts.length > 3) return false;
  if (parts.some((part) => part.startsWith("@") || isNotSelling(part))) return false;
  const name = page.title?.split(/\s[|–—·-]\s/)[0] ?? "";
  return !isNotSelling(name) && !(page.h1[0] && isNotSelling(page.h1[0]));
}

type Pages = Pick<DeepSite, "pages">;

/**
 * The pages in the website's main menu, per language: what its owner puts
 * first. From the homepage, and from what most pages of a language share.
 */
export function menuKeys({ pages }: Pages, language: string): Set<string> {
  const own = pages.filter((page) => languageOf(page) === language);
  const counts = new Map<string, number>();
  for (const page of own) for (const key of new Set(page.links.filter((link) => link.internal && link.place === "menu").map((link) => link.key))) counts.set(key, (counts.get(key) ?? 0) + 1);
  const home = own.find((page) => isHome(page.path));
  const fromHome = new Set(home?.links.filter((link) => link.internal && link.place === "menu").map((link) => link.key));
  return new Set([...counts].filter(([key, count]) => fromHome.has(key) || (own.length >= 3 && count >= own.length / 2)).map(([key]) => key));
}

/** The address says what it is: under /services/, /treatments/, "cleaning-services". */
export const inServiceFolder = (page: PageFacts): boolean => segmentsOf(page.path).some(isServiceFolder);
export const inPlaceFolder = (page: PageFacts): boolean => {
  const parts = segmentsOf(page.path);
  return parts.length > 1 && isPlaceFolder(parts[parts.length - 2]);
};

/** The page is about one of the services the business names: every word of the service is in its address, title or heading. */
export function namesService(page: PageFacts, services: readonly string[]): boolean {
  const about = plain(`${segmentsOf(page.path).join(" ")} ${page.title ?? ""} ${page.h1[0] ?? ""}`);
  return services.some((service) => {
    const words = stems(service);
    return words.length > 0 && words.every((word) => about.includes(word));
  });
}

export function median(numbers: readonly number[]): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted.length === 0 ? 0 : sorted[Math.floor((sorted.length - 1) / 2)];
}

/** Pages in a fixed order: the homepage's language first, then folders of services, the main menu in its own order, the address. */
export function byImportance(site: Pages, pages: PageFacts[]): PageFacts[] {
  const orders = new Map<string, Map<string, number>>();
  const orderOf = (page: PageFacts) => {
    const language = languageOf(page) ?? "";
    let order = orders.get(language);
    if (!order) {
      const menu = menuKeys(site, language);
      const home = site.pages.find((item) => isHome(item.path) && languageOf(item) === language);
      order = new Map([...(home?.links ?? []).filter((link) => menu.has(link.key)).map((link) => link.key), ...menu].map((key, index, all) => [key, all.indexOf(key)]));
      orders.set(language, order);
    }
    return order.get(page.key) ?? 1_000;
  };
  const main = site.pages[0] ? languageOf(site.pages[0]) : null;
  const foreign = (page: PageFacts) => Number(languageOf(page) !== main);
  return [...pages].sort((a, b) => foreign(a) - foreign(b) || Number(inServiceFolder(b)) - Number(inServiceFolder(a)) || orderOf(a) - orderOf(b) || a.path.localeCompare(b.path));
}

/* ------------------------------------------------- what is worth a second look */

/** Fewer words than this say little about a service, a place or an offer. */
export const THIN_WORDS = 150;
const AT_MOST = 8;

/** Other pages to compare with, at least, and the words they must have. */
export const MIN_PEERS = 3;
export const RICH_WORDS = 300;

/** Short pages that could sell something, in a language with enough full pages to compare with; the rule decides after the second look. */
export function thinCandidates(site: Pages): PageFacts[] {
  const rich = (language: string) => site.pages.filter((page) => page.words >= RICH_WORDS && languageOf(page) === language && canSell(page)).length >= MIN_PEERS;
  return byImportance(
    site,
    site.pages.filter((page) => {
      const language = page.words < THIN_WORDS ? languageOf(page) : null;
      return language !== null && canSell(page) && rich(language);
    }),
  ).slice(0, AT_MOST);
}

/** The page lacks a way to act, or both other customers' words and answers. */
export const lacksSomething = (page: PageFacts): boolean => !page.action || (!page.reviews && !page.questions);
export const gapCandidates = (site: Pages): PageFacts[] => byImportance(site, site.pages.filter((page) => languageOf(page) !== null && canSell(page) && lacksSomething(page))).slice(0, AT_MOST);

/** Pages measured on a phone per scan: the first of the main menu, in the homepage's language. Always the same ones while the menu stays. */
export const SPEED_PAGES = 3;
export function speedCandidates(site: Pages): PageFacts[] {
  const language = site.pages[0] ? languageOf(site.pages[0]) : null;
  if (language === null) return [];
  const menu = menuKeys(site, language);
  return byImportance(site, site.pages.slice(1).filter((page) => languageOf(page) === language && canSell(page) && (menu.has(page.key) || inServiceFolder(page)))).slice(0, SPEED_PAGES);
}
