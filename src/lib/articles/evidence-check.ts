import { load } from "cheerio";
import { z } from "zod/v4";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

import { anthropic } from "@/lib/ai/client";
import { articleTask, measuredRequest, type MeasureAi } from "@/lib/ai/article-tasks";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";

import { factsForCheck } from "./business-facts";
import type { ArticleBrief } from "./generate";
import { EVIDENCE_FINDING_KINDS, type EvidenceFinding } from "./guard-types";
import { voiceOf } from "./guarded-prompts";
import type { ResearchBrief } from "./research-types";
import { hostRole } from "./source-policy";
import { voiceRule } from "./voice-plan";
import { writingEvidence } from "./writing-evidence";

/**
 * The meaning check of the safer article writer (lib/articles/article-guard.ts):
 * one model call that reads the whole text against what the business itself
 * states and the research claims it may use. Unlike checkResearchEvidence
 * (research.ts), it also runs when research is incomplete or unavailable: then
 * the business's own facts are nearly all the support there is, which is when
 * an invented detail is most likely.
 *
 * `checked: false` means nobody looked. It is returned for an answer that is
 * refused, cut off or malformed and for a text too long to read in one go, and
 * never means "no findings". A failed request throws, as in the other checks.
 */
export type EvidenceCheck = { checked: boolean; issues: string[]; findings: EvidenceFinding[] };

/** The most of one article a single check reads: some ten thousand words. Longer is reported, never cut. */
export const MAX_CHECK_CHARS = 65_000;
const MAX_FINDINGS = 40;

const answerSchema = z.object({
  findings: z.array(z.object({ kind: z.enum(EVIDENCE_FINDING_KINDS), sentence: z.string(), excerpt: z.string() })),
});

const SYSTEM = `You check one article before it goes on a business's website. Report what is wrong; do not rewrite anything. Return JSON only: {"findings":[{"kind","sentence","excerpt"}]}, with an empty list only when nothing material is wrong.
"sentence" is one plain English sentence that says what is wrong and what to do about it. When the finding is about this business's own products, prices, terms or record, write "this business" in it. "excerpt" is the exact words of the draft, copied character by character and at most 200 characters, or "" when something is missing from the draft.

What counts as support:
- About THIS business: only its own profile, facts, siteFacts and offers. They need no outside source. Its instructions for the article count as its own words too.
- About anything else: only the supplied research claims, within their exact scope, date and country. The list can be short or empty. Then every specific outside fact without support is a finding: figures, prices, dates, rules, comparisons, what most people or providers do. Common knowledge nobody would dispute, ordinary advice, a suggestion, a question to ask a supplier and a clearly hypothetical example need no support, but a fact hidden inside advice does.

Kinds:
- "competitor": another business's name, price, promotion, order steps, telephone number, address or delivery terms given as the reader's way to buy, or as if they were this business's own. An otherSellers entry named in the draft is a finding. A business listed in allowedSellers may be written about, but its terms are never this business's terms.
- "delivery": delivery, shipping, collection, returns, free shipping, order deadlines, opening hours, seasonal or holiday offers, discounts or guarantees of this business that its own facts do not state, or that go further than they do.
- "offer": one of its own prices without the quantity, unit, size or "from" that belongs to it, a price or product it does not state, one product's price given for another, or a product described differently from its offer.
- "unsupported": any other specific statement without support, and a quotation, figure or attribution that the claim behind it does not carry.
- "usefulness": the text does not answer the reader's question in the title specifically, or a commercial article gives no realistic next step with this business. An informational article needs an answer, not a sales step, and a publisher that sells nothing needs no sales step at all.
- "language": words, inflections or whole sentences that are wrong, unnatural or in another language than the article's, a search phrase pasted in without its grammar included.
- "voice": the person speaking changes inside the article, or is not the requested one.

Read all of it: opening, headings, paragraphs, tables, lists, FAQ, link texts, picture descriptions, cards and banners. Report every material finding once, not matters of taste. Judge the exact wording: "can" is not "always". Do not report that a source is not linked, that a supplied fact was left out, or that research is missing in general.
${dataRule("business_profile")} ${dataRule("website_page")}`;

/** The article as the check reads it: its structure, words, link addresses and picture descriptions, without styling. */
function readable(html: string): string {
  const $ = load(html, null, false);
  $("script, style").remove();
  $("*").each((_, node) => {
    for (const name of Object.keys($(node).attr() ?? {})) {
      if (!["href", "alt", "aria-label", "data-repget-block"].includes(name)) $(node).removeAttr(name);
    }
  });
  return $.html().trim();
}

/** Every word a finding may quote: the text, then picture descriptions and link addresses. */
function draftWords(draft: string): string {
  // A space at every tag: the words of two cells or paragraphs are never one word.
  const $ = load(draft.replace(/</g, " <"), null, false);
  const attributes = $("[alt], [aria-label], a[href]").toArray().flatMap((node) => [$(node).attr("alt"), $(node).attr("aria-label"), $(node).attr("href")]);
  return [$.root().text(), ...attributes.filter(Boolean)].join(" ");
}

