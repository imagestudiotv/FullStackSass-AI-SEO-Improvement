import * as cheerio from "cheerio";

import { repairSectionLinks } from "@/lib/articles/toc";
import { sanitizeHtml } from "@/lib/articles/sanitize";
import { comparableLinkUrl, followedRel } from "@/lib/backlinks/follow";
import { HTML_BLOCK_SELECTOR } from "@/lib/articles/html-block";
import { BANNER_SELECTOR } from "@/lib/articles/blocks/banner-html";
import { siteUrl } from "@/lib/site-url";

/**
 * The last step before an article leaves RepGet - the WordPress plugin's
 * pull and every direct CMS publish call this on the exact HTML they send.
 * It changes what is SENT, never what is stored, so it cannot disturb an
 * approval (lib/articles/review.ts) and running it twice changes nothing.
 *
 *  - "This article was powered by RepGet": when the website's setting is on,
 *    one small credit line at the end, linking to RepGet's public site. It
 *    is a full sentence on purpose: the shorter "Powered by RepGet" (17
 *    characters) was dropped by themes and reader scripts that skip short
 *    paragraphs as UI labels - imagestudio.com's story panel skips anything
 *    under 24 characters. Added here,
 *    deterministically - never left to the writer - and exactly once: any
 *    credit line already in the article (from an earlier version, a paste,
 *    a retry) is removed first, by its text rather than its URL, so a change
 *    of domain cannot leave two. Off means none, including one pasted in.
 *    It is an ordinary external link: the internal-link checks leave it
 *    alone, and it is not a network placement and earns no credits.
 *  - Section links: any "#section" link whose heading lost its id in editing
 *    is re-pointed (lib/articles/toc.ts).
 *  - Images: sized to the article column on any theme, with an inline
 *    max-width on each image - nothing is added to the customer's theme.
 *    Each decodes off the main thread (decoding="async") and loads only as
 *    the reader nears it (loading="lazy") - except the first, which loads at
 *    once: it is the one most likely to be on screen when the page opens,
 *    and lazy-loading that picture delays the page's main paint, which
 *    PageSpeed reports (client's launch review, 2026-10-03). WordPress makes
 *    the same exception for a post's first image. The width and height the
 *    editor recorded travel with each image, so its space is held while it
 *    loads.
 *  - Network backlinks: sent FOLLOWED. The editor marks every link to
 *    another site nofollow (lib/articles/sanitize.ts), which is right for
 *    citations and wrong for a placement - a nofollow backlink passes no SEO
 *    value, which is what the beneficiary is paying credits for (client,
 *    2026-10-01). Only the article's recorded placements lose it; every
 *    other external link keeps nofollow. Done here and not in storage so an
 *    editor save, which re-sanitises, cannot put it back before sending.
 *  - Tables (the comparison table, Article Settings): each goes out inside
 *    WordPress's own table block wrapper, <figure class="wp-block-table">,
 *    so the customer's theme styles it as it styles its own tables; and a
 *    cell holding one paragraph loses the <p> the editor puts in every cell,
 *    which themes space out like body text and which made rows very tall.
 */

/**
 * The credit line in the article's language (2026-12-02): the words around
 * the link, which is always the same <a>RepGet</a>. Article languages, not
 * the app's: an article can be in Romanian, Portuguese, Dutch or Polish.
 * Every sentence is at least 24 characters, for the reason above. English
 * for any other language.
 */
const CREDIT_WORDS: Readonly<Record<string, { before: string; after: string }>> = {
  en: { before: "This article was powered by ", after: "" },
  es: { before: "Este artículo fue creado con ", after: "" },
  fr: { before: "Cet article a été créé avec ", after: "" },
  it: { before: "Questo articolo è stato creato con ", after: "" },
  de: { before: "Dieser Artikel wurde mit ", after: " erstellt" },
  ro: { before: "Acest articol a fost creat cu ", after: "" },
  pt: { before: "Este artigo foi criado com ", after: "" },
  nl: { before: "Dit artikel is gemaakt met ", after: "" },
  pl: { before: "Ten artykuł powstał dzięki ", after: "" },
};

const LANGUAGE_NAMES: Readonly<Record<string, string>> = {
  english: "en", spanish: "es", español: "es", french: "fr", français: "fr", italian: "it", italiano: "it",
  german: "de", deutsch: "de", romanian: "ro", română: "ro", portuguese: "pt", português: "pt",
  dutch: "nl", nederlands: "nl", polish: "pl", polski: "pl",
};

