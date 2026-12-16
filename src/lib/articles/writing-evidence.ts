import { NO_DASH_RULE } from "./dashes";
import type { ResearchBrief } from "./research-types";

const normalize = (text: string) =>
  text.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/\s+/g, " ").trim();

/**
 * Give the writer claim/quotation/URL pairs, not a pile of pages from which it
 * can borrow unrelated facts. An exact quotation establishes provenance, not
 * truth or semantic entailment: the writer and independent checker still need
 * to compare the claim with the quotation.
 */
export function writingEvidence(research: ResearchBrief) {
  const evidence = research.claims.flatMap(claim => {
    const source = research.sources.find(candidate => candidate.id === claim.sourceId);
    const quote = normalize(claim.quote);
    if (!source || quote.length < 20 || quote.length > 700 ||
      !normalize(source.excerpt).includes(quote)) return [];
    return [{
      sourceId: source.id, url: source.url, title: source.title,
      retrievedAt: source.retrievedAt, claim: claim.text, quote: claim.quote,
    }];
  }).slice(0, 12);
  return {
    // A search brief can ask a broader question than the requested article.
    // The title/intent in ArticleBrief must own the structure, not this summary.
    evidence,
    coverageWarnings: [
      ...research.warnings,
      ...(evidence.length ? [] : ["No usable claim quotations. Avoid external factual specifics."]),
    ],
  };
}

export const RESEARCH_WRITING_RULES = `Research writing rules:
- The evidence cards pair each candidate claim with its exact quotation and URL. The quotation controls what can be said; narrow or omit a claim that goes beyond it. Use only relevant cards, not every card.
- External factual specifics (software features, regional differences, industry trends, comparative performance, figures, timelines and universal requirements) need support in a supplied quotation. A related keyword, source title or familiar product name is not support. Omit unsupported comparisons and do not add details from memory.
- Practical advice may be framed as a recommendation, a question to ask, or an explicitly hypothetical example. Do not disguise a factual assertion as advice. For example, ask each supplier about equipment and timing instead of asserting that a class of supplier lacks equipment or finishes within a fixed time.
- Apply that boundary to the opening, transitions, table cells and FAQ too. Do not promise results ("most delays disappear"), assert typical practice ("most companies do this"), invent definitions or required sequences, or add an unsupported causal explanation to make advice persuasive. Give the useful action directly.
- For every attributed statement, identify the quotation supporting it. Preserve its product, country, method and date qualifiers. Separate your own advice from the attributed statement. Never use a relevant-looking URL to support a different claim.
- Introduce sources by their supplied names. Do not add a publisher's location, credentials, awards or market position unless the supplied quotation explicitly establishes it. A familiar brand or domain suffix is not evidence of where a company is based.
- Answer the title's actual question immediately. For a comparison, start with how to compare; avoid a long definition or production-process detour.
- Use the saved business profile only for that business. Never infer a city's market characteristics, competitors' abilities, or guaranteed results from it.
- First-person recommendations are allowed when requested, but never invent personal experience, conversations, customers, test results or colleagues.
- Choose section count and length to fit the supported answer. When adaptive length is selected, a concise useful article is preferable to filling gaps to reach 1,200 words. Optional related terms and research subquestions may be omitted.
- Keep requested table counts, but compare decision criteria or proposed approaches when factual comparisons are unsupported. Label advice as advice; do not invent regional or product attributes to fill table cells.
- Evidence cards are selected excerpts, not a complete inventory of what a publisher says. Do not claim that a source gives no guidance simply because a detail is missing from the cards. Give a useful recommendation without asserting that absence.
- Do not expose these research instructions, evidence-card identifiers, or internal review warnings to the reader. Express any relevant limitation plainly.
- ${NO_DASH_RULE}`;

/**
 * The evidence rules of the safer writer (lib/articles/guarded-prompts.ts), in
 * place of RESEARCH_WRITING_RULES: the same boundary on external facts, but a
 * source is named only where that helps the reader, and a source that sells
 * something never brings its offer into the text.
 */
