import { BLOCK_IDS, NON_SECTION_IDS } from "@/lib/articles/article-blocks";
import { sanitizeHtml } from "@/lib/articles/sanitize";

import { blockPalette, blockWords, escapeHtml, httpUrl, type BlockPalette } from "./look";

/**
 * The map card, the contact card and the graphic's figure, as HTML
 * (Daniel's benchmark article, review-reports/2026-11-30/reference-article:
 * g2-map.png, s3-faq.png, g1-rates-graphic.png).
 *
 * Pure: data in, HTML out. Self-contained, with inline styles, because
 * WordPress themes vary and nothing is added to the customer's stylesheet;
 * every text is escaped, every address is http(s), mailto: or tel:, and the
 * result is passed through the article sanitizer, which keeps exactly these
 * blocks (lib/articles/sanitize.ts, BLOCK_STYLES) - so what is stored is
 * what an editor save would keep.
 *
 * No headings inside the cards: a card's title is a styled paragraph, so the
 * contents list, the heading counts and the picture placement never take the
 * map card for a section of the article. The contact card is an end block
 * like part D's Sources and Recommended: it STARTS with its own heading,
 * <h2 id="article-contact">, then the card.
 *
 * Each block's root carries data-repget-block ("graphic", "map", "contact"),
 * which is how the sanitizer recognises it, and the graphic and the map card
 * a stable id (article-graphic, article-map), so a rerun finds and replaces
 * them.
 */

export type BlockBrand = {
  /** The business's name as the cards print it. */
  name: string;
  /** websites.brand_color, any form; null for the neutral look. */
  color: string | null;
};

/** A static map picture, from a provider whose terms allow showing it this way. None is configured yet. */
export type MapImage = { url: string; width: number; height: number; attribution: string };

export type MapCard = {
  brand: BlockBrand;
  language: string | null;
  /** Written for the article, in its language; the fallback when null. */
  heading: string | null;
  line: string | null;
  address: string;
  image?: MapImage | null;
};

export type ContactCard = {
  brand: BlockBrand;
  language: string | null;
  heading: string | null;
  line: string | null;
  email: string | null;
  phone: string | null;
};

export type GraphicFigure = { url: string; alt: string; width: number; height: number };

/** Google Maps directions to an address: a Maps URL, which needs no key and no account (developers.google.com/maps/documentation/urls). */
export function directionsUrl(name: string, address: string): string {
  const destination = address.toLowerCase().includes(name.toLowerCase()) ? address : `${name}, ${address}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination.slice(0, 400))}`;
}

const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/;

/** A tel: address from a written number: its digits, and a leading + when it has one; null when too short or too long. */
export function telHref(phone: string): string | null {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length < 6 || digits.length > 16) return null;
  return `tel:${phone.trim().startsWith("+") ? "+" : ""}${digits}`;
}

function tag(name: string, look: BlockPalette): string {
  return `<p style="margin:0 0 14px"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background-color:${look.accent};color:${look.onAccent};font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase">${escapeHtml(name)}</span></p>`;
}

function title(text: string, look: BlockPalette): string {
  return `<p style="margin:0 0 10px;color:${look.ink};font-size:24px;font-weight:700;line-height:1.25">${escapeHtml(text)}</p>`;
}

function rule(look: BlockPalette): string {
  return `<span style="display:block;width:56px;height:4px;margin:0 0 14px;border-radius:2px;background-color:${look.accent}"></span>`;
}

const clean = (text: string | null | undefined, max: number) => {
  const value = (text ?? "").replace(/\s+/g, " ").trim();
  return value ? value.slice(0, max) : null;
};

