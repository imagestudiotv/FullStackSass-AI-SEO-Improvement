import "server-only";

import * as cheerio from "cheerio";

import { BLOCK_IDS, isTldrHeading } from "@/lib/articles/article-blocks";
import { isCreditLine } from "@/lib/articles/delivery";
import { sanitizeHtml } from "@/lib/articles/sanitize";
import { applyTableOfContents } from "@/lib/articles/toc";
import { blogLocale, isBlogLocale } from "@/lib/blog/locale";
import type { BlogSource } from "@/lib/blog/shared";
import { blogSiteHosts } from "@/lib/blog/site-hosts";
import { TLDR_LIMITS, tldrPoints } from "@/lib/blog/tldr";
import type { Locale } from "@/lib/i18n/config";

/**
 * An article RepGet wrote for its own website, as a blog post: the article as
 * the customer gets it (client, 18 Dec 2026: "missing Short answer, TL;DR,
 * and both header and banners"). The blog's page (components/blog-article.tsx)
 * draws some things itself, so the article's own are taken out or moved to the
 * post's fields:
 *
 *  - the contents list: the page draws one; the headings keep their ids, so
 *    links to a section still work;
 *  - the contact card and the "Powered by RepGet" line: the page has a
 *    contact box of its own;
 *  - the introduction: the post's short answer, the page's first box, as a
 *    normal post's short answer comes before its body. Plain text, so only
 *    its leading paragraphs without a link that fit the field
 *    (SHORT_ANSWER_MAX) move; the rest stays in the text, never in both;
 *  - the TL;DR (marked, or a heading isTldrHeading knows) and the Sources
 *    list: the post's fields, shown in the page's boxes. A TL;DR the field
 *    cannot hold whole stays in the text.
 *
 * Everything else - the header and footer banners (until 18 Dec 2026 taken
 * out, as an advert for RepGet to its own readers; kept on the client's
 * decision, drawn by their own inline styles, which the blog's sanitiser
 * keeps), pictures, the graphic, the map, tables, the FAQ, the Recommended
 * list, every link - stays as the customer's reader would see it.
 *
 * Pure: nothing is stored and no picture is copied (post.ts does that).
 */
export type OwnArticlePost = { bodyHtml: string; shortAnswer: string; tldr: string[]; sources: BlogSource[] };

/** The blog's limit for a short answer (lib/blog/post-fields.ts, the editor's counter). */
export const SHORT_ANSWER_MAX = 1000;

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

export function articleAsPost(html: string): OwnArticlePost {
  const siteHosts = blogSiteHosts();
  const $ = cheerio.load(applyTableOfContents(html, { enabled: false, siteHosts }), null, false);

  $('[data-repget-block="contact"]').remove();
  $(`#${BLOCK_IDS.contactCard}`).remove();
  for (const line of $("p").toArray()) if (isCreditLine($(line).text())) $(line).remove();

  let tldr: string[] = [];
  const marked = $(`h2#${BLOCK_IDS.tldr}`).first();
  const tldrHeading = marked.length ? marked : $("h2").filter((_, heading) => isTldrHeading($(heading).text())).first();
  const tldrList = tldrHeading.next();
  if (tldrHeading.length && tldrList.is("ul, ol") && tldrList.find("a[href]").length === 0) {
    const points = tldrPoints(tldrList.children("li").toArray().map((item) => clean($(item).text())));
    if (points.length > 0 && points.length <= TLDR_LIMITS.points && points.every((point) => point.length <= TLDR_LIMITS.point)) {
      tldr = points;
      tldrList.remove();
      tldrHeading.remove();
    }
  }

  /*
    The introduction: the paragraphs before the first heading. A banner or picture among them stays where it is.
    The Short answer is plain text, so a link in it would be lost: a link to RepGet's own website may go (its
    words stay), a link to any other website (a partner's) keeps its paragraph in the body.
  */
  const outsideLink = (element: ReturnType<typeof $>) =>
    element.find("a[href]").toArray().some((link) => {
      const href = ($(link).attr("href") ?? "").trim();
      if ((href.startsWith("/") && !href.startsWith("//")) || href.startsWith("#")) return false;
      return !URL.canParse(href) || !siteHosts.has(new URL(href).hostname.toLowerCase());
    });
  const introParts: string[] = [];
  for (const node of $.root().children().toArray()) {
    if (node.tagName === "h2") break;
    const element = $(node);
    if (!element.is("p")) continue;
    const text = clean(element.text());
    if (!text) continue;
    if (outsideLink(element) || [...introParts, text].join(" ").length > SHORT_ANSWER_MAX) break;
    introParts.push(text);
    element.remove();
  }
  const shortAnswer = introParts.join(" ");

  const sources: BlogSource[] = [];
  const sourcesHeading = $(`h2#${BLOCK_IDS.sources}`).first();
  const sourcesList = sourcesHeading.next();
  if (sourcesHeading.length && sourcesList.is("ul, ol")) {
    for (const link of sourcesList.find("a[href]").toArray()) {
      const url = ($(link).attr("href") ?? "").trim();
      if (/^https?:\/\//i.test(url) && URL.canParse(url)) sources.push({ label: clean($(link).text()), url });
    }
    if (sources.length > 0) {
      sourcesList.remove();
      sourcesHeading.remove();
    }
  }

  return { bodyHtml: sanitizeHtml($.html().trim(), { siteHosts, followAllLinks: true }), shortAnswer, tldr, sources };
}

/** The meta description, or the short answer (the article's introduction), or the body's first paragraph with words, cut at a word. */
export function postDescription(metaDescription: string | null, bodyHtml: string, shortAnswer = ""): string {
  const meta = clean(metaDescription ?? "");
  if (meta) return meta;
  const $ = cheerio.load(bodyHtml, null, false);
  const first = clean(shortAnswer) || clean($("p").toArray().map((p) => clean($(p).text())).find(Boolean) ?? $.root().text());
  if (first.length <= 155) return first;
  return `${first.slice(0, 154).replace(/\s+\S*$/, "")}…`;
}

const LANGUAGE_NAMES: Record<string, Locale> = { english: "en", spanish: "es", french: "fr", italian: "it", german: "de", romanian: "ro" };

/** The blog's language for an article: the translation's own code, else the website's language; English when the blog has none for it. */
export function postLocale(languageCode: string | null, websiteLanguage: string | null): Locale {
  for (const value of [languageCode, websiteLanguage]) {
    const key = (value ?? "").trim().toLowerCase();
    if (!key) continue;
    if (LANGUAGE_NAMES[key]) return LANGUAGE_NAMES[key];
    const code = key.split(/[-_]/)[0];
    if (isBlogLocale(code)) return blogLocale(code);
  }
  return "en";
}

/** The pictures of a body, in order, each once. */
export function bodyPictures(bodyHtml: string): string[] {
  const $ = cheerio.load(bodyHtml, null, false);
  return [...new Set($("img[src]").toArray().map((image) => ($(image).attr("src") ?? "").trim()).filter(Boolean))];
}

/** The body with pictures at their new addresses (old -> new). */
export function withPictures(bodyHtml: string, moved: ReadonlyMap<string, string>): string {
  if (moved.size === 0) return bodyHtml;
  const $ = cheerio.load(bodyHtml, null, false);
  for (const image of $("img[src]").toArray()) {
    const next = moved.get(($(image).attr("src") ?? "").trim());
    if (next) $(image).attr("src", next).removeAttr("srcset");
  }
  return $.html();
}
