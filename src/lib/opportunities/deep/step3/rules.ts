import type { DeepNotes, DeepRule, Judge } from "../evidence";
import { factsEvidence } from "../evidence";
import { pathOfUrl } from "../page";
import type { DeepSite } from "../rules";
import type { FactRow, PageFacts } from "../types";
import type { SiteSnapshot } from "../../detect/rules";
import type { PageTrend, SearchPair } from "./collect";
import { isNameSearch, sameSearch, subjectWords, Vocabulary, withoutPlaces } from "./words";

/**
 * The rules of step 3: facts in, a finding or null out. No network, no database.
 *
 * ARTICLES ARE LEFT OUT of every finding here. RepGet writes them and
 * refreshes them inside the customer's plan (Losing Traffic offers that
 * already): selling a paid website project to repair our own article would be
 * wrong. An article still counts as an answer: a search it covers is never
 * called unanswered, and a page that takes turns with one is left alone.
 */

type Site = SiteSnapshot & { deep: DeepSite };

/** The days every number here covers (collect.ts PERIOD_DAYS; a plain number, that file is server-only). */
const DAYS = 28;

/** Pages that are never a landing page for a search, by the last part of their address. */
const UTILITY =
  /\/(privacy[\w-]*|cookies?[\w-]*|terms[\w-]*|legal|legal-notice|imprint|impressum|datenschutz\w*|agb|disclaimer|aviso-legal|mentions-legales|note-legali|termini[\w-]*|termeni[\w-]*|politica-[\w-]+|politique-[\w-]+|contacts?|contact-us|contatti|contacto|contactez[\w-]*|kontakt|login|log-in|sign-?in|sign-?up|register|account|my-account|cart|checkout|thank-?you|thanks|grazie|gracias|merci|danke|multumim|search|suche|cerca|buscar|recherche|404)\/?$/i;

type Context = {
  /** The website's own pages that a search may lead to, by key. */
  pages: Map<string, PageFacts>;
  /** Every address whose words are known: pages read and articles. */
  known: Set<string>;
  /** Every word found anywhere on the website, its articles' titles and its addresses. */
  all: Vocabulary;
  /** Words for what the business does: its services, and what two or more pages are called. */
  topics: Vocabulary;
  /** Its services and trade alone: a search of one word must be one of these, or it may be only a town. */
  offer: Vocabulary;
  /** Each page's own headings. */
  headings: Vocabulary[];
  named: (search: string) => boolean;
};

const headings = (page: PageFacts) => [page.title, ...page.h1, ...page.h2, page.path];
const contexts = new WeakMap<DeepSite, Context>();

function contextOf(site: Site): Context | null {
  const { deep } = site;
  const { search } = deep;
  if (!search) return null;
  const made = contexts.get(deep);
  if (made) return made;
  const posts = new Set(search.posts.map((post) => post.key));
  const own = deep.pages.filter((page) => !posts.has(page.key));
  const pages = new Map(own.filter((page) => !page.noindex && !UTILITY.test(page.path)).map((page) => [page.key, page]));
  const names = new Vocabulary(search.names);
  const offer = new Vocabulary([...site.website.services, site.website.industry]);
  // "north light video" for Northlight Films: the word of the name that is not a trade stands for the whole.
  const ownWords = search.names.flatMap(subjectWords).filter((word) => word.length >= 7 && !offer.knows(word));
  const business = [...search.names, ...ownWords, ...search.rivals];
  const called = new Map<string, number>();
  for (const page of own) for (const word of new Set([page.title, ...page.h1, page.path].flatMap((text) => subjectWords(text ?? "")))) called.set(word, (called.get(word) ?? 0) + 1);
  const context: Context = {
    pages,
    known: new Set([...deep.pages.map((page) => page.key), ...posts]),
    all: new Vocabulary([
      ...deep.pages.flatMap((page) => [...headings(page), page.description, page.text, ...page.links.filter((link) => link.internal).map((link) => link.text)]),
      ...search.posts.flatMap((post) => [post.title, post.key]),
      ...site.pages.flatMap((page) => [page.title, page.h1, pathOfUrl(page.url)]),
      ...[...site.coverage.knownUrls, ...site.sitemap.map((entry) => entry.url), ...site.posts.map((post) => post.url)].map(pathOfUrl),
      ...site.website.services,
    ]),
    offer,
    headings: own.map((page) => new Vocabulary(headings(page))),
    topics: new Vocabulary([...site.website.services, site.website.industry, ...[...called].filter(([word, n]) => n >= 2 && !names.knows(word)).map(([word]) => word)]),
    named: (text) => isNameSearch(text, business),
  };
  contexts.set(deep, context);
  return context;
}

