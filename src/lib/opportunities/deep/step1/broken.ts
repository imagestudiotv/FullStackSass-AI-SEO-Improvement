import { factsEvidence, type DeepRule, type Judge } from "../evidence";
import { pageKey } from "../page";
import type { FactRow } from "../types";
import type { BrokenLink } from "./links";
import { shownAddress } from "./pages";

/** The addresses the basic check "broken pages" shows already (detect/rules.ts brokenPagesRule). */
function shownAsBrokenPages(pages: readonly { url: string; statusCode: number | null }[]): Set<string> {
  return new Set(pages.filter(({ statusCode: status }) => status !== null && (status === 404 || status === 410 || (status >= 500 && status !== 503))).map((page) => pageKey(page.url)));
}

/** In the menu of so many pages: a menu that repeats, not a list in one page's text. */
const MENU_PAGES = 3;
const strength = (link: BrokenLink, homeKey: string) => (link.holders.some((holder) => holder.key === homeKey) ? 2 : link.holders.filter((holder) => holder.place === "menu").length >= MENU_PAGES ? 1 : 0);

/**
 * Links that lead to an error page, with the page that holds them. Measured:
 * twice "gone", a pause apart (collect.ts). An address that the basic check
 * already shows as a broken page is left to it: the same problem twice would
 * read as two.
 */
export const brokenLinks: DeepRule = ({ pages, deep }) => {
  const shown = shownAsBrokenPages(pages);
  const homeKey = deep.pages[0].key;
  const broken = (deep.links?.broken ?? []).filter((link) => !shown.has(link.key) && link.holders.length > 0);
  if (broken.length === 0) return null;

  // The page with the most of the worst ones is what the problem is called after: one more broken link elsewhere is the same problem.
  const strongest = Math.max(...broken.map((link) => strength(link, homeKey)));
  const perPage = new Map<string, number>();
  for (const link of broken.filter((item) => strength(item, homeKey) === strongest)) for (const { key } of link.holders) perPage.set(key, (perPage.get(key) ?? 0) + 1);
  const [worst] = [...perPage].sort((a, b) => b[1] - a[1] || Number(b[0] === homeKey) - Number(a[0] === homeKey) || a[0].length - b[0].length || a[0].localeCompare(b[0]))[0];
  const pageUrl = broken.flatMap((link) => link.holders).find((holder) => holder.key === worst)?.url ?? deep.pages[0].url;

  const rows = [...broken]
    .sort((a, b) => strength(b, homeKey) - strength(a, homeKey) || b.holders.length - a.holders.length || a.key.localeCompare(b.key))
    .map((link): FactRow => {
      // The page most people see first, then the one that has the most of them.
      const holder = link.holders.find((item) => item.key === homeKey) ?? link.holders.find((item) => item.key === worst) ?? link.holders[0];
      const more = link.holders.length - 1;
      return { text: holder.text, note: more > 0 ? "broken_link_more" : "broken_link", values: { page: shownAddress(holder.url), target: shownAddress(link.url), ...(more > 0 ? { count: more } : {}) } };
    });
  return {
    kind: "broken_links",
    pageUrl,
    // On the homepage or in a menu every visitor meets it. Deeper in, only some do.
    weight: strongest > 0 ? 82 : Math.min(76, 66 + broken.length * 2),
    evidenceKey: `broken_links:${worst}`,
    evidence: { ...factsEvidence({ rows, confirm: false }) },
  };
};

/** Gone: the links were all looked at and none is broken, one left to "broken pages" included. */
export const judgeBroken: NonNullable<Judge[string]> = ({ deep }) => Boolean(deep.links?.finished) && deep.links?.broken.length === 0 && deep.pages.length >= 3;
