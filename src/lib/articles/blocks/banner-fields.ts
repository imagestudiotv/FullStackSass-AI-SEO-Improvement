import { load, type Cheerio, type CheerioAPI } from "cheerio/slim";
import type { Element } from "domhandler";

import { sanitizeHtml } from "@/lib/articles/sanitize";

import { BANNER_SELECTOR, headlineHtml } from "./banner-html";

/**
 * A banner's words, for the editor's "Edit text" (components/html-block-
 * editor.tsx): its lines (each <p> with words, in order: the headline and
 * the line, then the words of its other links: the picture's caption, the
 * second button, the telephone number) and its main button's text and link.
 * Changing them keeps every style, so the banner keeps its design; emptying a
 * line removes it, and emptying the telephone number removes its whole strip.
 * The arrows and dots, which are only seen (aria-hidden), are not words.
 * cheerio/slim, so the same code runs in the editor and in the tests.
 */

export type BannerFields = { lines: string[]; buttonText: string; buttonUrl: string };

function root(html: string) {
  const $ = load(html, null, false);
  const found = $(BANNER_SELECTOR).first();
  return found.length ? { $, banner: found as Cheerio<Element> } : null;
}

const MARK = "[aria-hidden]";

/** Words without the marks beside them. */
function wordsOf(element: Cheerio<Element>): string {
  const copy = element.clone();
  copy.find(MARK).remove();
  return copy.text().replace(/\s+/g, " ").trim();
}

/** The lines' elements, in the order they are shown to the person. */
function lineElements($: CheerioAPI, banner: Cheerio<Element>): Element[] {
  return [...(banner.find("p").toArray() as Element[]), ...(banner.find("a[href]").toArray().slice(1) as Element[])].filter((element) => wordsOf($(element)) !== "");
}

/** Other words in the same element: its marks, and the line under a headline's end, stay. */
function setWords($: CheerioAPI, element: Element, text: string): void {
  const el = $(element);
  const underline = el.children("span").not(MARK).filter((_, span) => /border-bottom:/.test($(span).attr("style") ?? "")).first().attr("style");
  if (underline) {
    el.html(headlineHtml(text, underline));
    return;
  }
  const marks = el.children(MARK).toArray() as Element[];
  const before = marks.filter((mark) => element.children[0] === mark);
  const after = marks.filter((mark) => element.children[0] !== mark);
  el.text(after.length > 0 ? `${text} ` : text);
  el.prepend(before);
  el.append(after);
}

/** A tel: address for a written number; null when it is not one. */
function telAddress(text: string): string | null {
  const digits = text.replace(/\D/g, "");
  return /^[+\d\s().\-/]+$/.test(text) && digits.length >= 6 && digits.length <= 16 ? `tel:${text.trim().startsWith("+") ? "+" : ""}${digits}` : null;
}

/** Whether a designed block's HTML is one of the article banners. */
export function isBannerHtml(html: string): boolean {
  return root(html) !== null;
}

export function bannerFields(html: string): BannerFields | null {
  const found = root(html);
  if (!found) return null;
  const { $, banner } = found;
  const link = banner.find("a[href]").first() as Cheerio<Element>;
  return {
    lines: lineElements($, banner).map((element) => wordsOf($(element))),
    buttonText: wordsOf(link),
    buttonUrl: link.attr("href") ?? "",
  };
}

const webAddress = (value: string) => {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
};

/** The banner with these words, sanitized; null when it is not a banner. A link that is not http(s) is left as it was. */
export function withBannerFields(html: string, fields: BannerFields, options: { siteHosts?: ReadonlySet<string> } = {}): string | null {
  const found = root(html);
  if (!found) return null;
  const { $, banner } = found;
  const link = banner.find("a[href]").first() as Cheerio<Element>;
  const clean = (value: string | undefined) => (value ?? "").replace(/\s+/g, " ").trim();
  lineElements($, banner).forEach((element, index) => {
    const text = clean(fields.lines[index]);
    const el = $(element);
    const phone = /^tel:/i.test(el.attr("href") ?? "");
    if (text === wordsOf(el)) return;
    if (phone && text) {
      const href = telAddress(text);
      if (!href) return;
      el.attr("href", href);
    }
    if (text) setWords($, element, text);
    // Without its number the contact strip says nothing: the box it stands in goes with it.
    else if (phone) el.parentsUntil(banner).last().remove();
    else el.remove();
  });
  const buttonText = clean(fields.buttonText);
  if (buttonText && link.length > 0 && buttonText !== wordsOf(link)) setWords($, link[0], buttonText);
  const url = webAddress(fields.buttonUrl);
  if (url) link.attr("href", url);
  return sanitizeHtml($.html(banner), { siteHosts: options.siteHosts });
}
