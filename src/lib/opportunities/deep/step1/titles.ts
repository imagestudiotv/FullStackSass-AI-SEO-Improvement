import { factsEvidence, type DeepRule } from "../evidence";
import type { FactRow, PageFacts } from "../types";
import { aboutTheBusiness, brandParts, HOME_WORDS, isHomepage, languageOf, shownAddress, titleSays, uncountable, withoutTranslations } from "./pages";

/** Fewer words than this on a page: a shell a script fills in, whose title and description it may also set. */
const MIN_WORDS = 50;
/** A title of one or two real words is asked about; three or more say enough. */
const GENERAL_WORDS = 2;
/** With nothing but missing descriptions: from here it is a habit, not a forgotten page. */
const MIN_WITHOUT_DESCRIPTION = 3;

const same = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** The pages that share a text, per page: never across languages, nor one page under two addresses. */
function sharing(pages: readonly PageFacts[], home: PageFacts, text: (page: PageFacts) => string | null): Map<PageFacts, PageFacts[]> {
  const groups = new Map<string, PageFacts[]>();
  for (const page of pages) {
    const value = text(page);
    if (!value) continue;
    const key = `${languageOf(page, home)}|${same(value)}`;
    groups.set(key, [...(groups.get(key) ?? []), page]);
  }
  const shared = new Map<PageFacts, PageFacts[]>();
  for (const group of groups.values()) {
    for (const page of group) {
      const others = group.filter((other) => other !== page && other.text !== page.text && !page.versions.some((version) => version.key === other.key) && !other.versions.some((version) => version.key === page.key));
      if (others.length > 0) shared.set(page, others);
    }
  }
  return shared;
}

/** "The same as on /reel/ (and 3 more)". */
const others = (note: string, pages: PageFacts[]): Pick<FactRow, "note" | "values"> => (pages.length === 1 ? { note, values: { page: shownAddress(pages[0].url) } } : { note: `${note}_more`, values: { page: shownAddress(pages[0].url), count: pages.length - 1 } });

/**
 * How the pages look in Google. Counted words find the titles that may be too
 * general, so the AI step reads every row; the same title, the same
 * description and no description are facts, and only whether the page matters
 * is asked about them.
 */
export const weakTitles: DeepRule = ({ homepageUrl, deep }) => {
  const home = deep.pages[0];
  const brands = brandParts(deep.pages);
  const filled = deep.pages.filter((page) => !page.noindex && page.words >= MIN_WORDS);
  const matter = filled.filter((page) => aboutTheBusiness(page, deep.pages));
  const sameTitle = sharing(matter, home, (page) => page.title);
  const sameDescription = sharing(matter, home, (page) => page.description);

  const all: { page: PageFacts; rank: number; own: boolean; row: FactRow }[] = [];
  const add = (page: PageFacts, rank: number, fact: Pick<FactRow, "note" | "values">) =>
    all.push({ page, rank, own: languageOf(page, home) === languageOf(home, home), row: { text: page.title ?? page.path, url: page.url, ...(page.description ? { detail: page.description } : {}), ...fact } });

  for (const page of filled) {
    if (!isHomepage(page, deep.pages) || !page.title) continue;
    const name = page.title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const says = titleSays(page.title, brands).join(" ");
    // "Home", "Home | Rossi": nothing about the business. A bare name may well say it ("Rossi Plumbing"): left alone.
    if (HOME_WORDS.test(name) || (says !== "" && HOME_WORDS.test(says))) add(page, 0, { note: "title_home" });
  }
  for (const page of matter) {
    if (!page.title) continue;
    const titles = sameTitle.get(page);
    const descriptions = sameDescription.get(page);
    const general = !uncountable(page.title) && titleSays(page.title, brands).length <= GENERAL_WORDS;
    if (titles) add(page, 2, others("title_same", titles));
    else if (general) add(page, 1, descriptions ? others("title_general_description_same", descriptions) : { note: page.description ? "title_general" : "title_general_no_description" });
    else if (descriptions) add(page, 3, others("description_same", descriptions));
    else if (!page.description) add(page, 4, { note: "description_none" });
  }
  const own = all.filter((row) => row.own);
  const rows = withoutTranslations([...own, ...all.filter((row) => !row.own)]);
  if (rows.length < 2) return null;
  if (rows.every(({ rank }) => rank === 4) && rows.length < MIN_WITHOUT_DESCRIPTION) return null;
  rows.sort((a, b) => a.rank - b.rank || Number(b.own) - Number(a.own));
  return {
    kind: "weak_titles",
    // Always the homepage, and the same key: one more plain title is not a new problem.
    pageUrl: homepageUrl,
    weight: rows[0].rank === 0 ? 57 : rows[0].rank === 4 ? 46 : 53,
    evidenceKey: "weak_titles",
    evidence: { ...factsEvidence({ style: "google", confirm: true, rows: rows.map(({ row }) => row) }) },
  };
};