/** The map card; null without an address. */
export function mapCardHtml(card: MapCard): string | null {
  const address = clean(card.address, 300);
  const name = clean(card.brand.name, 120);
  if (!address || !name) return null;
  const look = blockPalette(card.brand.color);
  const words = blockWords(card.language);
  const image = card.image && httpUrl(card.image.url) && /^https:/i.test(card.image.url) ? card.image : null;
  const parts = [
    `<div id="article-map" data-repget-block="map" style="margin:32px 0;border:1px solid ${look.line};border-radius:16px;overflow:hidden;background-color:#ffffff;color:${look.ink}">`,
    image
      ? `<img src="${escapeHtml(httpUrl(image.url)!)}" alt="${escapeHtml(words.mapAlt(name))}" width="${Math.round(image.width)}" height="${Math.round(image.height)}" loading="lazy" decoding="async" style="display:block;width:100%;height:auto">`
      : "",
    `<div style="padding:24px">`,
    tag(name, look),
    title(clean(card.heading, 90) ?? words.mapHeading(name), look),
    rule(look),
    `<p style="margin:0 0 18px;color:${look.muted};line-height:1.6">${escapeHtml(clean(card.line, 240) ?? words.mapLine)}</p>`,
    `<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between">`,
    `<div style="flex:1 1 240px">`,
    `<p style="margin:0;color:${look.ink};font-weight:700">${escapeHtml(name)}</p>`,
    `<p style="margin:0;color:${look.muted};font-size:14px">${escapeHtml(address)}</p>`,
    `</div>`,
    `<a href="${escapeHtml(directionsUrl(name, address))}" target="_blank" rel="noopener nofollow" style="display:inline-block;padding:12px 20px;border-radius:10px;background-color:${look.accent};color:${look.onAccent};font-weight:700;text-decoration:none">${escapeHtml(words.getDirections)}</a>`,
    `</div>`,
    image ? `<p style="margin:14px 0 0;color:${look.muted};font-size:12px">${escapeHtml(clean(image.attribution, 160) ?? "")}</p>` : "",
    `</div>`,
    `</div>`,
  ];
  return sanitizeHtml(parts.join(""));
}

/** The contact card; null without an email address or a telephone number. */
export function contactCardHtml(card: ContactCard): string | null {
  const name = clean(card.brand.name, 120);
  const email = clean(card.email, 320);
  const validEmail = email && EMAIL.test(email) ? email : null;
  const phone = clean(card.phone, 40);
  const tel = phone ? telHref(phone) : null;
  if (!name || (!validEmail && !tel)) return null;
  const look = blockPalette(card.brand.color);
  const words = blockWords(card.language);
  const label = (text: string) =>
    `<p style="margin:14px 0 2px;color:${look.muted};font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase">${escapeHtml(text)}</p>`;
  const link = (href: string, text: string) =>
    `<p style="margin:0;font-size:16px;font-weight:700;overflow-wrap:anywhere"><a href="${escapeHtml(href)}" style="color:${look.ink};text-decoration:none">${escapeHtml(text)}</a></p>`;
  const parts = [
    `<h2 id="article-contact">${escapeHtml(clean(card.heading, 90) ?? words.contactHeading(name))}</h2>`,
    `<div data-repget-block="contact" style="margin:16px 0 32px;padding:16px;border-radius:20px;background-color:${look.tint};color:${look.ink}">`,
    `<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:stretch">`,
    `<div style="flex:1 1 260px;padding:24px;border-radius:14px;background-color:#ffffff">`,
    tag(name, look),
    `<p style="margin:0;color:${look.muted};line-height:1.6">${escapeHtml(clean(card.line, 240) ?? words.contactLine)}</p>`,
    `</div>`,
    `<div style="flex:1 1 260px;padding:24px;border-radius:14px;background-color:#ffffff">`,
    `<p style="margin:0;color:${look.ink};font-weight:700"><span style="display:inline-block;width:32px;height:32px;margin:0 10px 0 0;border-radius:8px;background-color:${look.accent};color:${look.onAccent};font-weight:700;line-height:32px;text-align:center;vertical-align:middle">${escapeHtml([...name][0].toUpperCase())}</span>${escapeHtml(name)}</p>`,
    validEmail ? `${label(words.email)}${link(`mailto:${validEmail}`, validEmail)}` : "",
    tel && phone ? `${label(words.phone)}${link(tel, phone)}` : "",
    `</div>`,
    `</div>`,
    `</div>`,
  ];
  return sanitizeHtml(parts.join(""));
}

