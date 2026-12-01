import { load } from "cheerio";

import { dataBlock } from "@/lib/ai/untrusted";
import type { BusinessFact, BusinessFactKind, BusinessSheet } from "@/lib/quality/facts";

/**
 * The business facts sheet in the article writer (quality plan, Step 3.2):
 * which facts fit this article, how the writer is told about them, and which
 * of them the finished article states.
 *
 * Only for websites on the quality switch (lib/quality/switch.ts). The sheet
 * is empty until the site reader stores facts (lib/quality/facts.ts), and an
 * empty sheet gives the writer no facts block, only the rule against
 * inventing business facts.
 */

/** A facts-sheet entry as the writer and the evidence check see it: numbered so a check can name it. */
export type BriefFact = {
  id: string;
  kind: BusinessFactKind;
  text: string;
  sourceUrl: string | null;
  origin: BusinessFact["origin"];
};

/** What the article records about the facts it was given (articles.format_check, `businessFacts`). */
export type FactsRecord = {
  /** The facts the writer was given, in the order given. */
  given: BriefFact[];
  /** Ids of given facts the saved text appears to state (factsMentioned): an estimate from words and figures, not a model's judgement. */
  mentioned: string[];
};

/** At most this many facts per article: the relevant ones, not the whole sheet. */
export const MAX_FACTS = 10;
const MAX_FACT_CHARS = 300;

/**
 * Facts about the whole business fit most articles; facts about one service,
 * package or price only an article about that service. The number is a
 * starting score; shared words with the topic add to it.
 */
const GENERAL: Partial<Record<BusinessFactKind, number>> = {
  location: 2,
  years_in_business: 2,
  team: 1.5,
  award: 1.5,
  client: 1,
  contact: 0.5,
};

/** Words that say nothing about a topic, in the languages customers write in. */
const STOP = new Set([
  "the", "and", "for", "with", "from", "your", "you", "our", "are", "how", "what", "why", "when", "best", "top", "guide", "tips",
  "per", "con", "del", "della", "delle", "dei", "degli", "come", "nel", "nella", "una", "uno", "che", "sono", "più",
  "los", "las", "para", "por", "con", "como", "una", "que", "mejor", "mejores",
  "les", "des", "pour", "avec", "une", "dans", "comment", "meilleur",
  "der", "die", "das", "und", "mit", "für", "wie", "ein", "eine",
  "pentru", "din", "cum", "sau", "cel", "cea", "este",
]);

function fold(text: string): string {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** A word's comparable form: its first five letters, so "wedding" meets "weddings" and "matrimonio" meets "matrimoni". */
const stem = (word: string) => (word.length > 5 ? word.slice(0, 5) : word);

/** The distinctive words of a text, as stems. */
export function topicStems(text: string): Set<string> {
  const words = fold(text).match(/\p{L}{3,}/gu) ?? [];
  return new Set(words.filter((word) => !STOP.has(word)).map(stem));
}

/** Figures in a text, separators removed: "€1,900" and "1.900" are both "1900". */
function figures(text: string): string[] {
  return (text.match(/\d[\d.,' ]*\d|\d/g) ?? []).map((value) => value.replace(/[^\d]/g, ""));
}

/**
 * The facts that fit this article, most relevant first, at most MAX_FACTS.
 * A fact about a service, package or price must share two words with the topic
 * (title, keyword, related keywords); a fact about the whole business fits
 * any article. Facts the customer typed or confirmed come before facts only
 * read from the site when the rest is equal.
 */
export function factsForTopic(
  sheet: BusinessSheet,
  topic: { title: string; targetKeyword: string; relatedKeywords: string[] },
  max = MAX_FACTS,
): BriefFact[] {
  const wanted = topicStems([topic.title, topic.targetKeyword, ...topic.relatedKeywords].join(" "));
  const seen = new Set<string>();
  const scored: { fact: BusinessFact; score: number; order: number }[] = [];
  sheet.facts.forEach((fact, order) => {
    const text = fact.text.replace(/\s+/g, " ").trim();
    const key = fold(text);
    if (!text || seen.has(key)) return;
    seen.add(key);
    const shared = [...topicStems(text)].filter((word) => wanted.has(word)).length;
    const base = GENERAL[fact.kind];
    // A service, package or price fact must match the topic on two words (one industry word such as "video" is not enough).
    if (base === undefined && shared < Math.min(2, wanted.size)) return;
    scored.push({ fact: { ...fact, text: text.slice(0, MAX_FACT_CHARS) }, score: (base ?? 2) + shared * 2 + (fact.origin === "customer" ? 0.5 : 0), order });
  });
  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, max)
    .map(({ fact }, index) => ({ id: `F${index + 1}`, kind: fact.kind, text: fact.text, sourceUrl: fact.sourceUrl, origin: fact.origin }));
}

/** The rule every quality-switch article gets, facts or not. */
export const NO_INVENTED_BUSINESS_FACTS =
  "Never state facts about this business that are not given in this brief: no prices, packages, years in business, team size, client names, awards, locations or results of your own. Where a figure about the business would help and none is given, describe what it depends on instead.";

/** The facts block for the writer, or null for an empty list. */
export function factsInstruction(facts: BriefFact[] | undefined): string | null {
  if (!facts?.length) return null;
  const lines = facts.map((fact) => `[${fact.id}] (${fact.kind.replace(/_/g, " ")}) ${fact.text}`);
  return [
    "Facts about this business, from its own website or confirmed by its owner (they count as the business profile). Use the ones that fit this article where they help the reader, stated as given; leave out the rest. A fact about one service, package or price is not a fact about another, and a business-wide figure is not a figure for one service. Never show the [F1]-style labels.",
    dataBlock("business_profile", lines.join("\n")),
  ].join("\n");
}

/** The facts as the evidence check and the correction read them. */
export function factsForCheck(facts: BriefFact[] | undefined): { id: string; kind: string; fact: string; page: string | null }[] {
  return (facts ?? []).map((fact) => ({ id: fact.id, kind: fact.kind, fact: fact.text, page: fact.sourceUrl }));
}

/**
 * The given facts the saved article appears to state: every figure of the
 * fact is in the article, and enough of its words (most of them for a fact
 * without figures). An estimate for the admin view and the before/after test,
 * never a gate.
 */
export function factsMentioned(html: string, facts: BriefFact[]): string[] {
  if (!facts.length || !html) return [];
  const text = load(`<div>${html}</div>`)("div").text();
  const articleStems = topicStems(text);
  const articleFigures = new Set(figures(text));
  return facts
    .filter((fact) => {
      const numbers = figures(fact.text);
      if (numbers.some((value) => !articleFigures.has(value))) return false;
      const words = [...topicStems(fact.text)];
      if (words.length === 0) return numbers.length > 0;
      const found = words.filter((word) => articleStems.has(word)).length / words.length;
      return found >= (numbers.length > 0 ? 0.4 : 0.6);
    })
    .map((fact) => fact.id);
}
