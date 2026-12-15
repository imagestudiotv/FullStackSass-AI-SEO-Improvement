import { factsEvidence, type DeepNotes, type DeepRule, type Judge } from "../evidence";
import type { DeepSite } from "../rules";
import type { FactRow, PageFacts } from "../types";

import { byImportance, canSell, gapCandidates, inPlaceFolder, inServiceFolder, isHome, languageOf, median, menuKeys, namesService, segmentsOf, speedCandidates, THIN_WORDS, thinCandidates } from "./pages";
import { firstScreen } from "./screen";
import { isAboutOrContact, isLanguageName, ownName, pathLanguage, plain, stems } from "./words";

type Site = Parameters<DeepRule>[0];

/** Where a finding about several pages points: the homepage, so that it stays the same finding when the list changes (signature.ts). */
const about = (site: Site) => site.homepageUrl;
const byKey = (site: Pick<DeepSite, "pages">) => new Map(site.pages.map((page) => [page.key, page]));
/** The page's opening words go to the AI step only (a note that does not name them shows nothing). */
const opening = (text: string) => text.slice(0, 200);

/** A page its owner counts on: in the main menu, in a folder of services or places, or about a named service. */
function matters(site: Site, page: PageFacts): boolean {
  const language = languageOf(page);
  if (language === null || !canSell(page)) return false;
  return menuKeys(site.deep, language).has(page.key) || inServiceFolder(page) || inPlaceFolder(page) || namesService(page, site.website.services);
}

/* ------------------------------------------------------------- short pages */

/** More pictures than this with few words: a gallery. */
const GALLERY_PICTURES = 10;
/** Other pages to compare with, at least. */
const MIN_PEERS = 3;
const RICH_WORDS = 300;
const CLEARLY_MORE = 2.5;

const parentOf = (page: PageFacts) => segmentsOf(page.path).slice(0, -1).join("/");

const thinPages: DeepRule = (site) => {
  const { pages, checked } = site.deep;
  if (!checked) return null;
  const important = pages.filter((page) => matters(site, page));
  const rows: FactRow[] = [];
  for (const page of thinCandidates(site.deep)) {
    const seen = checked[page.key];
    if (!seen || seen.scripted || seen.article || seen.pictures >= GALLERY_PICTURES) continue;
    if (!matters(site, page) && !seen.service) continue;
    const words = Math.max(page.words, seen.words);
    if (words >= THIN_WORDS) continue;
    const peers = important.filter((other) => other.key !== page.key && languageOf(other) === languageOf(page));
    const usual = median(peers.map((other) => other.words));
    if (peers.length < MIN_PEERS || usual < Math.max(RICH_WORDS, words * CLEARLY_MORE)) continue;
    // A folder whose pages are all this short was made so on purpose (profiles, projects), unless it holds the services or places.
    const folder = parentOf(page);
    const siblings = folder && !inServiceFolder(page) && !inPlaceFolder(page) ? pages.filter((other) => other.key !== page.key && languageOf(other) === languageOf(page) && parentOf(other) === folder) : [];
    if (siblings.length >= 2 && median(siblings.map((other) => other.words)) < words * CLEARLY_MORE) continue;
    rows.push({ text: page.path, mono: true, ...(page.title ? { detail: page.title } : {}), note: "thin_words", values: { count: words, usual: Math.floor(usual / 50) * 50, opening: opening(seen.opening) } });
  }
  if (rows.length === 0) return null;
  return { kind: "thin_pages", pageUrl: about(site), weight: 57, evidenceKey: "thin_pages", evidence: factsEvidence({ rows, confirm: true }) };
};

/* ------------------------------------------------------------ translations */

/** This many of the main pages must name their version in a language before one that does not is a gap. */
const MIN_TRANSLATED = 3;
const MOSTLY = 0.6;

/** The languages the website really offers besides the homepage's, by its own list of versions, with its main pages in that language's menu. */
function offeredLanguages(site: Site): { main: string; mainPages: PageFacts[]; offered: string[] } | null {
  const { pages } = site.deep;
  const home = pages[0];
  const main = home ? languageOf(home) : null;
  if (!main || home.versions.length < 2) return null;
  const menu = menuKeys(site.deep, main);
  const mainPages = pages.slice(1).filter((page) => languageOf(page) === main && !isHome(page.path) && !page.noindex && (menu.has(page.key) || inServiceFolder(page) || namesService(page, site.website.services)) && (canSell(page) || isAboutOrContact(segmentsOf(page.path).at(-1) ?? "")));
  const offered = [...new Set(home.versions.map((version) => version.lang))]
    .filter((lang) => lang !== main)
    .filter((lang) => {
      const named = mainPages.filter((page) => page.versions.some((version) => version.lang === lang)).length;
      return named >= MIN_TRANSLATED && named >= mainPages.length * MOSTLY;
    })
    .sort();
  return { main, mainPages, offered };
}

