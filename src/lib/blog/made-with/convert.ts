import "server-only";

import * as cheerio from "cheerio";

import { BLOCK_IDS } from "@/lib/articles/article-blocks";
import { BANNER_SELECTOR } from "@/lib/articles/blocks/banner-html";
import { isCreditLine } from "@/lib/articles/delivery";
import { sanitizeHtml } from "@/lib/articles/sanitize";
import { applyTableOfContents } from "@/lib/articles/toc";
import { blogLocale, isBlogLocale } from "@/lib/blog/locale";
import type { BlogSource } from "@/lib/blog/shared";
import { blogSiteHosts } from "@/lib/blog/site-hosts";
import { TLDR_LIMITS, tldrPoints } from "@/lib/blog/tldr";
import type { Locale } from "@/lib/i18n/config";

/**
 * An article RepGet wrote for its own website, as a blog post. The blog's page
 * (components/blog-article.tsx) draws some things itself, so the article's own
 * are taken out or moved to the post's fields:
 *
 *  - the contents list: the page draws one; the headings keep their ids, so
 *    links to a section still work;
 *  - the header and footer banners: they would advertise RepGet to its own
 *    readers;
 *  - the contact card and the "Powered by RepGet" line: the page has a
 *    contact box of its own;
 *  - the TL;DR and the Sources list: the post's fields, shown in the page's
 *    boxes. A TL;DR the field cannot hold whole stays in the text.
 *
 * Everything else - pictures, the graphic, the map, tables, the FAQ, the
 * Recommended list, every link - stays as the customer's reader would see it.
 *
 * Pure: nothing is stored and no picture is copied (post.ts does that).
 */
export type OwnArticlePost = { bodyHtml: string; tldr: string[]; sources: BlogSource[] };

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

export function articleAsPost(html: string): OwnArticlePost {
  const siteHosts = blogSiteHosts();
  const $ = cheerio.load(applyTableOfContents(html, { enabled: false, siteHosts }), null, false);

  $(BANNER_SELECTOR).remove();
  $('[data-repget-block="contact"]').remove();
  $(`#${BLOCK_IDS.contactCard}`).remove();
  for (const line of $("p").toArray()) if (isCreditLine($(line).text())) $(line).remove();

  let tldr: string[] = [];
  const tldrHeading = $(`h2#${BLOCK_IDS.tldr}`).first();
  const tldrList = tldrHeading.next();
  if (tldrHeading.length && tldrList.is("ul, ol") && tldrList.find("a[href]").length === 0) {
    const points = tldrPoints(tldrList.children("li").toArray().map((item) => clean($(item).text())));
    if (points.length > 0 && points.length <= TLDR_LIMITS.points && points.every((point) => point.length <= TLDR_LIMITS.point)) {
      tldr = points;
      tldrList.remove();
      tldrHeading.remove();
    }
  }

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

  return { bodyHtml: sanitizeHtml($.html().trim(), { siteHosts, followAllLinks: true }), tldr, sources };
}

/** The meta description, or the article's first paragraph with words, cut at a word. */
export function postDescription(metaDescription: string | null, bodyHtml: string): string {
  const meta = clean(metaDescription ?? "");
  if (meta) return meta;
  const $ = cheerio.load(bodyHtml, null, false);
  const first = clean($("p").toArray().map((p) => clean($(p).text())).find(Boolean) ?? $.root().text());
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
