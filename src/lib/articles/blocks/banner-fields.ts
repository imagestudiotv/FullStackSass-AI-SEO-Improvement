import { load } from "cheerio/slim";

import { sanitizeHtml } from "@/lib/articles/sanitize";

import { BANNER_SELECTOR } from "./banner-html";

/**
 * A banner's words, for the editor's "Edit text" (components/html-block-
 * editor.tsx): its lines (each <p> with words, in order: the headline and
 * the line) and its button's text and link. Changing them keeps every
 * style, so the banner keeps its design; emptying a line removes it.
 * cheerio/slim, so the same code runs in the editor and in the tests.
 */

export type BannerFields = { lines: string[]; buttonText: string; buttonUrl: string };

function root(html: string) {
  const $ = load(html, null, false);
  const found = $(BANNER_SELECTOR).first();
  return found.length ? { $, banner: found } : null;
}

/** Whether a designed block's HTML is one of the article banners. */
export function isBannerHtml(html: string): boolean {
  return root(html) !== null;
}

export function bannerFields(html: string): BannerFields | null {
  const found = root(html);
  if (!found) return null;
  const { $, banner } = found;
  const link = banner.find("a[href]").first();
  return {
    lines: banner
      .find("p")
      .toArray()
      .map((p) => $(p).text().replace(/\s+/g, " ").trim())
      .filter(Boolean),
    buttonText: link.text().replace(/\s+/g, " ").trim(),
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
  const paragraphs = banner
    .find("p")
    .toArray()
    .filter((p) => $(p).text().trim() !== "");
  paragraphs.forEach((p, index) => {
    const text = (fields.lines[index] ?? "").replace(/\s+/g, " ").trim();
    if (text) $(p).text(text);
    else $(p).remove();
  });
  const link = banner.find("a[href]").first();
  const buttonText = fields.buttonText.replace(/\s+/g, " ").trim();
  if (buttonText) link.text(buttonText);
  const url = webAddress(fields.buttonUrl);
  if (url) link.attr("href", url);
  return sanitizeHtml($.html(banner), { siteHosts: options.siteHosts });
}