/** Main pages that name no version in a language, with nothing in that language that could be it. */
function missingVersions(site: Site): FactRow[] {
  const known = offeredLanguages(site);
  // Without the sitemap's addresses a translation under another name could be overlooked.
  if (!known || known.offered.length === 0 || !site.deep.languageAddresses) return [];
  const { pages } = site.deep;
  const paired = new Set(pages.flatMap((page) => page.versions.filter((version) => version.key !== page.key).map((version) => version.key)));
  const addresses = [...site.deep.languageAddresses.map((url) => ({ path: safePath(url), key: keyOf(url) })), ...pages.map((page) => ({ path: page.path, key: page.key }))];
  const rows: FactRow[] = [];
  for (const page of byImportance(site.deep, known.mainPages)) {
    const words = stems(`${segmentsOf(page.path).join(" ")} ${page.h1[0] ?? ""}`);
    const unpaired = new Set<string>();
    const missing = known.offered.filter((lang) => {
      if (page.versions.some((version) => version.lang === lang)) return false;
      const own = pages.filter((other) => languageOf(other) === lang);
      // A version that names this page, or that this page links to, is there: it is only not listed.
      if (own.some((other) => other.versions.some((version) => version.key === page.key))) return false;
      if (page.links.some((link) => link.internal && pathLanguage(safePath(link.url)) === lang && !isHome(safePath(link.url)))) return false;
      // Pages in that language that are nobody's version: one with a word in common may be this one's.
      const alone = addresses.filter((item) => pathLanguage(item.path) === lang && !isHome(item.path) && !paired.has(item.key)).map((item) => item.path);
      if (alone.some((path) => words.some((word) => plain(path).includes(word)))) return false;
      alone.slice(0, 8).forEach((path) => unpaired.add(path));
      return true;
    });
    if (missing.length === 0) continue;
    rows.push({ text: page.path, mono: true, ...(page.title ? { detail: page.title } : {}), note: "translation_missing", values: { languages: missing.map(ownName).join(", "), pagesWithoutPartner: [...unpaired].join(" ") } });
  }
  return rows;
}

/** Links on a translated page to another language's page, although that page was read in the reader's own language too. */
function wrongLanguageLinks(site: Site): FactRow[] {
  const { pages } = site.deep;
  const main = languageOf(pages[0]);
  const all = byKey(site.deep);
  // "es|key of the English page" -> the Spanish page that names it as its other version.
  const partner = new Map<string, PageFacts>();
  for (const page of pages) {
    const language = languageOf(page);
    if (!language || page.noindex) continue;
    for (const version of page.versions) if (version.lang !== language && version.key !== page.key) partner.set(`${language}|${version.key}`, page);
  }
  const rows: FactRow[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    const language = languageOf(page);
    if (!language || language === main || page.noindex) continue;
    for (const link of page.links) {
      if (!link.internal || !link.text || isHome(safePath(link.url)) || isLanguageName(link.text)) continue;
      // The same page in another language: a language switcher, whatever it is called.
      if (link.key === page.key || page.versions.some((version) => version.key === link.key)) continue;
      const own = partner.get(`${language}|${link.key}`);
      if (!own || own.key === page.key) continue;
      const target = all.get(link.key);
      // Both must say so: the target, when it was read, is in another language and names the same translation.
      if (target && (languageOf(target) === language || languageOf(target) === null || !target.versions.some((version) => version.key === own.key))) continue;
      const once = `${language}|${link.key}`;
      if (seen.has(once)) continue;
      seen.add(once);
      rows.push({ text: page.path, mono: true, detail: `${link.text} → ${safePath(link.url)}`, note: "translation_link", values: { language: ownName(language), page: own.path } });
    }
  }
  return rows;
}

const unfinishedTranslation: DeepRule = (site) => {
  if (site.deep.pages.length === 0) return null;
  const rows = [...missingVersions(site), ...wrongLanguageLinks(site)];
  if (rows.length === 0) return null;
  return { kind: "unfinished_translation", pageUrl: about(site), weight: 59, evidenceKey: "unfinished_translation", evidence: factsEvidence({ rows, confirm: true }) };
};

function safePath(url: string): string {
  try {
    const { pathname } = new URL(url);
    try {
      return decodeURIComponent(pathname);
    } catch {
      return pathname;
    }
  } catch {
    return url;
  }
}
function keyOf(url: string): string {
  try {
    return `${new URL(url).hostname.toLowerCase().replace(/^www\./, "")}${safePath(url).replace(/\/+$/, "") || "/"}`;
  } catch {
    return url;
  }
}

