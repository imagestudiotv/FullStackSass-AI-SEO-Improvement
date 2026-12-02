import * as cheerio from "cheerio";
import type { Element } from "domhandler";

import { BLOCK_IDS, NON_SECTION_IDS, isTldrHeading } from "@/lib/articles/article-blocks";
import { sanitizeHtml } from "@/lib/articles/sanitize";

import { BANNER_SELECTOR } from "./banner-html";

/**
 * Where the two banners (banner-html.ts) go in an article. Pure.
 *
 *   intro -> TL;DR -> contents list -> HEADER BANNER -> first section ...
 *   ... FAQ -> FOOTER BANNER -> contact card -> Sources -> Recommended
 *   -> "Powered by" (added at delivery)
 *
 * The header never comes before the article's first paragraph (its opening,
 * and what search engines read first): it goes just before the first section
 * heading when the intro has a paragraph, else after the first section's
 * first paragraph; an article with no paragraph gets no header banner.
 * The footer closes the body: after the writer's last section (the FAQ),
 * before the end blocks (lib/articles/article-blocks.ts END_BLOCK_ORDER),
 * whichever of them the article has.
 *
 * Banners already in the article are replaced, so placing twice adds nothing.
 */

const END_IDS: ReadonlySet<string> = new Set([BLOCK_IDS.contactCard, BLOCK_IDS.sources, BLOCK_IDS.recommended]);

type Api = cheerio.CheerioAPI;

function isSection($: Api, element: Element): boolean {
  if (element.name !== "h2") return false;
  const id = $(element).attr("id") ?? "";
  return !NON_SECTION_IDS.has(id) && !isTldrHeading($(element).text());
}

/** A paragraph with words: not an empty one, not the contents list's label alone. */
function isParagraph($: Api, element: Element): boolean {
  return element.name === "p" && $(element).text().trim().length > 0;
}

/** Removes every banner from an article (the HTML unchanged when it has none). */
export function removeBanners(html: string, options: { siteHosts?: ReadonlySet<string> } = {}): string {
  const $ = cheerio.load(html, null, false);
  const found = $(BANNER_SELECTOR);
  if (found.length === 0) return html;
  found.remove();
  return sanitizeHtml($.html(), { siteHosts: options.siteHosts });
}

export function placeBanners(
  html: string,
  banners: { header?: string | null; footer?: string | null } | null | undefined,
  options: { siteHosts?: ReadonlySet<string> } = {},
): string {
  const header = banners?.header?.trim() || null;
  const footer = banners?.footer?.trim() || null;
  const $ = cheerio.load(html, null, false);
  const had = $(BANNER_SELECTOR).length > 0;
  if (!header && !footer && !had) return html;
  $(BANNER_SELECTOR).remove();

  const top = $.root().children().toArray() as Element[];

  if (header) {
    const first = top.findIndex((element) => isSection($, element));
    const firstH2 = top.findIndex((element) => element.name === "h2");
    const introEnd = firstH2 === -1 ? top.length : firstH2;
    const introHasParagraph = top.slice(0, introEnd).some((element) => isParagraph($, element));
    if (first !== -1 && introHasParagraph) {
      $(top[first]).before(header);
    } else {
      // No intro paragraph: after the first paragraph of the article, wherever it is.
      const after = top.find((element, index) => index >= (first === -1 ? 0 : first) && isParagraph($, element));
      if (after) $(after).after(header);
    }
  }

  if (footer) {
    const end = top.find((element) => element.name === "h2" && END_IDS.has($(element).attr("id") ?? ""));
    if (end) $(end).before(footer);
    else $.root().append(footer);
  }

  return sanitizeHtml($.html(), { siteHosts: options.siteHosts });
}
