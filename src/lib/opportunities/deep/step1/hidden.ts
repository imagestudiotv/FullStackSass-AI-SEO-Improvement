import { factsEvidence, type DeepRule, type Judge } from "../evidence";
import { pageKey } from "../page";
import type { DeepSite } from "../rules";
import type { SiteSnapshot } from "../../detect/rules";
import type { FactRow, PageFacts, PageLink } from "../types";
import { aboutTheBusiness, homepageNames, isOverview, languageOf, languagePrefix, linkId, menuNeedsScript, shownAddress, withoutTranslations } from "./pages";

/** A page with more links than this to it is found. */
const MAX_INBOUND = 2;
/** Fewer pages than this read say little about what links to what. */
const MIN_PAGES = 10;
/** ... unless the whole website was read. */
const MIN_PAGES_WHOLE = 5;
/** A homepage with fewer: its menu is made by a script, and cannot be seen here. */
const MIN_HOME_LINKS = 6;
const MIN_MENU_LINKS = 3;
/** Addresses linked on these pages whose answer is not known, of all: one of them may lead to the page under an old address. */
const MAX_UNKNOWN = 0.1;
/** Less text than this is no page to bring visitors to. */
const MIN_WORDS = 120;

/** Posts, files, carts and accounts: no way to a main page. */
const NO_WAY = /\/(blog|posts?|editorial|news|cart|checkout|login|sign-in|account|my-account|wp-admin|cdn-cgi|feed|author|tag|category)(\/|$)|\.(jpe?g|png|webp|gif|svg|pdf|zip|mp4)$/i;
const relevant = (link: PageLink) => link.internal && !NO_WAY.test(link.key);

type Site = SiteSnapshot & { deep: DeepSite };
/** `index` and `articles`: the sample of the blog, whose menu is often another one. */
type Read = { home: PageFacts; pages: PageFacts[]; index: PageFacts[]; articles: PageFacts[]; target: (link: PageLink) => string };

/** The website has a blog that the link check did not see: from its WordPress posts, its sitemap or its profile. */
function blogNotRead({ posts, sitemap, website, deep }: Site): boolean {
  const { blog, pages: more } = deep.links!;
  if (blog.state !== "none") return blog.state === "unread";
  const read = new Set([...deep.pages, ...more].map((page) => page.key));
  const known = [...posts.map((post) => post.url), ...sitemap.map((entry) => entry.url), ...(website.blogUrl ? [website.blogUrl] : [])];
  // Posts with an address like any page were read as main pages.
  return known.length > 0 && !known.some((url) => read.has(pageKey(url)));
}

/**
 * The website in its homepage's language, when enough of it was read to say
 * what links to what. Null: nothing may be said. Only that language: the
 * other homepages' code is not at hand to look for what a script opens.
 */
function readOwnLanguage(site: Site): Read | null {
  const { homepageHtml, deep } = site;
  const { links } = deep;
  const home = deep.pages[0];
  if (!home || !links || menuNeedsScript(homepageHtml) || blogNotRead(site)) return null;
  const own = languageOf(home, home);
  const all = [...deep.pages, ...links.pages];
  const pages = all.filter((page) => languageOf(page, home) === own);
  if (pages.length < (deep.complete ? MIN_PAGES_WHOLE : MIN_PAGES)) return null;
  const homeLinks = home.links.filter((link) => link.internal);
  if (new Set(homeLinks.map((link) => link.key)).size < MIN_HOME_LINKS || new Set(homeLinks.filter((link) => link.place === "menu").map((link) => link.key)).size < MIN_MENU_LINKS) return null;

  const answered = new Set([...all.map((page) => page.key), ...links.answered]);
  // Where the homepage and its menu lead must be known to the last link: an old address may lead on to a page that would be called hidden.
  if (homeLinks.some((link) => relevant(link) && !answered.has(linkId(link)))) return null;
  const linked = new Set(
    [...pages.flatMap((page) => page.links), ...links.blog.articles.flatMap((page) => page.links.filter((link) => link.place === "menu"))]
      .filter((link) => relevant(link) && (languagePrefix(new URL(link.url).pathname) ?? own) === own)
      .map(linkId),
  );
  if ([...linked].filter((id) => !answered.has(id)).length > linked.size * MAX_UNKNOWN) return null;
  // Lower case: some servers do not tell the two apart.
  return { home, pages, index: links.blog.index, articles: links.blog.articles, target: (link) => (links.leadsTo[linkId(link)] ?? linkId(link)).toLowerCase() };
}