/* -------------------------------------------------------------- slow pages */

/** The same limits as the homepage's check (detect/rules.ts SLOW_LCP_MS and VERY_SLOW_LCP_MS, kept equal by a test): the main content only. */
export const SLOW_SECONDS = 4;
export const VERY_SLOW_SECONDS = 6;

const slowPages: DeepRule = (site) => {
  const slow = (site.deep.speed ?? []).filter((page): page is typeof page & { seconds: number } => page.seconds !== null && page.seconds > SLOW_SECONDS).sort((a, b) => b.seconds - a.seconds);
  if (slow.length === 0) return null;
  const titles = byKey(site.deep);
  const rows = slow.map((page): FactRow => {
    const title = titles.get(page.key)?.title;
    return { text: page.path, mono: true, ...(title ? { detail: title } : {}), note: "page_seconds", values: { seconds: Math.round(page.seconds * 10) / 10 } };
  });
  return { kind: "slow_pages", pageUrl: about(site), weight: slow[0].seconds > VERY_SLOW_SECONDS ? 73 : 67, evidenceKey: "slow_pages", evidence: factsEvidence({ rows, confirm: false }) };
};

/* ------------------------------------------------- what service pages lack */

const servicePageGaps: DeepRule = (site) => {
  const { pages, checked } = site.deep;
  if (!checked) return null;
  const withoutContact: FactRow[] = [];
  const withoutProof: FactRow[] = [];
  for (const page of gapCandidates(site.deep)) {
    const seen = checked[page.key];
    if (!seen || seen.scripted || seen.article || page.form) continue;
    // Surely a service: its address or its own description says so. Being in the menu is not enough here.
    if (!inServiceFolder(page) && !namesService(page, site.website.services) && !seen.service) continue;
    // "/services" itself only leads to them.
    if (segmentsOf(page.path).length === 1 && pages.filter((other) => parentOf(other) === segmentsOf(page.path)[0]).length >= 2) continue;
    const language = languageOf(page);
    const others = pages.filter((other) => other.key !== page.key && languageOf(other) === language);
    const noContact = !page.action && !seen.contact;
    // Only what the website has elsewhere: without any reviews or answers at all, the homepage's own checks say so.
    const noReviews = !page.reviews && !seen.reviews && others.some((other) => other.reviews);
    const noAnswers = !page.questions && !seen.questions && others.some((other) => other.questions && matters(site, other));
    if (!noContact && !(noReviews && noAnswers)) continue;
    const note = ["gap", noContact ? "contact" : "", noReviews ? "reviews" : "", noAnswers ? "questions" : ""].filter(Boolean).join("_");
    (noContact ? withoutContact : withoutProof).push({ text: page.path, mono: true, ...(page.title ? { detail: page.title } : {}), note, values: { opening: opening(seen.opening) } });
  }
  // One page without reviews and answers is no pattern; one without any way to get in touch is a lost customer.
  if (withoutContact.length === 0 && withoutProof.length < 2) return null;
  return { kind: "service_page_gaps", pageUrl: about(site), weight: withoutContact.length > 0 ? 65 : 52, evidenceKey: "service_page_gaps", evidence: factsEvidence({ rows: [...withoutContact, ...withoutProof], confirm: true }) };
};

/* ------------------------------------------------------------ first screen */

const WELCOME = /\b(welcome|benvenut[oiae]|bienvenid[oa]s?|bienvenue|willkommen|herzlich|bun venit|bine ati venit|home|homepage)\b/;

/** The homepage's first words and the words for what the business does; null when the two cannot be compared. */
function readFirstScreen(site: Site) {
  const trade = new Set([...site.website.services, site.website.industry ?? ""].flatMap(stems));
  if (!site.homepageHtml || trade.size === 0) return null;
  const screen = firstScreen(site.homepageHtml);
  const says = (text: string) => [...trade].filter((word) => plain(text).includes(word)).length;
  // The page must name the trade further down: else the profile is in another language, or the page is drawn by a script.
  if (says(screen.all) < Math.min(2, trade.size) || screen.all.split(" ").length < 80) return null;
  return { screen, says };
}

const unclearFirstScreen: DeepRule = (site) => {
  const read = readFirstScreen(site);
  if (!read) return null;
  const { screen, says } = read;
  if (says(screen.first) > 0) return null;
  const title = site.deep.pages[0]?.title ?? null;
  // A bare name or a slogan with a title that says it all is a brand's choice; a "Welcome" is not.
  if (title && says(title) > 0 && !(screen.headline && WELCOME.test(plain(screen.headline)))) return null;
  const text = screen.headline ?? title;
  if (!text) return null;
  const row: FactRow = { text, ...(screen.under ? { detail: screen.under } : {}), note: "first_screen", values: { title: title ?? "" } };
  return { kind: "unclear_first_screen", pageUrl: about(site), weight: 60, evidenceKey: "unclear_first_screen", evidence: factsEvidence({ rows: [row], confirm: true }) };
};