/** "it" for "Italian", "it" or "it-IT"; "en" when it is none we have words for. */
export function creditLanguage(language: string | null | undefined): string {
  const value = (language ?? "").trim().toLowerCase();
  const code = LANGUAGE_NAMES[value] ?? value.split(/[-_]/)[0];
  return Object.hasOwn(CREDIT_WORDS, code) ? code : "en";
}

const creditKey = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim().replace(/\.$/, "").toLowerCase();

/**
 * The credit line, recognised by its words (any link target, any case) - in
 * every language above, and the earlier "Powered by RepGet" - so
 * republishing an older article, or one whose language changed, replaces its
 * line instead of adding a second one.
 */
const CREDIT_TEXTS: ReadonlySet<string> = new Set([
  "powered by repget",
  ...Object.values(CREDIT_WORDS).map((words) => creditKey(`${words.before}RepGet${words.after}`)),
]);

export function isCreditLine(text: string): boolean {
  return CREDIT_TEXTS.has(creditKey(text));
}

/** The public address the credit line links to. See lib/site-url.ts. */
export function poweredByUrl(): string {
  return `${siteUrl()}/`;
}

/** The credit line in the article's language (CREDIT_WORDS; English when unknown). The link is the same in every language. */
export function poweredByHtml(language?: string | null): string {
  const words = CREDIT_WORDS[creditLanguage(language)];
  return `<p><small>${words.before}<a href="${poweredByUrl()}" target="_blank" rel="noopener nofollow">RepGet</a>${words.after}</small></p>`;
}

export type DeliveryOptions = {
  /** websites.powered_by_link. */
  poweredBy: boolean;
  /** The website's own hosts, so its links stay followed. See sanitize.ts. */
  siteHosts?: ReadonlySet<string>;
  /**
   * Target URLs of the network placements this article carries
   * (placementUrlsForArticle). Links to them go out without nofollow.
   */
  followUrls?: readonly string[];
  /**
   * The article's language, for the credit line: a translation's language
   * code, else the website's language ("Italian", "it"). English when unset.
   */
  language?: string | null;
};

export function prepareForDelivery(html: string, options: DeliveryOptions): string {
  // Older stored revisions may predate the sanitizer. Clean the exact payload
  // leaving the app before adding our own trusted delivery markup.
  const $ = cheerio.load(repairSectionLinks(sanitizeHtml(html, options), options.siteHosts), null, false);

  // Every existing credit line, wherever it is: exactly one is added back below.
  for (const block of $("p").toArray()) {
    if (isCreditLine($(block).text())) $(block).remove();
  }

  // The article's first picture loads at once; a banner's small logo (lazy) is not it.
  const first = $("img").toArray().find((image) => $(image).closest(BANNER_SELECTOR).length === 0);
  $("img").each((_, image) => {
    if (image === first) $(image).attr("loading", "eager");
    else if (!$(image).attr("loading")) $(image).attr("loading", "lazy");
    if (!$(image).attr("decoding")) $(image).attr("decoding", "async");
    // Last, so repeated delivery has stable attribute ordering too. A
    // picture in an HTML block, or a banner's logo, keeps the size its design gives it.
    if ($(image).closest(`${HTML_BLOCK_SELECTOR}, ${BANNER_SELECTOR}`).length === 0) $(image).attr("style", "max-width:100%;height:auto");
  });

  for (const cell of $("td, th").toArray()) {
    const only = $(cell).children();
    if (only.length === 1 && only.first().is("p") && $(cell).text().trim() === only.first().text().trim()) {
      $(cell).html(only.first().html() ?? "");
    }
  }
  for (const table of $("table").toArray()) {
    if (!$(table).parent().is("figure.wp-block-table")) $(table).wrap('<figure class="wp-block-table"></figure>');
  }

  const follow = new Set((options.followUrls ?? []).map(comparableLinkUrl));
  if (follow.size > 0) {
    for (const link of $("a[href]").toArray()) {
      if (!follow.has(comparableLinkUrl($(link).attr("href") ?? ""))) continue;
      const rel = followedRel($(link).attr("rel") ?? "");
      if (rel) $(link).attr("rel", rel);
      else $(link).removeAttr("rel");
    }
  }

  let out = $.html().trim();
  if (options.poweredBy) out = `${out}\n${poweredByHtml(options.language)}`;
  return out;
}
