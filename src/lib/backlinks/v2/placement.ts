import * as cheerio from "cheerio";
import type { AnyNode, Element, Text } from "domhandler";

import { DESIGNED_BLOCK_SELECTOR, HTML_BLOCK_SELECTOR } from "@/lib/articles/html-block";
import { anchorPhrases, linkPhrase } from "@/lib/articles/link-guard";
import { pathWords } from "@/lib/articles/link-words";

import { anchorCandidates, brandNames, chooseAnchor, type AnchorKind, type AnchorUse } from "./anchors";
import { headingTexts, topicWords, type Topic } from "./topics";

/**
 * Backlink matching v2: WHERE in an article a partner link goes, and to
 * which of the receiving website's pages.
 *
 * Only in the most relevant paragraph: every paragraph and list item a link
 * may go in (the same places linkPhrase links: p and li, outside headings,
 * code, existing links and designed blocks) is scored for relevance to the
 * target page - the share of the target's keyword weight its words carry -
 * and the link goes into the best one that offers an acceptable anchor
 * (lib/backlinks/v2/anchors.ts). Paragraphs that already carry a link are
 * tried last, so two links do not crowd one paragraph.
 *
 * linkPhrase links the FIRST occurrence of the anchor words in the article,
 * so an anchor is accepted for a paragraph only if its first occurrence is
 * there; the final choice is confirmed by linking it for real (to a
 * placeholder) and reading back the paragraph it landed in.
 */

export type Paragraph = {
  /** Position among all p and li elements, in document order (placements.paragraph_index). */
  index: number;
  /** The text nodes a link may go in (as linkPhrase reads them). */
  texts: string[];
  text: string;
  /** Not inside a designed block, so a link may go here. */
  linkable: boolean;
  /** Already carries a link. */
  hasLink: boolean;
};

const NO_LINK_INSIDE = new Set(["a", "code", "pre", "h1", "h2", "h3", "h4", "h5", "h6", "script", "style"]);
const BLOCKED = `${DESIGNED_BLOCK_SELECTOR}, ${HTML_BLOCK_SELECTOR}`;

function textNodes(block: Element): Text[] {
  const out: Text[] = [];
  const walk = (node: AnyNode) => {
    if (node.type === "text") {
      out.push(node as Text);
      return;
    }
    if (node.type !== "tag") return;
    const element = node as Element;
    if (NO_LINK_INSIDE.has(element.name)) return;
    for (const child of element.children) walk(child);
  };
  for (const child of block.children) walk(child);
  return out;
}

/** The article's paragraphs and list items, in document order. */
export function articleParagraphs(html: string): Paragraph[] {
  const $ = cheerio.load(html, null, false);
  return $("p, li")
    .toArray()
    .map((block, index) => {
      const texts = textNodes(block).map((node) => node.data);
      return {
        index,
        texts,
        text: texts.join(" ").replace(/\s+/g, " ").trim(),
        linkable: $(block).closest(BLOCKED).length === 0,
        hasLink: $(block).find("a[href]").length > 0,
      };
    });
}

/** The paragraph (index) a link to `url` sits in, or null. */
export function paragraphOfLink(html: string, url: string): number | null {
  const $ = cheerio.load(html, null, false);
  const blocks: AnyNode[] = $("p, li").toArray();
  const link = $("a")
    .toArray()
    .find((a) => $(a).attr("href") === url);
  if (!link) return null;
  const block = $(link).closest("p, li").get(0);
  const index = block ? blocks.indexOf(block) : -1;
  return index >= 0 ? index : null;
}

/* ------------------------------------------------------------------------ */
/* Target pages                                                             */
/* ------------------------------------------------------------------------ */

export type TargetPage = {
  url: string;
  /** high | medium | low (backlink_targets.priority); the homepage fallback is "low". */
  priority: string;
  note: string | null;
  /** From the crawl, when the page was crawled. */
  title: string | null;
  h1: string | null;
  headings: unknown;
};

const PRIORITY_WEIGHT: Record<string, number> = { high: 1, medium: 0.85, low: 0.7 };

/**
 * The words that say what a target page is about, with weights: its title 3,
 * H1 2, the owner's note 2, headings 1, the words of its address 1, and the
 * receiving website's topics (up to 1, by topic weight) so a page with no
 * crawl still has something to match.
 */
export function targetKeywords(target: TargetPage, topics: readonly Topic[] = []): Map<string, number> {
  const out = new Map<string, number>();
  const add = (text: string | null | undefined, weight: number) => {
    for (const word of new Set(topicWords(text))) out.set(word, Math.max(out.get(word) ?? 0, weight));
  };
  add(target.title, 3);
  add(target.h1, 2);
  add(target.note, 2);
  for (const heading of headingTexts(target.headings).slice(0, 12)) add(heading, 1);
  add(pathWords(target.url), 1);
  for (const topic of topics) {
    for (const word of topic.term.split(" ")) {
      if (!out.has(word)) out.set(word, Math.min(1, topic.weight * 5));
    }
  }
  return out;
}

/** The target's keyword phrases for exact-match anchors: its title's distinctive pairs, then a short H1. */
export function exactPhrases(target: TargetPage): string[] {
  const out = anchorPhrases(target.title ?? target.h1 ?? "").filter((phrase) => phrase.includes(" "));
  const h1 = (target.h1 ?? "").trim();
  if (h1 && h1.split(/\s+/).length <= 4 && h1.length <= 60) out.push(h1.toLowerCase());
  return [...new Set(out)].slice(0, 6);
}