type Hidden = { page: PageFacts; from: PageFacts[]; articlesMenu: boolean };

/** The pages that the homepage, the menus and the footers do not lead to, with the pages that do. */
function hiddenIn({ home, pages, index, articles, target }: Read, homepageHtml: string): Hidden[] {
  const visible = new Set<string>();
  // One article's text, or the blog's index, leads to it: other articles, not read, may do so as well. Nothing is said then.
  for (const page of index) for (const link of page.links) visible.add(target(link));
  for (const page of articles) for (const link of page.links) if (link.place !== "menu") visible.add(target(link));
  const menus = articles.map((page) => new Set(page.links.filter((link) => link.place === "menu").map(target)));
  const from = new Map<string, Set<PageFacts>>();
  for (const page of pages) {
    for (const link of page.links) {
      if (!link.internal) continue;
      const key = target(link);
      if (key === page.key.toLowerCase()) continue;
      if (page === home || link.place !== "body") visible.add(key);
      from.set(key, (from.get(key) ?? new Set<PageFacts>()).add(page));
    }
  }
  return pages.flatMap((page) => {
    const key = page.key.toLowerCase();
    if (page.words < MIN_WORDS || visible.has(key) || !aboutTheBusiness(page, pages) || homepageNames(homepageHtml, page.path)) return [];
    // In the menu of every article read, or of none: anything between cannot be said in one sentence.
    const inMenus = menus.filter((menu) => menu.has(key)).length;
    if (inMenus > 0 && inMenus < menus.length) return [];
    const inbound = [...(from.get(key) ?? [])];
    if (inbound.length > MAX_INBOUND) return [];
    // Reached from the overview it belongs to ("/services" -> "/services/x"): that is where a visitor looks for it.
    const folder = (other: PageFacts) => key.startsWith(`${other.key.toLowerCase().replace(/\/+$/, "")}/`);
    if (inbound.some((other) => isOverview(other) || folder(other))) return [];
    return [{ page, from: inbound, articlesMenu: inMenus > 0 }];
  });
}

/**
 * Pages about what the business does that the homepage does not lead to. The
 * note says how many pages were read and that others may link to it, because
 * that is what is known. A blog's articles often have a menu of their own (a
 * real website listed all its pages there, 15 Dec): the note names it.
 */
export const hiddenPages: DeepRule = (site) => {
  const { homepageUrl, homepageHtml } = site;
  const read = readOwnLanguage(site);
  if (!read || !homepageHtml) return null;
  const found = withoutTranslations(hiddenIn(read, homepageHtml));
  if (found.length === 0) return null;
  // A page something links to was certainly meant to be found; one without any link may be an old one.
  found.sort((a, b) => Number(b.from.length > 0) - Number(a.from.length > 0));
  const rows = found.map(({ page, from, articlesMenu }): FactRow => {
    const base = { text: page.title ?? page.h1[0] ?? page.path, detail: page.path };
    const pages = read.pages.length + read.index.length + read.articles.length;
    const also = articlesMenu ? "_and_articles" : "";
    if (from.length === 0) return { ...base, note: articlesMenu ? "hidden_articles_only" : "hidden_no_link", values: { pages } };
    if (from.length === 1) return { ...base, note: `hidden_one_link${also}`, values: { pages, page: shownAddress(from[0].url) } };
    return { ...base, note: `hidden_two_links${also}`, values: { pages, page: shownAddress(from[0].url), other: shownAddress(from[1].url) } };
  });
  return { kind: "hidden_pages", pageUrl: homepageUrl, weight: 56, evidenceKey: "hidden_pages", evidence: { ...factsEvidence({ rows, confirm: true }) } };
};

/** Gone only when the website could be judged again, with every link answered. */
export const judgeHidden: NonNullable<Judge[string]> = (site) => Boolean(site.deep.links?.finished) && readOwnLanguage(site) !== null;