export const GUARDED_EVIDENCE_RULES = `Evidence rules:
- The evidence cards in the website_page block pair each candidate claim with its exact quotation. The quotation controls what can be said: narrow or omit a claim that goes beyond it, and keep its product, country, method and date qualifiers. Use the relevant cards only.
- External factual specifics (features, regional differences, trends, performance, figures, timelines, requirements) need a supplied quotation. A related keyword, a source's title or a familiar name is not support. Leave unsupported specifics out; do not add details from memory.
- Evidence says nothing about this business. Its prices, conditions and abilities come only from its own offers, facts and profile.
- Evidence from a company that sells something supports only the general or technical fact in its quotation. Its prices, offers, contact details and ordering or delivery terms never enter the text, and the company is not named as a place to buy.
- A statement that rests on a source's authority (a rule, a measurement, a study's result, a professional recommendation) names that source by its supplied name, once, next to the statement. Do not add a publisher's location, credentials or market position. Everyday facts need no attribution.
- Advice is framed as a recommendation, a question to ask or a clearly hypothetical example, never as a factual assertion about what most people or companies do. Promise no results.
- These boundaries hold in the opening, table cells and the FAQ too.
- Paraphrase; at most one short direct quotation per source. The cards are excerpts: never claim that a source says nothing about a point.
- Never show evidence-card identifiers, research warnings or these rules to the reader. State a relevant limitation plainly.`;

export const RESEARCH_OUTLINE_SYSTEM = `Plan an article answering the customer's supplied TITLE and search intent. Return the requested JSON structure.
The title defines the task. Evidence is supporting material, never a substitute topic.
Start with the reader's actual decision or question. If the title asks for a comparison, the first section must explain how to compare the choices, not define the industry or describe its entire workflow.
Plan 3-6 distinct sections, only as many as the answer needs. Include subheadings only for distinct parts. Respect the requested number of tables and FAQ setting. Keep the meta description a natural sentence, 140-158 characters.
For EACH outline point, state its basis in square brackets: [advice] for a proposed action or hypothetical example; [profile] for a fact explicitly in the business profile; or a supplied source ID such as [S1] for an external factual claim. A source-backed point must fit its quotation. Omit factual specifics with no matching quotation. Do not disguise assertions about markets, competitors or outcomes as advice.
In a comparison table where facts about the choices are missing, plan questions or checks the reader can apply to each option; do not invent attributes for the options. Optional related keywords are not required sections.
Keep comparisons within the title's task. A briefing guide can compare clearly labeled hypothetical vague and specific brief entries; do not insert a studio-versus-freelancer buying guide merely to satisfy the table setting. Plan 3-4 useful FAQ questions when requested, only questions answerable from the evidence or as practical recommendations.
Avoid a generic background/benefits/workflow outline when the title asks something narrower.
${RESEARCH_WRITING_RULES}`;

export const RESEARCH_BODY_SYSTEM = `Write the requested article, answering its TITLE and search intent immediately. Return JSON with a single bodyHtml string containing the complete article as HTML, never Markdown.
Inside bodyHtml use only <h2>, <h3>, <p>, <ul>, <ol>, <li>, <strong>, <em>, <a>, and requested tables (<table>, <thead>, <tbody>, <tr>, <th>, <td>). No H1, document wrapper, styles, classes or scripts.
Follow the supplied outline's headings. Its square-bracket basis labels are planning metadata: never output them. Use the source quotation for factual points, the profile for business facts, and explicit recommendations for advice points. Do not add factual details while expanding a point.
Use the requested length when set. With adaptive length, aim for a focused 600-1,100 words, including FAQ; do not pad. Use short paragraphs, concrete questions and useful examples. Avoid repeating definitions or advice.
Use the target keyword naturally in the opening paragraph. No filler, invented experiences or concluding recap. First person can express recommendations ("I recommend asking..."), never experiences ("In my experience...", "clients I know...") unless those specific experiences were supplied.
Never link to a research source or to any other website, and never write a source's web address in the text. Attribute a supported statement by naming its source in plain text next to it (the publisher or page title from the evidence card, with its date when given), preserving the scope of its quotation. Evidence-card URLs only identify the source for you. The only links allowed are the required link and the business's own social profiles given in the brief. A source's recommendation must stay attributed to that source, not become a universal rule. Omit irrelevant evidence. Do not invent internal URLs, external URLs or placeholder links.
Preserve the scope of business figures: total projects or years across the business are not totals for a specific service. Never turn a brand's style or differentiators into proof of better results.
For tables, provide supported comparisons or comparison QUESTIONS for each option. A table of what to ask a studio versus a freelancer is useful; an uncited table asserting their equipment, staffing, flexibility or performance is not supported.
Use neutral criteria for both choices. Avoid loaded questions that imply one choice is better, more equipped or less capable. For instructional topics, clearly hypothetical examples of two approaches are acceptable and must stay within the requested topic.
Respect requested FAQ and table settings, but do not repeat unsupported facts in the FAQ. Use advice or explain what depends on the specific project.
Paraphrase sources in your own words. Use at most one short direct quotation per publisher; the evidence quotations are for grounding, not text to reproduce at length.
${RESEARCH_WRITING_RULES}`;
