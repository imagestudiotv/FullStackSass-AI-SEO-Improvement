import "server-only";

import * as cheerio from "cheerio";

import { MODELS } from "@/lib/ai/client";
import { cleanDashes, cleanDashesHtml, dashRuleFor, NO_DASH_RULE } from "@/lib/articles/dashes";
import { DESIGNED_BLOCK_SELECTOR, HTML_BLOCK_SELECTOR } from "@/lib/articles/html-block";
import { addUsage, askClaude, SpentError, type CallUsage } from "@/lib/blog/autopilot/model";
import { bodySlices } from "@/lib/blog/autopilot/translate";

import { addressKey, checkTranslatedBody, checkTranslatedFields, type TranslationContext, type TranslationProblem } from "./translation-check";

/**
 * One customer article in another language (client, 2026-10-20, Image
 * Studio: Italian and Spanish next to English) - the text only; saving it
 * and sending it are lib/articles/translations.ts.
 *
 * Claude Haiku 5.5 (MODELS.ARTICLE_TRANSLATION), as for RepGet's own blog:
 * the title, slug, description and cover's alt text in one call, then the
 * body in the parts it was written in (bodySlices). A part that loses or
 * changes a heading, list, table row, picture, link or heading id is refused
 * - the article would break on the site - and the whole translation with it.
 * The links stay exactly as written; the WordPress plugin points those to
 * the site's own posts at their versions in this language.
 *
 * What comes back is then compared with the original (translation-check.ts),
 * and what differs is returned with it: the caller decides what may go out.
 */

export type ArticleToTranslate = {
  title: string;
  slug: string | null;
  metaDescription: string | null;
  imageAlt: string | null;
  bodyHtml: string;
  /** Language names as articles are written in them: "English", "Italian". */
  from: string;
  to: string;
  /** The website's own hosts: its links may change form ("/x" or "https://www.site/x/") but never place. */
  siteHosts: ReadonlySet<string>;
  /** The business's name and the product names that stay as they are. */
  names?: readonly string[];
  /** The safer rules (lib/articles/article-guard.ts): what failed the comparison is asked for once more, with what was wrong. */
  repair?: boolean;
};

export type TranslatedArticle = {
  title: string;
  slug: string;
  metaDescription: string | null;
  imageAlt: string | null;
  bodyHtml: string;
  /** Where the translation and the original differ, after the repair if there was one. Empty: nothing found. */
  problems: TranslationProblem[];
  /** A part was asked for a second time. */
  repaired: boolean;
  usage: CallUsage & { calls: number };
};

/** A translation refused or failed, with what its calls cost before it stopped. */
export class TranslationError extends Error {
  constructor(message: string, readonly usage: CallUsage & { calls: number }, readonly repaired = false) {
    super(message);
    this.name = "TranslationError";
  }
}

/** A part came back with another structure, links or pictures. */
class StructureError extends Error {}

const STRING = { type: "string" };

function instructions(from: string, to: string): string {
  return [
    `You translate articles published on a business's own website from ${from} into ${to}.`,
    `Write as a native ${to} copywriter working for that business would: natural and fluent, with the same meaning, facts, tone and level of detail. Add nothing and leave nothing out.`,
    `Keep the names of people, businesses, brands and products as they are. A place keeps its name unless it has a usual ${to} one (for example "Lake Como" is "Lago di Como" in Italian).`,
    `Use the words people searching in ${to} would use for the same thing. Address the reader as the original does, in the form a ${to} business website would use for its readers.`,
    "HTML: keep every tag and attribute exactly as given, in the same order. Translate only the text between tags, the alt and title attributes of pictures, and aria-label attributes. Never change an href, src, id, class or style. Keep every heading, paragraph, list, list item, table row, picture and link: the same number, in the same places.",
    NO_DASH_RULE,
    // Where the target language's grammar needs a dash, it stays (lib/articles/dashes.ts).
    dashRuleFor(to),
  ].filter(Boolean).join("\n");
}

/** A short ASCII address from `text`: lower case, words joined by hyphens, at most 80 characters. */
export function slugFrom(text: string): string {
  const slug = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= 80) return slug;
  const cut = slug.slice(0, 81);
  const at = cut.lastIndexOf("-");
  return (at > 0 ? cut.slice(0, at) : slug.slice(0, 80)).replace(/-+$/, "");
}

const KEPT = ["h2", "h3", "h4", "p", "table", "tr", "img", "a", "ul", "ol", "li", "figure", "aside"];

/** What a translation must keep: its structure, every heading id, every picture and link. */
export function skeleton(html: string, siteHosts: ReadonlySet<string>): string {
  const $ = cheerio.load(html, null, false);
  const counts = KEPT.map((tag) => `${tag}:${$(tag).length}`).join(" ");
  const ids = $("[id]").toArray().map((el) => $(el).attr("id") ?? "").sort();
  const addresses = [
    ...$("a").toArray().map((el) => addressKey($(el).attr("href") ?? "", siteHosts)),
    ...$("img").toArray().map((el) => $(el).attr("src") ?? ""),
  ].sort();
  return [counts, ids.join(","), addresses.join("\n")].join("\n--\n");
}