/**
 * The search is about what this page offers: every word of it is used on the
 * website, half of them or more in the page's own headings, and one of those
 * says what the business does (a town does not). A client's or another
 * company's name fails it.
 */
function isAbout(context: Context, page: PageFacts, search: string): boolean {
  if (!subjectWords(search).every((word) => context.all.knows(word))) return false;
  const words = withoutPlaces(search);
  if (words.length === 0) return false;
  if (words.length === 1 && !context.offer.knows(words[0])) return false;
  const named = new Vocabulary(headings(page));
  const used = words.filter((word) => named.knows(word));
  return used.length * 2 >= words.length && used.some((word) => context.topics.mayKnow(word));
}

/** The page Google showed most for each search, most shown first. */
function bySearch(pairs: readonly SearchPair[]): Map<string, SearchPair[]> {
  const searches = new Map<string, SearchPair[]>();
  for (const pair of pairs) searches.set(pair.search, [...(searches.get(pair.search) ?? []), pair]);
  for (const list of searches.values()) list.sort((a, b) => b.impressions - a.impressions);
  return searches;
}

/** One row for "video milan wedding" and "wedding video milan". */
function distinct<T extends { search: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = sameSearch(row.search);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const titleOf = (page: PageFacts) => page.title ?? page.h1[0] ?? page.path;

/* ------------------------------------------------ shown, but not clicked */

/**
 * How many of 100 searches lead to a click at each place, set LOW on purpose.
 * Published averages are about twice as high: 27.6 at place 1, falling to
 * about 2.5 at place 10 (Backlinko, 4 million results); 19 and 12.6 at places
 * 1 and 2 in 2025 (GrowthSRC), after Google's AI answers,
 * which take 58 of 100 clicks at place 1 and 19 at place 10 where they show
 * (Ahrefs, December 2025). Half of the average leaves room for those answers,
 * for maps and for adverts.
 * Place 1 is not judged: every link inside an AI answer is counted there too,
 * and those are hardly ever clicked whatever the page's title says.
 */
const USUAL_CLICKS: readonly number[] = [NaN, NaN, 6, 4.5, 3.5, 2.5, 2, 1.6, 1.3, 1.1, 1];
const FIRST_JUDGED_PLACE = 1.5;

/** The clicks to expect, carefully: the place is rounded down the list. */
const expectedClicks = (pair: SearchPair) => (pair.impressions * USUAL_CLICKS[Math.min(10, Math.max(2, Math.ceil(pair.position)))]) / 100;
/** Enough expected that three times fewer is not chance (10 expected, 3 or fewer: 1 in 100). */
const MIN_EXPECTED = 10;
const RARELY = 1 / 3;

export const notClickedRule: DeepRule = (site) => {
  const context = contextOf(site);
  const pairs = site.deep.search?.pairs;
  if (!context || !pairs) return null;
  const byPage = new Map<PageFacts, SearchPair[]>();
  for (const [search, [pair]] of bySearch(pairs)) {
    const page = context.pages.get(pair.key);
    if (!page || pair.position < FIRST_JUDGED_PLACE || pair.position > 10 || pair.firstPage < 0.8 || pair.days < 10) continue;
    if (context.named(search) || !isAbout(context, page, search)) continue;
    byPage.set(page, [...(byPage.get(page) ?? []), pair]);
  }
  const sum = (list: SearchPair[], of: (pair: SearchPair) => number) => list.reduce((total, pair) => total + of(pair), 0);
  const rare = (list: SearchPair[]) => sum(list, expectedClicks) >= MIN_EXPECTED && sum(list, (pair) => pair.searchClicks) <= sum(list, expectedClicks) * RARELY;
  const found = [...byPage]
    .map(([page, all]) => {
      const single = all.filter((pair) => rare([pair]));
      // No single search says enough: all the page's searches together, good ones included.
      const list = single.length > 0 ? single : rare(all) ? all : [];
      return { page, list: distinct(list), missed: sum(distinct(list), (pair) => expectedClicks(pair) - pair.searchClicks) };
    })
    .filter((item) => item.list.length > 0 && rare(item.list))
    .sort((a, b) => b.missed - a.missed);
  if (found.length === 0) return null;
  const rows = found.map(({ page, list }): FactRow => {
    const count = sum(list, (pair) => pair.searchClicks);
    const impressions = sum(list, (pair) => pair.impressions);
    return {
      text: titleOf(page),
      url: page.url,
      ...(page.description ? { detail: page.description } : {}),
      ...(list.length === 1
        ? { note: "shown_not_clicked", values: { search: list[0].search, place: Math.round(list[0].position), impressions, count, days: DAYS } }
        : { note: "shown_not_clicked_many", values: { search: list[0].search, searches: list.length, impressions, count, days: DAYS } }),
    };
  });
  return { kind: "search_not_clicked", pageUrl: site.homepageUrl, weight: 62, evidenceKey: "search_not_clicked", evidence: factsEvidence({ rows, style: "google", confirm: false }) };
};

/* ------------------------------------------------ just off the first page */

/** The first page holds ten results. From 10.5 the page is past it more often than on it; past 20 it is not "almost" any more. */
const OFF_FIRST_PAGE = 10.5;
const ALMOST_UNTIL = 20;
/** Few people open the second page, and only those are counted there: 60 in four weeks means many more searched. */
const ALMOST_IMPRESSIONS = 60;
const ALMOST_ALONE = 200;

export const almostFirstPageRule: DeepRule = (site) => {
  const context = contextOf(site);
  const pairs = site.deep.search?.pairs;
  if (!context || !pairs) return null;
  const found: { search: string; pair: SearchPair; page: PageFacts }[] = [];
  for (const [search, list] of bySearch(pairs)) {
    const [pair] = list;
    const page = context.pages.get(pair.key);
    if (!page || pair.position < OFF_FIRST_PAGE || pair.position > ALMOST_UNTIL || pair.firstPage > 0.4) continue;
    if (pair.impressions < ALMOST_IMPRESSIONS || pair.days < 10) continue;
    // Another page of the website is on the first page already.
    if (list.some((other) => other !== pair && other.position < OFF_FIRST_PAGE)) continue;
    if (context.named(search) || !isAbout(context, page, search)) continue;
    found.push({ search, pair, page });
  }
  const rows = distinct(found.sort((a, b) => b.pair.impressions - a.pair.impressions)).map(
    ({ search, pair, page }): FactRow => ({ text: search, detail: `${titleOf(page)} (${page.path})`, note: "place_and_shown", values: { place: Math.round(pair.position), impressions: pair.impressions, days: DAYS } }),
  );
  if (rows.length === 0 || (rows.length === 1 && found[0].pair.impressions < ALMOST_ALONE)) return null;
  return { kind: "almost_first_page", pageUrl: site.homepageUrl, weight: 57, evidenceKey: "almost_first_page", evidence: factsEvidence({ rows, confirm: false }) };
};

/* -------------------------------------------------------- losing visitors */

/** decay.ts starts at 10 clicks, enough for a hint inside the app. A paid project needs more than a bad week. */
const MIN_CLICKS_BEFORE = 30;
const MIN_DROP = 0.3;
/** The fall measured against chance: 30 clicks to 12, or 100 to 60. */
const MIN_CERTAINTY = 2.5;

const add = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const beforeOf = (trend: PageTrend) => add(trend.weeks.slice(0, 4));
const afterOf = (trend: PageTrend) => add(trend.weeks.slice(4));

/** The page itself lost ground, for four weeks, while the season, the website and one busy week do not explain it. */
export function isLosing(trend: PageTrend, all: readonly PageTrend[]): boolean {
  const before = beforeOf(trend);
  const after = afterOf(trend);
  const lost = before - after;
  const drop = before > 0 ? lost / before : 0;
  if (!trend.listed || trend.impressionsAfter === 0 || before < MIN_CLICKS_BEFORE || drop < MIN_DROP || lost / Math.sqrt(before + after) < MIN_CERTAINTY) return false;
  // Lasting: three of the four weeks are clearly lower, and the last one has not recovered.
  const usual = before / 4;
  const recent = trend.weeks.slice(4);
  if (recent.filter((week) => week < usual * 0.8).length < 3 || recent[3] >= usual * 0.9) return false;
  // Not one busy week before: without the best one it is still a fall.
  const ordinary = ((before - Math.max(...trend.weeks.slice(0, 4))) / 3) * 4;
  if (after > ordinary * 0.8) return false;
  // Fewer people searching is nobody's fault: either the page stands lower, or it is shown as often and opened less.
  const slipped = trend.positionAfter - trend.positionBefore;
  const opened = (clicks: number, shown: number) => (shown > 0 ? clicks / shown : 0);
  const openedLess = trend.impressionsAfter >= trend.impressionsBefore * 0.8 && opened(after, trend.impressionsAfter) <= opened(before, trend.impressionsBefore) * 0.7;
  if (slipped < 1 && !openedLess) return false;
  const others = all.filter((other) => other !== trend);
  // The visitors went to another page of the same website (a new address, a better page).
  if (others.some((other) => afterOf(other) - beforeOf(other) >= lost / 2)) return false;
  if (slipped < 3) {
    // The whole website fell alike: a holiday or the season.
    const restBefore = add(others.map(beforeOf));
    const restAfter = add(others.map(afterOf));
    if (restBefore >= 30 && drop < (restBefore - restAfter) / restBefore + 0.15) return false;
    // The same fall a year ago, where that is stored.
    const { yearAgo } = trend;
    if (yearAgo.before >= 10 && (yearAgo.before - yearAgo.after) / yearAgo.before >= drop / 2) return false;
  }
  return true;
}

export const losingVisitorsRule: DeepRule = (site) => {
  const context = contextOf(site);
  const trends = site.deep.search?.trends;
  if (!context || !trends) return null;
  const found = trends
    .flatMap((trend) => {
      const page = context.pages.get(trend.key);
      return page && isLosing(trend, trends) ? [{ page, trend }] : [];
    })
    .sort((a, b) => beforeOf(b.trend) - afterOf(b.trend) - (beforeOf(a.trend) - afterOf(a.trend)));
  if (found.length === 0) return null;
  const rows = found.map(({ page, trend }): FactRow => ({ text: page.path, mono: true, ...(page.title ? { detail: page.title } : {}), note: "clicks_fell", values: { before: beforeOf(trend), after: afterOf(trend), days: DAYS } }));
  // The page is part of what makes it the same problem: another page losing visitors later is a new one.
  return { kind: "losing_visitors", pageUrl: found[0].page.url, weight: 72, evidenceKey: "losing_visitors", evidence: factsEvidence({ rows, confirm: false }) };
};

/* ---------------------------------------------------- pages taking turns */

const folderLanguage = (page: PageFacts) => /^\/([a-z]{2})(?:-[a-z]{2})?(?:\/|$)/i.exec(page.path)?.[1].toLowerCase() ?? "";

/** One page in two languages, not two pages. */
function isTranslation(a: PageFacts, b: PageFacts): boolean {
  return a.lang !== b.lang || folderLanguage(a) !== folderLanguage(b) || a.versions.some((version) => version.key === b.key) || b.versions.some((version) => version.key === a.key);
}

export const competingPagesRule: DeepRule = (site) => {
  const context = contextOf(site);
  const pairs = site.deep.search?.pairs;
  const turns = site.deep.search?.turns;
  if (!context || !pairs || !turns) return null;
  const searches = bySearch(pairs);
  const found: { search: string; shown: number; row: FactRow }[] = [];
  for (const search of new Set(turns.map((turn) => turn.search))) {
    const all = turns.filter((turn) => turn.search === search).sort((a, b) => b.lead - a.lead);
    const [first, second] = all;
    if (!first || !second || context.named(search)) continue;
    const pages = [context.pages.get(first.key), context.pages.get(second.key)];
    const shown = [first, second].map((turn) => searches.get(search)?.find((pair) => pair.key === turn.key));
    const [a, b] = pages;
    const [one, two] = shown;
    if (!a || !b || !one || !two || isTranslation(a, b)) continue;
    const days = add(all.map((turn) => turn.lead));
    // Both lead regularly, and they swap: not one page that replaced the other for good.
    if (days < 15 || second.lead < 5 || second.lead < days * 0.25 || first.lead + second.lead < days * 0.8 || first.takeovers + second.takeovers < 5) continue;
    if (one.impressions < 40 || two.impressions < 40 || one.days < 8 || two.days < 8) continue;
    // Near the top, or both on the first page at once, two results are a gain.
    if (Math.min(one.position, two.position) <= 5 || first.both + second.both > days * 0.3) continue;
    if (!isAbout(context, a, search) || !isAbout(context, b, search)) continue;
    found.push({
      search,
      shown: Math.max(one.impressions, two.impressions),
      row: { text: search, detail: `${titleOf(a)} / ${titleOf(b)}`, note: "pages_take_turns", values: { first: a.path, firstDays: first.lead, firstPlace: Math.round(one.position), second: b.path, secondDays: second.lead, secondPlace: Math.round(two.position) } },
    });
  }
  const rows = distinct(found.sort((a, b) => b.shown - a.shown)).map((item) => item.row);
  if (rows.length === 0) return null;
  return { kind: "competing_pages", pageUrl: site.homepageUrl, weight: 46, evidenceKey: "competing_pages", evidence: factsEvidence({ rows, confirm: true }) };
};

/* --------------------------------------------------- unanswered searches */

const UNANSWERED_IMPRESSIONS = 100;
/** Further down than this Google itself sees no link between the search and the website. */
const UNANSWERED_UNTIL = 60;

export const unansweredSearchesRule: DeepRule = (site) => {
  const context = contextOf(site);
  const pairs = site.deep.search?.pairs;
  // "No page is about it" needs every page known.
  if (!context || !pairs || site.deep.pages.length < 3 || !(site.deep.complete || site.coverage.complete)) return null;
  const found: { search: string; pair: SearchPair; page: PageFacts }[] = [];
  for (const [search, list] of bySearch(pairs)) {
    const [pair] = list;
    if (pair.impressions < UNANSWERED_IMPRESSIONS || pair.days < 10 || pair.position > UNANSWERED_UNTIL) continue;
    // On the first page Google does find an answer on this website.
    if (list.some((other) => other.position <= 10)) continue;
    // Google shows a page nobody read here: it may be the one about it.
    if (list.some((other) => !context.known.has(other.key))) continue;
    const page = context.pages.get(pair.key);
    if (!page || context.named(search)) continue;
    // One word ties it to the business, and the one that says what is wanted appears nowhere on the website.
    const words = withoutPlaces(search);
    const unknown = words.filter((word) => !context.all.mayKnow(word));
    const rest = words.filter((word) => !unknown.includes(word));
    if (!rest.some((word) => context.topics.knows(word)) || !unknown.some((word) => /^[a-z]{4,}$/.test(word))) continue;
    // A page is about all the rest: the unknown word may be only a town that no list has ("wedding videographer" + a village).
    if (rest.length >= 2 && context.headings.some((named) => rest.every((word) => named.knows(word)))) continue;
    found.push({ search, pair, page });
  }
  const rows = distinct(found.sort((a, b) => b.pair.impressions - a.pair.impressions)).map(
    ({ search, pair, page }): FactRow => ({ text: search, note: "shown_without_page", values: { impressions: pair.impressions, days: DAYS, page: page.path, place: Math.round(pair.position) } }),
  );
  if (rows.length === 0) return null;
  return { kind: "unanswered_searches", pageUrl: site.homepageUrl, weight: 54, evidenceKey: "unanswered_searches", evidence: factsEvidence({ rows, confirm: true }) };
};

export const STEP3_RULES: readonly DeepRule[] = [losingVisitorsRule, notClickedRule, almostFirstPageRule, unansweredSearchesRule, competingPagesRule];

/**
 * Never "gone" by a quiet rule. A search that is no longer shown, or a page
 * that stays low for a second month, makes these rules quiet too, and the
 * owner would be told a problem is solved that got worse. The offer ends by
 * itself after 90 days like any other.
 */
const never = () => false;
export const STEP3_JUDGE: Judge = {
  losing_visitors: never,
  search_not_clicked: never,
  almost_first_page: never,
  unanswered_searches: never,
  competing_pages: never,
};

const SOURCE = "Numbers from the customer's own Google Search Console, for 28 days. Use them exactly as given, never as a forecast, and never promise a place in Google or a number of visitors.";

/** What the AI step must know about a kind: how to check its rows by meaning, and what to write. */
export const STEP3_NOTES: DeepNotes = {
  losing_visitors: {
    write: `${SOURCE} Each row is a page that got clearly fewer clicks from Google than in the 28 days before. We do not know why: do not name a cause. The fix: our team finds out why, brings the page up to date and makes it answer what people search for.`,
  },
  search_not_clicked: {
    write: `${SOURCE} Each row is a page as Google shows it (title, address, text): people see it on the first page for this search and hardly anyone opens it. The fix: a title and a short text that say what the visitor gets. Do not call the page badly placed.`,
  },
  almost_first_page: {
    write: `${SOURCE} Each row is a search where the website stands just after Google's first page, where few people look. The fix: our team improves that page for the search (clearer content, answers, links to it). Never promise the first page.`,
  },
  unanswered_searches: {
    write: `${SOURCE} Each row is a search Google already shows the website for, far down, with a page that is not about it ("page" in the values). The fix: a page of its own for what people look for. The words name only the searches you kept.`,
    check:
      "Keep a row only when this business really offers what is searched for AND no page in the website's list of pages is about it, under any other word and in any language (a search in Italian is answered by an English page about the same thing; \"headshots\" by a page about portraits). Leave out: misspellings, a search that differs from a page only by a town, a price, a brand or \"near me\", another company's or a person's name, jobs, do-it-yourself and other searches by people who do not want to buy this service. In doubt the page exists: leave the row out.",
  },
  competing_pages: {
    write: `${SOURCE} Each row is a search for which Google shows first one, then the other of two pages of the website. The fix: our team gives each page its own subject, or joins them into one strong page. Do not say that a page will be deleted.`,
    check:
      "Keep a row only when both pages offer the same thing to the same visitor, so that one page would serve the search better than two. Leave out: an overview and one of its parts when each is useful by itself, pages for different towns, audiences or products, one page in two languages, the homepage when the search is for the business itself, and a search that is not about what the business offers. In doubt, leave the row out.",
  },
};