const words = (text: string) => text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * A finding's quoted words, checked against the draft. Exact words are kept; a
 * near quote (an ellipsis, a fixed typo) keeps the finding without them; words
 * that are not the draft's at all mean the finding is about another text.
 */
function quoted(excerpt: string, draft: { text: string; words: Set<string> }): { known: boolean; excerpt: string | null } {
  const plain = excerpt.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const own = words(plain);
  if (!own.length) return { known: true, excerpt: null };
  if (draft.text.includes(` ${own.join(" ")} `)) return { known: true, excerpt: plain.slice(0, 200) };
  return { known: own.filter((word) => draft.words.has(word)).length >= own.length * 0.7, excerpt: null };
}

const notChecked = (reason: string): EvidenceCheck => ({ checked: false, issues: [reason], findings: [] });

export async function checkArticleEvidence(
  html: string, brief: ArticleBrief, research: ResearchBrief, measure?: MeasureAi,
): Promise<EvidenceCheck> {
  const draft = readable(html);
  if (!draft) return notChecked("There is no text to check.");
  if (draft.length > MAX_CHECK_CHARS) {
    return notChecked("The article is too long for the automatic check. Read the full text before publishing.");
  }
  const { seller } = brief;
  // A rival's page can never be support, whatever got it into the research.
  const sources = research.sources.filter((source) => !seller || hostRole(source.url, seller) !== "competitor");
  const evidence = writingEvidence({ ...research, sources }).evidence;
  const otherSellers = [
    ...(seller?.competitors ?? []).map((rival) => rival.name ?? rival.host),
    ...(research.excludedSellers ?? []).map((rival) => rival.name ?? rival.host),
  ].filter((name): name is string => Boolean(name) && !seller?.allowedCompetitors.includes(name!));

  const route = articleTask("evidence_check", false, { qualityV2: brief.qualityV2, guarded: true, lowerCost: brief.lowerCost });
  const response = await measuredRequest("evidence_check", () => anthropic.messages.create({
    model: route.model, max_tokens: route.maxTokens,
    output_config: { ...(route.effort ? { effort: route.effort } : {}), format: zodOutputFormat(answerSchema) },
    system: `${SYSTEM}\nThe requested voice. ${voiceRule(voiceOf(brief))}`,
    messages: [{ role: "user", content:
      dataBlock("business_profile", JSON.stringify({
        title: brief.title, keyword: brief.targetKeyword, intent: brief.intent, language: brief.language, country: brief.country,
        business: brief.brandName, industry: brief.industry, description: brief.description, audience: brief.targetAudience,
        services: brief.services, differentiators: brief.usps, facts: brief.facts,
        siteFacts: factsForCheck(brief.siteFacts),
        offers: (brief.offers ?? []).map((offer) => ({ id: offer.id, name: offer.name, statedAs: offer.quote, price: offer.price, page: offer.url })),
        instructions: [brief.articleInstructions, brief.customInstructions].filter(Boolean),
        otherSellers: [...new Set(otherSellers)].slice(0, 60), allowedSellers: seller?.allowedCompetitors ?? [],
      })) + "\n" +
      // Not the previous check's verdict: this one reads for itself.
      dataBlock("website_page", JSON.stringify({
        researchStatus: research.status,
        claims: evidence.map((card) => ({ source: card.title, url: card.url, retrievedAt: card.retrievedAt, claim: card.claim, quote: card.quote })),
        // The pages around the claims, so a limit next to a quotation is seen. Only when the research held together.
        sources: research.status === "ready" ? sources.map((source) => ({ title: source.title, url: source.url, excerpt: source.excerpt })) : [],
        draft,
      })),
    }],
    // The measurement says which prompt ran: measuredRequest knows only the task.
  }, { maxRetries: 0 }), measure && ((measurement) => measure({ ...measurement, promptVersion: route.promptVersion })), route.model);

  if (response.stop_reason !== "end_turn") return notChecked("The meaning check did not finish. Read the article before publishing.");
  const answer = parseAnswer(response.content.find((block) => block.type === "text")?.text ?? "");
  if (!answer) return notChecked("The meaning check gave an unreadable answer. Read the article before publishing.");

  const spoken = words(draftWords(draft));
  const text = { text: ` ${spoken.join(" ")} `, words: new Set(spoken) };
  const findings = answer.flatMap((finding): EvidenceFinding[] => {
    const sentence = finding.sentence.replace(/\s+/g, " ").trim().slice(0, 600);
    const quote = quoted(finding.excerpt, text);
    return sentence && quote.known ? [{ kind: finding.kind, text: sentence, excerpt: quote.excerpt }] : [];
  });
  // Findings about some other text: the answer says nothing about this one.
  if (answer.length && !findings.length) return notChecked("The meaning check did not answer about this text. Read the article before publishing.");
  return { checked: true, findings, issues: findings.map((finding) => finding.text) };
}

function parseAnswer(text: string): z.infer<typeof answerSchema>["findings"] | null {
  try {
    const parsed = answerSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data.findings.slice(0, MAX_FINDINGS) : null;
  } catch {
    return null;
  }
}