/** The translation's links written exactly as the original wrote them (they may differ only in form). */
function restoreAddresses(original: string, translated: string, siteHosts: ReadonlySet<string>): string {
  const $original = cheerio.load(original, null, false);
  const written = new Map($original("a").toArray().map((el) => [addressKey($original(el).attr("href") ?? "", siteHosts), $original(el).attr("href") ?? ""]));
  const $ = cheerio.load(translated, null, false);
  let changed = false;
  for (const el of $("a").toArray()) {
    const href = $(el).attr("href") ?? "";
    const exact = written.get(addressKey(href, siteHosts));
    if (exact === undefined || exact === href) continue;
    $(el).attr("href", exact);
    changed = true;
  }
  return changed ? $.html() : translated;
}

/** Only seen, never read out (blocks/banner-html.ts). */
const MARK = '[aria-hidden="true"]';

/**
 * RepGet's own designed blocks (the banners, the map and contact cards)
 * exactly as the original drew them, with the translated words: every
 * element's tag and attributes - style, the marker, the link - are the
 * original's, only the text (and a banner's aria-label, a picture's alt) is
 * the translation's. A block whose elements came back different is put back
 * as it was, untranslated but whole: the design never breaks. The comparison
 * after it reports the words left in the first language. A banner's arrows and
 * dots (aria-hidden, only seen) are no words: one the translation lost is put
 * back where it stood.
 */
export function keepDesignedBlocks(original: string, translated: string): string {
  const $original = cheerio.load(original, null, false);
  const before = $original(DESIGNED_BLOCK_SELECTOR).toArray().filter((root) => !$original(root).is(HTML_BLOCK_SELECTOR));
  if (before.length === 0) return translated;
  const $ = cheerio.load(translated, null, false);
  const after = $(DESIGNED_BLOCK_SELECTOR).toArray().filter((root) => !$(root).is(HTML_BLOCK_SELECTOR));
  if (after.length !== before.length) return translated;
  const TRANSLATED = new Set(["alt", "title", "aria-label"]);
  before.forEach((root, index) => {
    const source = [root, ...$original(root).find("*").not(MARK).toArray()];
    const target = [after[index], ...$(after[index]).find("*").not(MARK).toArray()];
    const same = source.length === target.length && source.every((node, at) => node.tagName === target[at].tagName);
    if (!same) {
      $(after[index]).replaceWith($original.html(root));
      return;
    }
    source.forEach((node, at) => {
      const words = Object.fromEntries(Object.entries(target[at].attribs).filter(([key]) => TRANSLATED.has(key)));
      target[at].attribs = { ...node.attribs, ...Object.fromEntries(Object.entries(words).filter(([key, value]) => key in node.attribs && value.trim())) };
      const marks = $original(node).children(MARK).toArray();
      $(target[at]).children(MARK).remove();
      for (const mark of marks) {
        if (node.children[0] === mark) $(target[at]).prepend($original.html(mark));
        else $(target[at]).append($original.html(mark));
      }
    });
  });
  return $.html();
}

const wrap = (tag: string, text: string) => `<${tag}>\n${text}\n</${tag}>`;

type Fields = { title: string; slug: string; metaDescription: string | null; imageAlt: string | null };

/** What was wrong, told to the model with the same request. */
const REPAIR = (problems: string[]) =>
  ["An earlier translation of this had these mistakes. Translate it again in full and make none of them:", ...problems.slice(0, 12).map((problem) => `- ${problem}`)].join("\n");

/** Fewer certain mistakes first, then fewer doubts. */
const better = (next: TranslationProblem[], before: TranslationProblem[]) => {
  const weight = (problems: TranslationProblem[]) => problems.reduce((sum, problem) => sum + (problem.severity === "wrong" ? 1000 : 1), 0);
  return weight(next) < weight(before);
};

