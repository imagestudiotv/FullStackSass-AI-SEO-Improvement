import { tldrLabel } from "@/lib/articles/article-blocks";
import type { ArticleBrief } from "@/lib/articles/generate";
import type { VoicePlan } from "@/lib/articles/guard-types";

/**
 * The writer's rules from Daniel's benchmark article (2026-11-30,
 * review-reports/2026-11-30/reference-article; nerolimo.com's "Executive
 * Travel Planning"): a short intro that says what the reader gets, a TL;DR,
 * concrete local detail, claims attributed to their source by name, the
 * business's own facts (prices too) in the body and the FAQ, and an "Our
 * perspective" section written as the business.
 *
 * For every website: the TL;DR is an Article Setting, and the rules that
 * need the business's own facts say nothing when it has none. The parts
 * that are lists of real addresses (Sources, Recommended) are built in code
 * after writing, never asked of the writer (lib/articles/article-blocks.ts).
 */

/** Every article (Daniel's benchmark: about 80 words before the TL;DR). */
export const INTRO_RULE =
  "Open with a short introduction of about 60-100 words, in one or two paragraphs before the first heading and with no heading of its own, that tells the reader plainly what they will get from this article. Do not restate the title.";

/** Every article: the benchmark's "Toronto and GTA" specifics and "as Reed & Mackay recommends". */
export const LOCAL_AND_ATTRIBUTION_RULE =
  "Where it helps the reader, use concrete details of the business's market from the business profile (its city, region or country: local places, rules, seasons, customs), only details you are certain of or a supplied source states; never invent local figures, prices or rules. Attribute every claim that comes from a source to that source by name in the same sentence, for example \"as <publisher> recommends\"; never invent a source.";

/**
 * Facts the business itself gave: the facts sheet (only on the quality
 * switch, as everywhere else in the prompt) and the owner's confirmed facts.
 */
function hasOwnFacts(brief: ArticleBrief): boolean {
  return (brief.qualityV2 === true && (brief.siteFacts?.length ?? 0) > 0) || brief.facts.length > 0;
}

/**
 * The TL;DR, both ways like the other settings: left unsaid, a model adds a
 * "Key takeaways" list to some articles and not others. Not planned as a
 * section: the structure the writer follows adds it (structureFor), and the
 * contents list goes after it in code (lib/articles/toc.ts).
 */
export function tldrInstruction(brief: ArticleBrief): string {
  if (!brief.articleTldr) return "Do not add a TL;DR, key takeaways or summary list after the introduction.";
  return `Right after the introduction, before the first section, add a TL;DR: an <h2> with exactly the text "${tldrLabel(brief.language)}", then one <ul> of 4-5 short, practical points, one sentence each, that give the reader the key actions or answers of the article. They must not repeat the introduction's sentences. No links, no sub-headings, nothing else under it. It is not one of the planned sections: do not plan it in the outline.`;
}

/**
 * For every full rewrite of a written article (format, length and evidence
 * corrections, and the lower-cost edits made from the evidence one): the
 * TL;DR stays. Null with the TL;DR off, so those prompts are as before.
 * `length`: the length correction, which removes parts, never this one.
 * The code puts back a TL;DR that is dropped anyway (article-blocks.ts keepTldr).
 */
export function keepTldrRule(brief: Pick<ArticleBrief, "articleTldr">, options: { length?: boolean } = {}): string | null {
  if (!brief.articleTldr) return null;
  return `When the article has a TL;DR (the <h2> right after the introduction, with its list), keep that section, its heading text and its list: correct a wrong point in place, never remove the section.${options.length ? " Its words count toward the length, but it is never the part removed." : ""}`;
}

/**
 * The business's own facts, in the body and in FAQ answers ("How much does
 * an airport transfer in Toronto cost?" answered with the business's price),
 * and the "Our perspective" section - only when the business gave facts.
 * Without facts, nothing: the rule against inventing business facts stands.
 */
export function ownFactsInstructions(brief: ArticleBrief): string[] {
  if (!hasOwnFacts(brief)) return [];
  const lines = [
    "Use the business's own facts given in this brief (prices, packages, areas served, hours, years, team) in the body and in the FAQ answers wherever they answer the reader's question, stated exactly as given: for example, answer a question about cost with the business's own price for that service. Never state a figure about the business that the facts do not give.",
  ];
  if (brief.authorPerspective) {
    lines.push(
      `Add a section with an <h2> meaning "Our perspective", written in the article's language, as the last section before the frequently asked questions (the last section when there are none). Write it as the business, in the first person plural ("we"): two or three short paragraphs on how it approaches this topic for its clients, grounded only in the business's facts, services and differentiators given in this brief. No invented experiences, anecdotes, clients, numbers or results.`,
    );
  }
  return lines;
}

/** The benchmark's rules, in the order the writer reads them. */
export function structureRules(brief: ArticleBrief): string[] {
  return [INTRO_RULE, tldrInstruction(brief), LOCAL_AND_ATTRIBUTION_RULE, ...ownFactsInstructions(brief)];
}

/* ------------------ the safer writer (lib/articles/article-guard.ts) ------------------ */

const GUARDED_INTRO_RULE =
  "Open with a short introduction before the first heading, with no heading of its own: one or two paragraphs, usually 40-100 words, that already answer the reader or say exactly what they will be able to decide. Do not restate the title.";

const GUARDED_LOCAL_RULE =
  "Use concrete details of the business's market (its city, region or country) only where they change the answer for the reader and the brief or a supplied source states them. Never invent local figures, prices, customs or rules.";

/** The TL;DR of a guarded article: the same place and heading, as many points as there are real answers. */
function guardedTldrInstruction(brief: ArticleBrief): string {
  if (!brief.articleTldr) return tldrInstruction(brief);
  return `Right after the introduction, before the first section, add a TL;DR: an <h2> with exactly the text "${tldrLabel(brief.language)}", then one <ul> of 3-5 short, practical points, one sentence each, with the key answers of the article. They must not repeat the introduction's sentences. No links, no sub-headings, nothing else under it. It is not one of the planned sections: do not plan it in the outline.`;
}

/**
 * The business's own facts, and the section with its view in the article's
 * one person (lib/articles/voice-plan.ts): never "we" in an article that says
 * "I", and no such section in one without a first person.
 */
function guardedOwnFactsInstructions(brief: ArticleBrief, voice: VoicePlan): string[] {
  const hasFacts = (brief.siteFacts?.length ?? 0) > 0 || brief.facts.length > 0;
  if (!hasFacts && !brief.offers?.length) return [];
  const lines = [
    "Use the business's own facts and offers given in this brief in the body and in the FAQ answers wherever they answer the reader's question, stated exactly as given. Never state a figure about the business that the brief does not give.",
  ];
  if (voice.person !== "neutral") {
    lines.push(
      `Add a section with an <h2> meaning ${voice.person === "i" ? '"My view" or "How I approach this"' : '"Our view" or "How we approach this"'}, specific to the subject and written in the article's language, as the last section before the frequently asked questions (the last section when there are none). One to three short paragraphs in the article's voice on how the business approaches this subject, grounded only in the facts, offers, services and differentiators given in this brief. No invented experiences, anecdotes, clients, numbers or results. Leave the section out when the brief gives nothing specific to say in it.`,
    );
  }
  return lines;
}

/** The structure rules of a guarded article, in the order the writer reads them. */
export function guardedStructureRules(brief: ArticleBrief, voice: VoicePlan): string[] {
  return [GUARDED_INTRO_RULE, guardedTldrInstruction(brief), GUARDED_LOCAL_RULE, ...guardedOwnFactsInstructions(brief, voice)];
}