/**
 * relevance of a paragraph to a target, 0-1: the keyword weight its words
 * carry over the weight of the target's TOP_KEYWORDS keywords (a paragraph
 * cannot be expected to say everything the page says).
 */
const TOP_KEYWORDS = 6;
export function paragraphRelevance(text: string, keywords: ReadonlyMap<string, number>): number {
  if (keywords.size === 0) return 0;
  const present = new Set(topicWords(text));
  let matched = 0;
  for (const [word, weight] of keywords) if (present.has(word)) matched += weight;
  const top = [...keywords.values()].sort((a, b) => b - a).slice(0, TOP_KEYWORDS).reduce((sum, w) => sum + w, 0);
  return top > 0 ? Math.min(1, Math.round((matched / top) * 1000) / 1000) : 0;
}

/* ------------------------------------------------------------------------ */
/* The choice                                                               */
/* ------------------------------------------------------------------------ */

export type Suggestion = {
  targetUrl: string;
  anchor: string;
  anchorKind: AnchorKind;
  paragraphIndex: number;
  paragraphRelevance: number;
  /** The start of the paragraph, for the administrator. */
  excerpt: string;
};

/** Paragraphs tried per target, best first. */
const PARAGRAPHS_TRIED = 6;
const PLACEHOLDER = "https://placement-check.invalid/";

export type PlacementInput = {
  /** The receiving website. */
  brandName: string | null;
  domain: string;
  topics: readonly Topic[];
  /** Its pages wanted as targets, in priority order (or the homepage). */
  targets: readonly TargetPage[];
  /** Anchors used per target URL (lib/backlinks/v2/anchors.ts recentUses). */
  anchorHistory: (url: string) => readonly AnchorUse[];
};

/** The index of the first linkable paragraph whose text nodes contain `anchor` - where linkPhrase would put it. */
function firstParagraphWith(paragraphs: readonly Paragraph[], anchor: string): number | null {
  const escaped = anchor.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu");
  for (const paragraph of paragraphs) {
    if (!paragraph.linkable) continue;
    if (paragraph.texts.some((text) => pattern.test(text))) return paragraph.index;
  }
  return null;
}

/** The best place for one target in an article, or null. */
function placeFor(
  html: string,
  paragraphs: readonly Paragraph[],
  target: TargetPage,
  input: PlacementInput,
  now: Date,
): Suggestion | null {
  const keywords = targetKeywords(target, input.topics);
  const terms = {
    brands: brandNames(input.brandName, input.domain),
    exact: exactPhrases(target),
    keywords: new Set(keywords.keys()),
    topicWords: new Set(input.topics.flatMap((topic) => topic.term.split(" "))),
  };
  const ranked = paragraphs
    .filter((paragraph) => paragraph.linkable && paragraph.text.length > 0)
    .map((paragraph) => ({ paragraph, relevance: paragraphRelevance(paragraph.text, keywords) }))
    .filter((entry) => entry.relevance > 0)
    .sort((a, b) => Number(a.paragraph.hasLink) - Number(b.paragraph.hasLink) || b.relevance - a.relevance || a.paragraph.index - b.paragraph.index)
    .slice(0, PARAGRAPHS_TRIED);

  const history = input.anchorHistory(target.url);
  for (const { paragraph, relevance } of ranked) {
    // Only anchors whose first occurrence in the article is in this paragraph.
    let candidates = anchorCandidates(paragraph.texts, terms).filter((c) => firstParagraphWith(paragraphs, c.anchor) === paragraph.index);
    while (candidates.length > 0) {
      const anchor = chooseAnchor(candidates, history, now);
      if (!anchor) break;
      // Confirmed the way it will be placed.
      const linked = linkPhrase(html, anchor.anchor, PLACEHOLDER);
      const landed = linked.linked ? paragraphOfLink(linked.html, PLACEHOLDER) : null;
      if (landed === paragraph.index) {
        return {
          targetUrl: target.url,
          anchor: anchor.anchor,
          anchorKind: anchor.kind,
          paragraphIndex: paragraph.index,
          paragraphRelevance: relevance,
          excerpt: paragraph.text.slice(0, 160),
        };
      }
      candidates = candidates.filter((c) => c !== anchor);
    }
  }
  return null;
}

/**
 * The best target page and place for a link to the receiving website in this
 * article: each target's best paragraph, weighed by the target's priority
 * (high 1, medium 0.85, low 0.7). Null when no target has a natural place.
 */
export function suggestPlacement(html: string, input: PlacementInput, now: Date = new Date()): Suggestion | null {
  if (!html.trim()) return null;
  const paragraphs = articleParagraphs(html);
  let best: { suggestion: Suggestion; value: number } | null = null;
  for (const target of input.targets.slice(0, 5)) {
    const suggestion = placeFor(html, paragraphs, target, input, now);
    if (!suggestion) continue;
    const value = suggestion.paragraphRelevance * (PRIORITY_WEIGHT[target.priority] ?? 0.85);
    if (!best || value > best.value) best = { suggestion, value };
  }
  return best?.suggestion ?? null;
}