export async function translateArticle(article: ArticleToTranslate): Promise<TranslatedArticle> {
  const system = instructions(article.from, article.to);
  const language = { language: article.to };
  const context: TranslationContext = { from: article.from, to: article.to, siteHosts: article.siteHosts, names: article.names ?? [] };
  const usages: CallUsage[] = [];
  let repaired = false;

  const ask = async (options: Parameters<typeof askClaude>[0]) => {
    // Recorded on the customer by lib/articles/translations.ts, not as RepGet's own blog.
    const answer = await askClaude({ ...options, ownBlog: false }).catch((error: unknown) => {
      // Answered and paid for, though it could not be used.
      if (error instanceof SpentError) usages.push(error.usage);
      throw error;
    });
    usages.push(answer.usage);
    return answer.value;
  };

  const translateFields = async (mistakes: string[] = []): Promise<Fields> => {
    const value = await ask({
      system,
      cache: true,
      request: [
        wrap("title", article.title),
        article.metaDescription ? wrap("description", article.metaDescription) : "",
        article.imageAlt ? wrap("picture_alt", article.imageAlt) : "",
        "",
        `Translate the article's title, its search description (at most 160 characters) and its cover picture's alt text into ${article.to}.`,
        `Also give slug: the translated title's main words as a web address in ${article.to} - lower case, without accents, words joined by hyphens, at most 6 words.`,
        "Leave a field empty when it was not given.",
        mistakes.length > 0 ? REPAIR(mistakes) : "",
      ]
        .filter(Boolean)
        .join("\n"),
      schema: {
        type: "object",
        additionalProperties: false,
        properties: { title: STRING, slug: STRING, description: STRING, pictureAlt: STRING },
        required: ["title", "slug", "description", "pictureAlt"],
      },
      effort: "low",
      model: MODELS.ARTICLE_TRANSLATION,
    });
    const title = cleanDashes(String(value.title ?? "").trim(), { kind: "title", ...language });
    if (!title) throw new Error(`The ${article.to} translation came back without a title.`);
    const description = cleanDashes(String(value.description ?? "").trim(), language);
    const pictureAlt = cleanDashes(String(value.pictureAlt ?? "").trim(), language);
    const slug = slugFrom(String(value.slug ?? ""));
    // A year or a number only the address has is a slip: the title's own words then.
    const known = `${title} ${article.title} ${article.slug ?? ""}`;
    const slipped = (slug.match(/\d{2,}/g) ?? []).some((figure) => !known.includes(figure));
    return {
      title,
      slug: (slipped ? "" : slug) || slugFrom(title),
      metaDescription: article.metaDescription ? description || null : null,
      imageAlt: article.imageAlt ? pictureAlt || null : null,
    };
  };

  /** One part of the body; throws when its structure came back different. */
  const translatePart = async (part: string, title: string, mistakes: string[] = []): Promise<string> => {
    const value = await ask({
      system,
      cache: true,
      request: [
        wrap("html_part", part),
        "",
        `Translate this part of the article's body into ${article.to}, keeping its HTML exactly. The article's ${article.to} title is: ${title}`,
        "Return the HTML in bodyHtml.",
        ...(mistakes.length > 0 ? [REPAIR(mistakes)] : []),
      ].join("\n"),
      schema: { type: "object", additionalProperties: false, properties: { bodyHtml: STRING }, required: ["bodyHtml"] },
      effort: "medium",
      model: MODELS.ARTICLE_TRANSLATION,
    });
    const translated = String(value.bodyHtml ?? "").trim();
    if (skeleton(part, article.siteHosts) !== skeleton(translated, article.siteHosts)) {
      throw new StructureError(`The ${article.to} translation changed the article's headings, lists, tables, pictures or links.`);
    }
    return cleanDashesHtml(keepDesignedBlocks(part, restoreAddresses(part, translated, article.siteHosts)), language);
  };

  /** Asked for once more when it has problems, and kept only if it is better. */
  const repair = async <T>(first: T, problems: TranslationProblem[], again: (mistakes: string[]) => Promise<T>, check: (value: T) => TranslationProblem[]) => {
    if (!article.repair || problems.length === 0) return { value: first, problems };
    repaired = true;
    try {
      const second = await again(problems.map((problem) => problem.detail));
      const left = check(second);
      return better(left, problems) ? { value: second, problems: left } : { value: first, problems };
    } catch {
      // The first translation still stands, with its problems.
      return { value: first, problems };
    }
  };

  try {
    const checkFields = (value: Fields) => checkTranslatedFields(article, value, context);
    const firstFields = await translateFields();
    const fields = await repair(firstFields, checkFields(firstFields), translateFields, checkFields);
    const problems = [...fields.problems];

    const parts: string[] = [];
    for (const part of bodySlices(article.bodyHtml)) {
      if (!part.trim()) {
        parts.push(part);
        continue;
      }
      const title = fields.value.title;
      const checkPart = (value: string) => checkTranslatedBody(part, value, context);
      let first: string;
      try {
        first = await translatePart(part, title);
      } catch (error) {
        if (!article.repair || !(error instanceof StructureError)) throw error;
        repaired = true;
        first = await translatePart(part, title, [error.message]);
        // This part had its second try.
        problems.push(...checkPart(first));
        parts.push(first);
        continue;
      }
      const result = await repair(first, checkPart(first), (mistakes) => translatePart(part, title, mistakes), checkPart);
      problems.push(...result.problems);
      parts.push(result.value);
    }

    return { ...fields.value, bodyHtml: parts.join("\n"), problems, repaired, usage: addUsage(usages) };
  } catch (error) {
    throw new TranslationError(error instanceof Error ? error.message : "The translation failed.", addUsage(usages), repaired);
  }
}
