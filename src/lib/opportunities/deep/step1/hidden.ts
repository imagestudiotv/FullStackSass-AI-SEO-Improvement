import { factsEvidence, type DeepRule, type Judge } from "../evidence";
import type { FactRow, PageFacts } from "../types";
import type { LinkCheck } from "./collect";
import { aboutTheBusiness, homepageOf, isOverview, languageOf, linkId, menuNeedsScript } from "./pages";

/** A page with more links than this to it is found. */
const MAX_INBOUND = 2;
/** Fewer pages than this read in a language say little about what links to what. */
const MIN_PAGES = 10;
/** ... unless the whole website was read. */
const MIN_PAGES_WHOLE = 5;
/** A homepage with fewer: its menu is made by a script, and cannot be seen here. */
const MIN_HOME_LINKS = 6;
const MIN_MENU_LINKS = 3;
/** Addresses linked in this language whose answer is not known, of all: one of them may lead to the page under an old address. */
const MAX_UNKNOWN = 0.1;
/** Less text than this is no page to bring visitors to. */
const MIN_WORDS = 120;

type Read = { language: string; home: PageFacts; pages: PageFacts[]; target: (link: PageFacts["links"][number]) => string };

/** One language of the website, when enough of it was read to say what links to what. Null: nothing may be said. */
function readLanguage(language: string, all: readonly PageFacts[], links: LinkCheck, complete: boolean): Read | null {
  const home = homepageOf(language, all);
  if (!home) return null;
  const pages = all.filter((page) => languageOf(page, all[0]) === language);
  if (pages.length < (complete ? MIN_PAGES_WHOLE : MIN_PAGES)) return null;
  const own = home.links.filter((link) => link.internal);
  if (new Set(own.map((link) => link.key)).size < MIN_HOME_LINKS || new Set(own.filter((link) => link.place === "menu").map((link) => link.key)).size < MIN_MENU_LINKS) return null;

  const readKeys = new Set(all.map((page) => page.key));
  const answered = new Set(links.answered);
  const known = (id: string) => readKeys.has(id) || answered.has(id) || id in links.leadsTo;
  // Where the homepage and its menu lead must be known to the last link. Posts, files and carts are no way to a main page.
  const relevant = (link: PageFacts["links"][number]) => link.internal && !/\/(blog|posts?|editorial|news|cart|checkout|login|sign-in|account|my-account|wp-admin|cdn-cgi|feed|author|tag|category)(\/|$)|\.(jpe?g|png|webp|gif|svg|pdf|zip|mp4)$/i.test(link.key);
  if (own.some((link) => relevant(link) && !known(linkId(link)))) return null;
  const linked = new Set(pages.flatMap((page) => page.links.filter(relevant)).filter((link) => languageOf({ path: new URL(link.url).pathname, lang: null }, all[0]) === languageOf({ path: home.path, lang: null }, all[0])).map(linkId));
  const unknown = [...linked].filter((id) => !known(id)).length;
  if (unknown > linked.size * MAX_UNKNOWN) return null;
  return { language, home, pages, target: (link) => (links.leadsTo[linkId(link)] ?? linkId(link)).toLowerCase() };
}

/** Main pages of one language that its homepage, menus and footers do not lead to. */
function hiddenIn(read: Read, all: readonly PageFacts[]): { page: PageFacts; from: PageFacts[] }[] {
  // Address (lower case: some servers do not tell them apart) -> the pages that link to it.
  const visible = new Set<string>();
  const from = new Map<string, Set<PageFacts>>();
  for (const page of read.pages) {
    for (const link of page.links) {
      if (!link.internal) continue;
      const target = read.target(link);
      if (target === page.key.toLowerCase()) continue;
      if (page === read.home || link.place !== "body") visible.add(target);
      from.set(target, (from.get(target) ?? new Set()).add(page));
    }
  }
  return read.pages.flatMap((page) => {
    const key = page.key.toLowerCase();
    if (page.words < MIN_WORDS || visible.has(key) || !aboutTheBusiness(page, all)) return [];
    const inbound = [...(from.get(key) ?? [])];
    if (inbound.length > MAX_INBOUND) return [];
    // Reached from the overview it belongs to ("/services" -> "/services/x"): that is where a visitor looks for it.
    const folder = (other: PageFacts) => other.path !== "/" && key.startsWith(`${other.key.toLowerCase().replace(/\/+$/, "")}/`);
    if (inbound.some((other) => isOverview(other) || folder(other))) return [];
    return [{ page, from: inbound }];
  });
}

const languagesOf = (all: readonly PageFacts[]) => [...new Set(all.map((page) => languageOf(page, all[0])))];

/**
 * Pages about what the business does that a visitor can hardly find. The note
 * says how many pages were read, because that is what is known: a page not
 * read may link to it too.
 */
export const hiddenPages: DeepRule = ({ homepageUrl, homepageHtml, deep }) => {
  const { links } = deep;
  if (!links || menuNeedsScript(homepageHtml)) return null;
  const all = [...deep.pages, ...links.pages];
  const found = languagesOf(all).flatMap((language) => {
    const read = readLanguage(language, all, links, deep.complete);
    return read ? hiddenIn(read, all).map((item) => ({ ...item, read: read.pages.length })) : [];
  });
  if (found.length === 0) return null;
  // A page something links to was certainly meant to be found; one without any link may be an old one.
  found.sort((a, b) => Number(b.from.length > 0) - Number(a.from.length > 0));
  const rows = found.map(({ page, from, read }): FactRow => {
    const base = { text: page.title ?? page.h1[0] ?? page.path, detail: page.path };
    if (from.length === 0) return { ...base, note: "hidden_no_link", values: { pages: read } };
    if (from.length === 1) return { ...base, note: "hidden_one_link", values: { pages: read, page: from[0].path } };
    return { ...base, note: "hidden_two_links", values: { pages: read, page: from[0].path, other: from[1].path } };
  });
  return { kind: "hidden_pages", pageUrl: homepageUrl, weight: 56, evidenceKey: "hidden_pages", evidence: { ...factsEvidence({ rows, confirm: true }) } };
};

/** Gone only when the homepage's own language was read well enough to find it again. */
export const judgeHidden: NonNullable<Judge[string]> = ({ homepageHtml, deep }) => {
  const { links, pages } = deep;
  if (!links || menuNeedsScript(homepageHtml)) return false;
  const all = [...pages, ...links.pages];
  // Every language that was judged then must be judged now; without the row at hand, that is each one with pages enough.
  const large = languagesOf(all).filter((language) => language === languageOf(all[0], all[0]) || all.filter((page) => languageOf(page, all[0]) === language).length >= MIN_PAGES);
  return links.finished && large.every((language) => readLanguage(language, all, links, deep.complete) !== null);
};
