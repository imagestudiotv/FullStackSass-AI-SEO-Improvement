import * as cheerio from "cheerio";

import type { BlogFaq } from "@/lib/blog/shared";

/**
 * What a rewrite changes on a post, and what it keeps (Daniel, 2026-12-12:
 * "keeping the slug/URL, locale, publish date and translations linkage").
 *
 * CHANGED: the text - description, short answer, TL;DR, body and FAQs.
 * KEPT, untouched: the row itself (its id, so every link to it, its upvotes,
 * comments and discussion stay), its address, language, publish date,
 * category, author, title, search title and keywords, cover, business
 * fields, and its translations (they keep pointing at it; their own text is
 * not rewritten).
 *
 * The text it replaced is kept with the rewrite (blog_autopilot_runs.detail,
 * lib/blog/rewrite/store.ts), so one click puts it back. Pure.
 */

/** The fields a rewrite replaces: also what its backup holds. */
export type RewrittenText = {
  description: string;
  shortAnswer: string | null;
  tldr: string[];
  bodyHtml: string;
  faqs: BlogFaq[];
};

export const REWRITTEN_FIELDS = ["description", "shortAnswer", "tldr", "bodyHtml", "faqs"] as const satisfies readonly (keyof RewrittenText)[];

/** The most posts one batch rewrites. */
export const REWRITE_BATCH_MAX = 40;

/** What one rewrite costs at most, about: kept back from the cap before each post is started (lib/blog/rewrite/store.ts). */
export const REWRITE_ESTIMATE_USD = 0.6;

/** The cap a batch starts with unless the administrator sets another. */
export const DEFAULT_REWRITE_CAP_USD = 25;
export const MAX_REWRITE_CAP_USD = 200;

/** The text fields of a stored post, as the backup keeps them. */
export function textOf(post: RewrittenText): RewrittenText {
  return {
    description: post.description,
    shortAnswer: post.shortAnswer,
    tldr: [...post.tldr],
    bodyHtml: post.bodyHtml,
    faqs: post.faqs.map((faq) => ({ question: faq.question, answer: faq.answer })),
  };
}

/** A stored backup or rewrite, read defensively; null when it is not one. */
export function readText(value: unknown): RewrittenText | null {
  if (!value || typeof value !== "object") return null;
  const text = value as Partial<RewrittenText>;
  if (typeof text.bodyHtml !== "string" || typeof text.description !== "string") return null;
  return {
    description: text.description,
    shortAnswer: typeof text.shortAnswer === "string" ? text.shortAnswer : null,
    tldr: Array.isArray(text.tldr) ? text.tldr.filter((point): point is string => typeof point === "string") : [],
    bodyHtml: text.bodyHtml,
    faqs: Array.isArray(text.faqs)
      ? text.faqs.filter((faq): faq is BlogFaq => Boolean(faq) && typeof faq.question === "string" && typeof faq.answer === "string")
      : [],
  };
}

/** The most pictures carried over from the old text. */
const MAX_PICTURES = 3;

const escapeAttribute = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * The post's pictures, carried into the new text: the new writer writes no
 * <img> (pictures are made separately), and a rewrite makes none - it keeps
 * the ones the post has, each placed at the end of a section, spread through
 * the article. Pictures already in the new text stay as they are.
 */
export function keepPictures(oldHtml: string, newHtml: string): string {
  const $old = cheerio.load(oldHtml, null, false);
  const $ = cheerio.load(newHtml, null, false);
  const present = new Set($("img").toArray().map((el) => $(el).attr("src")));
  const pictures = $old("img")
    .toArray()
    .map((el) => ({ src: $old(el).attr("src") ?? "", alt: $old(el).attr("alt") ?? "", width: $old(el).attr("width"), height: $old(el).attr("height") }))
    .filter((picture) => /^https:\/\//i.test(picture.src) && !present.has(picture.src))
    .slice(0, MAX_PICTURES);
  const h2s = $("h2").toArray();
  if (pictures.length === 0 || h2s.length === 0) return newHtml;
  // Never in the last section: it is where RepGet can help.
  const usable = Math.max(1, h2s.length - 1);
  pictures.forEach((picture, index) => {
    const section = Math.min(usable - 1, Math.floor(((index + 1) * usable) / (pictures.length + 1)));
    const heading = h2s[section];
    const size = [picture.width && /^\d+$/.test(picture.width) ? ` width="${picture.width}"` : "", picture.height && /^\d+$/.test(picture.height) ? ` height="${picture.height}"` : ""].join("");
    const tag = `<img src="${escapeAttribute(picture.src)}" alt="${escapeAttribute(picture.alt)}"${size} />`;
    const rest = $(heading).nextUntil("h2");
    if (rest.length) rest.last().after(tag);
    else $(heading).after(tag);
  });
  return $.html();
}