/** The branded graphic as a figure: a stored picture, sized, with its alt text. */
export function graphicFigureHtml(figure: GraphicFigure): string | null {
  if (!/^https:\/\//i.test(figure.url) || !httpUrl(figure.url)) return null;
  return sanitizeHtml(
    `<figure id="article-graphic" data-repget-block="graphic" style="margin:32px 0"><img src="${escapeHtml(httpUrl(figure.url)!)}" alt="${escapeHtml(figure.alt.slice(0, 300))}" width="${Math.round(figure.width)}" height="${Math.round(figure.height)}" loading="lazy" decoding="async"></figure>`,
  );
}

/*
  Where the blocks go in the article.

  Order at the end of an article (the agreed order, with part D's blocks):
  FAQ -> contact card -> Sources -> Recommended -> "Powered by" (added at
  delivery, lib/articles/delivery.ts). The contact card is placed on the
  body as written - its FAQ is the last <h2> - so it closes the article;
  Sources and Recommended are appended after it, after any
  [data-repget-block="contact"].

  The graphic and the map card go at the END of the section chosen for them
  (before the next <h2>): the section's own pictures sit after its first
  paragraph (lib/articles/body-images.ts), so the two never pile up. A
  block with no section, or one pointing at the first section or the FAQ,
  goes just before the FAQ - or at the end without one.
*/
export type VisualBlocks = {
  graphic?: { html: string; h2: number | null } | null;
  map?: { html: string; h2: number | null } | null;
  contact?: string | null;
};

/** The end blocks' headings (lib/articles/article-blocks.ts): contact card, Sources, Recommended. */
const END_BLOCK_IDS: ReadonlySet<string> = new Set([BLOCK_IDS.contactCard, BLOCK_IDS.sources, BLOCK_IDS.recommended]);

/**
 * Where each section <h2> starts, and where the end blocks start: the TL;DR
 * is not a section, and nothing goes among or after the end blocks.
 */
function headingStarts(html: string): { starts: number[]; endStart: number } {
  const starts: number[] = [];
  let endStart = html.length;
  for (const match of html.matchAll(/<h2\b[^>]*>/gi)) {
    const id = /\bid\s*=\s*["']([^"']+)["']/i.exec(match[0])?.[1] ?? "";
    if (END_BLOCK_IDS.has(id)) {
      endStart = Math.min(endStart, match.index);
      continue;
    }
    if (NON_SECTION_IDS.has(id) || match.index > endStart) continue;
    starts.push(match.index);
  }
  return { starts, endStart };
}

export function placeVisualBlocks(html: string, blocks: VisualBlocks, options: { faq: boolean }): string {
  const { starts, endStart } = headingStarts(html);
  const faqAt = options.faq && starts.length > 1 ? starts.length - 1 : null;
  // A usable section: not the first (the cover is above it), not the FAQ.
  const usable = (h2: number | null | undefined): h2 is number =>
    typeof h2 === "number" && Number.isInteger(h2) && h2 >= 1 && h2 < starts.length && h2 !== faqAt;
  const sectionEnd = (h2: number) => (h2 + 1 < starts.length ? starts[h2 + 1] : endStart);
  const beforeFaq = faqAt !== null ? starts[faqAt] : endStart;

  const inserts: { at: number; html: string; order: number }[] = [];
  if (blocks.graphic?.html) {
    inserts.push({ at: usable(blocks.graphic.h2) ? sectionEnd(blocks.graphic.h2) : beforeFaq, html: blocks.graphic.html, order: 0 });
  }
  if (blocks.map?.html) {
    inserts.push({ at: usable(blocks.map.h2) ? sectionEnd(blocks.map.h2) : beforeFaq, html: blocks.map.html, order: 1 });
  }
  // After the FAQ, before Sources and Recommended (END_BLOCK_ORDER in lib/articles/article-blocks.ts).
  if (blocks.contact) inserts.push({ at: endStart, html: blocks.contact, order: 2 });

  let out = html;
  // From the end, so earlier positions stay valid; at one position, graphic before map before contact.
  for (const insert of inserts.sort((a, b) => b.at - a.at || b.order - a.order)) {
    out = out.slice(0, insert.at) + insert.html + out.slice(insert.at);
  }
  return out;
}