/** The rules of step 2: facts in, a finding or null out. No network, no database. */
export const STEP2_RULES: readonly DeepRule[] = [thinPages, unfinishedTranslation, slowPages, servicePageGaps, unclearFirstScreen];

/** Every page that needed a second look got one, and it could be read. */
const allChecked = (site: Site, candidates: PageFacts[]) => {
  const { checked, pages } = site.deep;
  return checked !== undefined && pages.length >= 3 && candidates.every((page) => checked[page.key] !== undefined && !checked[page.key].scripted);
};

/** Whether enough was read to say a kind's problem is GONE (the monthly re-check). Without an entry: three pages read. */
export const STEP2_JUDGE: Judge = {
  thin_pages: (site) => allChecked(site, thinCandidates(site.deep)),
  service_page_gaps: (site) => allChecked(site, gapCandidates(site.deep)),
  slow_pages: (site) => {
    const { speed } = site.deep;
    return speed !== undefined && speed.length >= speedCandidates(site.deep).length && speed.length > 0 && speed.every((page) => page.seconds !== null);
  },
  // The translated pages must have been read too: links on them may be what was wrong.
  unfinished_translation: (site) => {
    const known = offeredLanguages(site);
    return known !== null && known.offered.length > 0 && (site.deep.complete || known.offered.every((lang) => site.deep.pages.filter((page) => languageOf(page) === lang).length >= 10));
  },
  unclear_first_screen: (site) => readFirstScreen(site) !== null,
};

/** What the AI step must know about a kind: how to check its rows by meaning, and what to write. */
export const STEP2_NOTES: DeepNotes = {
  thin_pages: {
    check:
      "Each row is a page with few words (values.count) while the website's comparable pages have about values.usual. values.opening is how its text begins. Keep a row only when the page is meant to sell one service, offer or place and a visitor would need more than this to decide: what is included, for whom, where, what happens next. Leave it out when the page is fine short: a gallery or a single project, a person, a contact, booking or legal page, a list that leads to other pages, a campaign page with one form, or when its address and title do not tell what it is for.",
    write: "Service, offer or place pages with too little text to convince a visitor. Say what a visitor looks for on such a page and does not find; name the pages. Do not say that more words alone are better, and promise no place in Google.",
  },
  unfinished_translation: {
    check:
      "Two kinds of rows. note translation_missing: a main page with no version in the languages named in values.languages. values.pagesWithoutPartner lists pages in those languages that belong to no other page: leave the row out when one of them could be this page under a translated address. Leave it out too when the page is of use in one language only (a local event, a post, a legal text). note translation_link: on the page in `text`, the link in `detail` (its words, then where it leads) opens a page in another language, although values.page is the same page in the reader's language. Leave it out when the link is there to change the language, or when its words say that the page is in another language.",
    write: "Visitors who read the website in another language run into pages they cannot read. Say where it happens. Both kinds of rows may be there: pages with no translation, and links that lead out of the reader's language.",
  },
  slow_pages: {
    write: "Important pages besides the homepage that take long to show on a phone, measured by Google (values.seconds: until the main content shows). Give the seconds as they are, never a score; say that a fast website shows it within 2.5 seconds only if it helps. Do not repeat what is said about the homepage.",
  },
  service_page_gaps: {
    check:
      "Each row is a page about a service. note names what was not found on it: contact = no button, form, number or chat on the page, only the website's general menu; reviews = no customer's words, although the website shows some elsewhere; questions = no answers to common questions, although other pages of the website have them. Keep a row only when the page really is about one service a customer would order there (see values.opening), and what is missing would help that customer decide. Leave out overviews, articles, projects, information pages and anything you are not sure is a service.",
    write: "Service pages where an interested visitor cannot act or is left with doubts. Name the pages and exactly what is missing on them, nothing else. Never say that the whole website has no contact, reviews or answers.",
  },
  unclear_first_screen: {
    check:
      "The row gives the homepage's headline (text), the words under it (detail) and the title in the browser (values.title). Look at both pictures. Keep the row only when a stranger who sees this first screen for five seconds could not say what the business offers. Leave it out when anything on that screen tells it: the headline, a line above or below it, the logo's words, the menu, a button, or a picture that clearly shows the product or the work; also for a well-known brand, or when a cookie notice or a loading screen hides the page.",
    write: "The first thing visitors see does not tell them what the business offers, where or for whom. Quote the headline as it is. Do not write about a missing button: that is another problem.",
  },
};
