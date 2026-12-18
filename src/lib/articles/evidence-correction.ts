import { load } from "cheerio";
import { anthropic } from "@/lib/ai/client";
import { keepTldr } from "@/lib/articles/article-blocks";
import { articleTask, editsRetryVersion, evidenceEditsRoute, fallbackVersion, measuredRequest, type MeasureAi } from "@/lib/ai/article-tasks";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import { isServicePause } from "@/lib/spending/services";
import { keepRangeRule } from "./article-length";
import { cleanDashesHtml, dashRuleFor, NO_DASH_RULE } from "./dashes";
import {
  applyEdits, EDITS_SCHEMA, editsRetrySystem, editsSystem, failedEditsBlock, linkRulesFor, parseEdits, structureLost, type FailedEdit,
} from "./evidence-edits";
import { countWords, sanitizeHtml, type ArticleBrief } from "./generate";
import { guardedEditRules, MAX_PROMPT_OFFERS, withoutBasisLabels } from "./guarded-prompts";
import type { ResearchBrief } from "./research-types";
import { personPassages } from "./rewrite-keep";
import { keepTldrRule } from "./structure-rules";
import { hostRole } from "./source-policy";
import { writingEvidence } from "./writing-evidence";
import { factsForCheck } from "./business-facts";

/** With a facts sheet (quality switch only): its facts are support, not findings to remove. */
const SITE_FACTS_CORRECTION = "The business profile's siteFacts come from the business's own website or its owner: a statement about this business that one of them supports, within its scope, stays. Remove or narrow any other specific claim about the business that neither the profile nor siteFacts supports.";

/**
 * Whether a correction can help: the check ran and found something. The safer
 * writer's check (evidence-check.ts) also runs without enough research, and
 * what it finds then is corrected against the business's own facts.
 */
export function needsEvidenceCorrection(html: string, research: ResearchBrief | null, options: { guarded?: boolean } = {}): boolean {
  return Boolean((research?.status === "ready" || options.guarded) && research?.quality?.checked &&
    research.quality.issues.length && html.length <= 65000);
}

/** The safer writer's correction (lib/articles/article-guard.ts). The rules it must keep are the writer's own: guardedEditRules. */
const GUARDED_CORRECTION = `Correct the supplied article where the findings say it is wrong. Return the COMPLETE article as JSON {"bodyHtml":"HTML fragment"}.
Work through every finding, then read the whole text once more, including the opening, table cells, the FAQ, link texts and calls to action, and correct the same kind of problem wherever else it stands. Change what is wrong and nothing else: keep the language, the structure, useful advice, headings, tables, FAQ and every link that no finding is about. Never return a summary or a report.
How to correct:
- Another seller's name, price, offer, telephone number, address, order steps, delivery terms or link: remove all of it, including sentences that only make sense with it. Where the reader needs an offer at that place, use the business's own ones from ownOffers, in their exact words, with quantity, unit, currency and "from", and link the offer's page when one is given. Otherwise leave the detail out.
- A condition this business does not state (delivery, deadlines, opening hours, returns, discounts, seasonal offers, guarantees): remove it, or tell the reader to ask the business about that point without implying an answer.
- A price without its quantity, unit or "from": put back what its offer states.
- An outside fact that no claim in the evidence supports: remove it or turn it into plain advice. Never replace it with another unsupported fact, and never write that sources do not say something. A source may be named in plain text only where its claim stays and its name helps the reader.
- An answer that misses the reader's question, or no next step: answer it directly from what is supplied, and end with a realistic step with this business. A publication that sells nothing needs no sales step.
- Wrong or unnatural wording, or a search phrase pasted in: write it as a native speaker would, with the right inflection.
If removing leaves a section empty, remove its heading too. It is better to leave a sentence out than to fill the gap with something nobody supplied.
Add no links except to the page of one of ownOffers, and no web addresses in the text. Retain only allowed article HTML (<h2>, <h3>, <p>, lists, emphasis, links and tables), no Markdown, scripts or wrapper.`;

