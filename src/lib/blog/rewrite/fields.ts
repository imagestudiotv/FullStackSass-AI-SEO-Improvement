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

const escapeAttribute = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * A picture address the blog can show: http(s), protocol-relative, or a path
 * on the blog's own site (relative). The sanitiser keeps exactly these on an
 * <img> (lib/articles/sanitize.ts); anything else (data:, javascript:, empty)
 * cannot be carried.
 */
export function carriablePicture(src: string): boolean {
  const value = src.trim();
  if (!value) return false;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)?.[1]?.toLowerCase();
  return scheme === undefined || scheme === "http" || scheme === "https";
}

export type KeptPictures = {
  html: string;
  /** The addresses put into the new text (or already in it). */
  carried: string[];
  /** The post's pictures that could not be carried (their address, or their alt text when they have none): the rewrite is then never applied by itself. */
  missing: string[];
};

/**
 * The post's pictures, ALL of them, carried into the new text: the new writer
 * writes no <img> (pictures are made separately), and a rewrite makes none.
 * Each keeps its address, alt text, title, size and the link around it; they
 * are spread through the article in their old order, at the end of a section
 * (never the last: it is where RepGet can help), or at the end when the new
 * text has no sections. Pictures already in the new text stay as they are.
 */
export function keepPictures(oldHtml: string, newHtml: string): KeptPictures {
  const $old = cheerio.load(oldHtml, null, false);
  const $ = cheerio.load(newHtml, null, false);
  const present = new Set($("img").toArray().map((el) => ($(el).attr("src") ?? "").trim()));
  const carried: string[] = [];
  const missing: string[] = [];
  const tags: string[] = [];
  for (const el of $old("img").toArray()) {
    const src = ($old(el).attr("src") ?? "").trim();
    if (!carriablePicture(src)) {
      missing.push(src && !src.startsWith("data:") ? src : $old(el).attr("alt") || "a picture without an address");
      continue;
    }
    carried.push(src);
    if (present.has(src)) continue;
    present.add(src);
    const attributes = ["alt", "title", "width", "height"]
      .map((name) => {
        const value = $old(el).attr(name);
        if (value === undefined) return "";
        if ((name === "width" || name === "height") && !/^\d+$/.test(value)) return "";
        return ` ${name}="${escapeAttribute(value)}"`;
      })
      .join("");
    const img = `<img src="${escapeAttribute(src)}"${attributes} />`;
    // A picture that was a link stays one.
    const link = $old(el).parent("a");
    const href = link.length ? link.attr("href") : undefined;
    tags.push(href ? `<a href="${escapeAttribute(href)}">${img}</a>` : img);
  }
  if (tags.length === 0) return { html: newHtml, carried, missing };
  const h2s = $("h2").toArray();
  if (h2s.length === 0) {
    $.root().append(tags.join(""));
    return { html: $.html(), carried, missing };
  }
  const usable = Math.max(1, h2s.length - 1);
  tags.forEach((tag, index) => {
    const section = Math.min(usable - 1, Math.floor(((index + 1) * usable) / (tags.length + 1)));
    const heading = h2s[section];
    const rest = $(heading).nextUntil("h2");
    if (rest.length) rest.last().after(tag);
    else $(heading).after(tag);
  });
  return { html: $.html(), carried, missing };
}

/** The carried pictures the cleaned text no longer has (the sanitiser removed them): missing too. */
export function picturesLost(cleanedHtml: string, carried: string[]): string[] {
  const $ = cheerio.load(cleanedHtml, null, false);
  const kept = new Set($("img").toArray().map((el) => ($(el).attr("src") ?? "").trim()));
  return carried.filter((src) => !kept.has(src));
}