/** The guarded correction's instructions and material. */
function guardedRequest(html: string, brief: ArticleBrief, research: ResearchBrief): { system: string; content: string } {
  const { seller } = brief;
  const own = personPassages(brief.rewrite);
  const sources = research.sources.filter((source) => !seller || hostRole(source.url, seller) !== "competitor");
  return {
    system: `${GUARDED_CORRECTION}
${guardedEditRules(brief)}
${[own?.rule, NO_DASH_RULE, dashRuleFor(brief.language), keepRangeRule(brief.wordRange), keepTldrRule(brief)].filter(Boolean).join("\n")}
${dataRule("business_profile")} ${dataRule("website_page")} ${dataRule("site_data")}`,
    content: dataBlock("business_profile", JSON.stringify({
      title: brief.title, searchedFor: brief.targetKeyword, intent: brief.intent, language: brief.language, business: brief.brandName,
      description: brief.description, services: brief.services, differentiators: brief.usps,
      facts: brief.facts, siteFacts: factsForCheck(brief.siteFacts), audience: brief.targetAudience,
      ownOffers: (brief.offers ?? []).slice(0, MAX_PROMPT_OFFERS).map((offer) => ({
        name: offer.name, statedAs: offer.quote, price: offer.price,
        // No address to link when the website's links are switched off.
        ...((brief.internalLinkTarget ?? 0) > 0 && offer.url ? { page: offer.url } : {}),
      })),
    })) + "\n" + dataBlock("website_page", JSON.stringify({
      ...writingEvidence({ ...research, sources }), findings: research.quality!.issues, draft: html,
    })) + (own ? `\n${own.block}` : ""),
  };
}

/** The usual correction's instructions and material. */
function plainRequest(html: string, brief: ArticleBrief, research: ResearchBrief): { system: string; content: string } {
  return {
    system: `Edit the supplied article to fix evidence problems. Return the COMPLETE article as JSON {"bodyHtml":"HTML fragment"}.
Make minimal, precise changes. Preserve the language, useful advice, headings, tables and FAQ. Never replace the article with a summary or a review report.
Treat the reported issues as leads to verify, not new evidence. Check each against the quotations and saved business profile.
The sourceContext contains the same full retrieved excerpts used by the checker. Read the relevant context before editing: evidence cards can omit a nearby time limit, exception, conflicting recommendation or qualification. Preserve those limits in every occurrence, including the FAQ, or remove the unsupported statement. A recommendation for short-term storage must not become advice for every storage duration. Do not expand the article with unrelated facts from the longer excerpts.
The first checker can miss problems. ALSO audit every paragraph, the opening, table cells and FAQ for the same kinds of unsupported assertion. Correct those in this one pass, even if not named in the findings. In particular remove uncited promises of outcomes, claims about what most providers do, invented distinctions or typical lengths, and extra causal explanations appended to otherwise sound advice.
Remove unsupported specifics or narrow them to what a quotation actually says. For unsupported workflow or comparison claims, use a clearly framed suggestion or neutral question only when it no longer asserts the missing fact.
Do not add facts, features, causal explanations or industry generalizations to make a correction sound convincing. It is better to remove a sentence than replace one unsupported claim with another.
Preserve the scope of definitions and comparisons: an address or identifier may represent a collection rather than one item. Do not describe a Search Console URL-prefix property as one page. If the supplied evidence does not establish coverage, remove that comparison instead of inventing a replacement definition.
Audit source introductions too: remove a publisher's location, credentials, awards or market position unless explicitly supported in the evidence. Use its name without added descriptors. A familiar company or domain suffix does not establish its location.
The evidence cards are selected excerpts. Never replace an unsupported detail with "the sources do not say" or another claim about absent guidance; the full page may contain material outside those cards. Give a practical recommendation or omit the detail instead.
Keep company-wide figures company-wide. A business's style, tenure or differentiator is not proof of outcomes or of competitors' limitations. Omit unnecessary promotional claims.
Keep each source attribution next to its supported statement, naming the source in plain text (its supplied name or publisher). Never add a link to a source or to any other website, and unwrap any source link into its plain words; keep every other link already in the draft (such as a required partner link) exactly as it is. A source discussing several apps and separately discussing a technique does not prove each app supports that technique. A video tutorial does not establish a required photo workflow.
Paraphrase in original words; avoid long direct quotations. Retain only allowed article HTML (<h2>, <h3>, <p>, lists, emphasis, links and tables), no Markdown, scripts or wrapper.
${[NO_DASH_RULE, dashRuleFor(brief.language), keepRangeRule(brief.wordRange), keepTldrRule(brief)].filter(Boolean).join("\n")}
${brief.siteFacts?.length ? `${SITE_FACTS_CORRECTION}\n` : ""}${dataRule("business_profile")} ${dataRule("website_page")}`,
    content: dataBlock("business_profile", JSON.stringify({
      title: brief.title, language: brief.language, business: brief.brandName,
      description: brief.description, services: brief.services, differentiators: brief.usps,
      facts: brief.facts, audience: brief.targetAudience,
      // The facts sheet (quality switch only): a correction keeps what it supports.
      ...(brief.siteFacts?.length ? { siteFacts: factsForCheck(brief.siteFacts) } : {}),
    })) + "\n" + dataBlock("website_page", JSON.stringify({
      ...writingEvidence(research), sourceContext: research.sources, findings: research.quality!.issues, draft: html,
    })),
  };
}

/** The corrected text, cleaned like every draft, or an error when it is not a whole article any more. */
function finishedCorrection(html: string, corrected: string, brief: ArticleBrief): { bodyHtml: string; wordCount: number } {
  // A TL;DR the correction dropped goes back (article-blocks.ts keepTldr): the full correction and the lower-cost edits alike.
  const bodyHtml = keepTldr(html, cleanDashesHtml(sanitizeHtml(brief.guarded ? withoutBasisLabels(corrected) : corrected), { language: brief.language }), { enabled: Boolean(brief.articleTldr) });
  const $ = load(bodyHtml, null, false);
  const looseText = $.root().contents().toArray().some(node => node.type === "text" && node.data.trim());
  const wordCount = countWords(bodyHtml);
  if (!$("h2").length || !$("p").length || looseText || bodyHtml.length > 65000 ||
    wordCount < Math.max(100, Math.floor(countWords(html) * 0.6))) {
    throw new Error("Evidence correction returned an incomplete article");
  }
  return { bodyHtml, wordCount };
}

/**
 * One bounded edit; the caller must independently check the returned draft again.
 *
 * "Lower-cost articles" (brief.lowerCost): the cheaper model is asked only for
 * the edits that fix the findings, and they are applied here
 * (evidence-edits.ts). When they cannot be used, the article is corrected in
 * full on the writer's model as without the setting, with the reason logged
 * and kept on that call's measurement. Off: exactly the full correction.
 */
export async function correctResearchDraft(
  html: string, brief: ArticleBrief, research: ResearchBrief, measure?: MeasureAi,
): Promise<{ bodyHtml: string; wordCount: number }> {
  if (!needsEvidenceCorrection(html, research, { guarded: brief.guarded })) throw new Error("Draft is not eligible for evidence correction");
  if (brief.lowerCost !== true) return rewriteDraft(html, brief, research, measure);
  try {
    return await editDraft(html, brief, research, measure);
  } catch (error) {
    // A limit reached: nothing more may be spent, so no full correction either.
    if (isServicePause(error)) throw error;
    const reason = (error instanceof Error ? error.message : String(error)).slice(0, 200);
    console.warn("[evidence-correction] the edits could not be used; the article is corrected in full", { reason });
    return rewriteDraft(html, brief, research, measure, reason);
  }
}

/** The whole article back from the writer's model. `fallbackReason`: made because the edits could not be used. */
async function rewriteDraft(
  html: string, brief: ArticleBrief, research: ResearchBrief, measure: MeasureAi | undefined, fallbackReason?: string,
): Promise<{ bodyHtml: string; wordCount: number }> {
  const route = articleTask("evidence_correction", false, { qualityV2: brief.qualityV2, guarded: brief.guarded });
  const request = brief.guarded ? guardedRequest(html, brief, research) : plainRequest(html, brief, research);
  const recorded: MeasureAi | undefined = !measure ? undefined
    : fallbackReason !== undefined ? (measurement) => measure({ ...measurement, promptVersion: fallbackVersion(route.promptVersion), fallbackReason })
    : brief.guarded ? (measurement) => measure({ ...measurement, promptVersion: route.promptVersion })
    : measure;
  const response = await measuredRequest("evidence_correction", () => anthropic.messages.create({
    model: route.model, max_tokens: route.maxTokens,
    output_config: { format: { type: "json_schema", schema: {
      type: "object", properties: { bodyHtml: { type: "string" } },
      required: ["bodyHtml"], additionalProperties: false,
    } } },
    system: request.system,
    messages: [{ role: "user", content: request.content }],
  }, { maxRetries: 0 }), recorded);
  if (response.stop_reason !== "end_turn") throw new Error("Evidence correction did not finish");
  const parsed = JSON.parse(response.content.find(block => block.type === "text")?.text ?? "") as { bodyHtml?: unknown };
  if (typeof parsed.bodyHtml !== "string") throw new Error("Evidence correction returned no HTML");
  return finishedCorrection(html, parsed.bodyHtml, brief);
}

/**
 * "Lower-cost articles": only the edits, from the cheaper model, applied here.
 * The edits that apply are kept; those that do not are asked for once more,
 * against the draft as the others left it. Throws, with the reason of both
 * rounds, when they still cannot be used. Exported for a by-hand replay only;
 * the app calls correctResearchDraft.
 */
export async function editDraft(
  html: string, brief: ArticleBrief, research: ResearchBrief, measure: MeasureAi | undefined,
): Promise<{ bodyHtml: string; wordCount: number }> {
  const route = evidenceEditsRoute({ guarded: brief.guarded });
  const links = linkRulesFor(brief);
  const ask = async (draft: string, failed: FailedEdit[] | null) => {
    const request = brief.guarded ? guardedRequest(draft, brief, research) : plainRequest(draft, brief, research);
    const promptVersion = failed ? editsRetryVersion(route.promptVersion) : route.promptVersion;
    const response = await measuredRequest("evidence_correction", () => anthropic.messages.create({
      model: route.model, max_tokens: route.maxTokens,
      output_config: { effort: route.effort, format: { type: "json_schema", schema: EDITS_SCHEMA } },
      system: failed ? editsRetrySystem(request.system, links) : editsSystem(request.system, links),
      messages: [{ role: "user", content: failed ? `${request.content}\n${failedEditsBlock(failed)}` : request.content }],
    }, { maxRetries: 0 }), measure && ((measurement) => measure({ ...measurement, promptVersion })), route.model);
    if (response.stop_reason !== "end_turn") return { problem: `The edits did not finish (${response.stop_reason ?? "unknown"})` };
    return parseEdits(response.content.find(block => block.type === "text")?.text ?? "");
  };

  const answer = await ask(html, null);
  if ("problem" in answer) throw new Error(answer.problem);
  let edited = applyEdits(html, answer.edits, links);
  if (edited.failed.length) {
    const first = `round 1: ${edited.failed.length} of ${answer.edits.length} edits failed (${edited.failed[0]!.problem.slice(0, 90)})`;
    const retry = await ask(edited.html, edited.failed);
    if ("problem" in retry) throw new Error(`${first}; retry: ${retry.problem}`);
    const again = applyEdits(edited.html, retry.edits, links);
    if (again.failed.length) throw new Error(`${first}; retry: ${again.failed[0]!.problem}`);
    edited = again;
  }
  const result = finishedCorrection(html, edited.html, brief);
  const lost = structureLost(edited.html, result.bodyHtml, links);
  if (lost) throw new Error(`The corrected article ${lost}`);
  return result;
}
