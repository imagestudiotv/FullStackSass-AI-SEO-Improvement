import { load } from "cheerio";

import { anthropic } from "@/lib/ai/client";
import { keepTldr } from "@/lib/articles/article-blocks";
import { articleTask, measuredRequest, type MeasureAi } from "@/lib/ai/article-tasks";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import { wordsOutside, type WordRange } from "./article-length";
import { factsInstruction } from "./business-facts";
import { cleanDashesHtml, dashRuleFor, NO_DASH_RULE } from "./dashes";
import { formatInstruction } from "./format-plan";
import { countWords, sanitizeHtml, type ArticleBrief } from "./generate";
import { guardedEditRules, offersInstruction, withoutBasisLabels } from "./guarded-prompts";
import { personPassages } from "./rewrite-keep";
import { keepTldrRule } from "./structure-rules";

/**
 * One edit that brings an article inside its word limits (article-length.ts).
 * The caller runs it at most once. The text is never cut by code, which would
 * stop it mid-sentence: the writer shortens or completes it, and an answer
 * that is not a whole article, or no closer to the limits, is refused, so the
 * draft stays as it was.
 */
export async function correctArticleLength(
  html: string,
  brief: ArticleBrief,
  range: WordRange,
  measure?: MeasureAi,
): Promise<{ bodyHtml: string; wordCount: number }> {
  const before = countWords(html);
  const tooLong = before > range.max;
  const own = brief.guarded ? personPassages(brief.rewrite) : null;
  const route = articleTask("length_correction", false, { qualityV2: brief.qualityV2, guarded: brief.guarded });
  const response = await measuredRequest("length_correction", () => anthropic.messages.create({
    model: route.model,
    max_tokens: route.maxTokens,
    output_config: { format: { type: "json_schema", schema: {
      type: "object", properties: { bodyHtml: { type: "string" } }, required: ["bodyHtml"], additionalProperties: false,
    } } },
    system: `Edit the supplied article so its total length is between ${range.min} and ${range.max} words. Every word counts: headings, lists, tables, the short summary and the questions. Return the COMPLETE article as JSON {"bodyHtml":"HTML fragment"}.
${tooLong
    ? "It is too long. Keep what answers the reader's search best; remove whole sections, questions, table rows or paragraphs that add least, and tighten the rest. Rewrite the joins so it reads as one finished article, with no sentence left open and no reference to a removed part."
    : "It is too short. Add useful detail to the sections that answer the reader best: steps, criteria, what to look out for, clearly framed advice. No padding, no repetition, no closing recap."}
Do not invent facts, statistics, prices, dates, studies, quotes, customers or claims about the business. Keep every figure, name, offer and source attribution that stays exactly as it is.
Keep every existing link exactly as it is and add no new links. Keep the language of the article.
Retain only allowed article HTML (<h2>, <h3>, <p>, <ul>, <ol>, <li>, <strong>, <em>, <a> and tables), no <h1>, Markdown, scripts or wrapper.
${[NO_DASH_RULE, dashRuleFor(brief.language), brief.guarded ? `${guardedEditRules(brief)}\n${dataRule("site_data")}` : null, own?.rule, keepTldrRule(brief, { length: true })].filter(Boolean).join("\n")}
${dataRule("business_profile")} ${dataRule("website_page")}`,
    messages: [{
      role: "user",
      content: [
        formatInstruction(brief.format, { guarded: brief.guarded }),
        dataBlock("business_profile", JSON.stringify({
          title: brief.title, keyword: brief.targetKeyword, language: brief.language, business: brief.brandName,
          description: brief.description, services: brief.services, audience: brief.targetAudience,
        })),
        ...(brief.guarded ? [offersInstruction(brief.offers), factsInstruction(brief.siteFacts), own?.block ?? null] : []),
        dataBlock("website_page", JSON.stringify({ wordsNow: before, draft: html })),
      ].filter((part): part is string => Boolean(part)).join("\n"),
    }],
  }, { maxRetries: 0 }), measure, route.model);
  if (response.stop_reason !== "end_turn") throw new Error("Length correction did not finish");
  const parsed = JSON.parse(response.content.find((block) => block.type === "text")?.text ?? "") as { bodyHtml?: unknown };
  if (typeof parsed.bodyHtml !== "string") throw new Error("Length correction returned no HTML");
  // A TL;DR the rewrite dropped goes back before the checks: the article keeps it either way (article-blocks.ts keepTldr).
  const bodyHtml = keepTldr(html, cleanDashesHtml(sanitizeHtml(brief.guarded ? withoutBasisLabels(parsed.bodyHtml) : parsed.bodyHtml), { language: brief.language }), { enabled: Boolean(brief.articleTldr) });
  const $ = load(bodyHtml, null, false);
  const looseText = $.root().contents().toArray().some((node) => node.type === "text" && node.data.trim());
  if (!$("h2").length || !$("p").length || looseText) throw new Error("Length correction returned an incomplete article");
  const links = (markup: string) => new Set(load(markup, null, false)("a[href]").toArray().map((node) => node.attribs.href));
  const kept = links(bodyHtml);
  if (brief.backlink && links(html).has(brief.backlink.url) && !kept.has(brief.backlink.url)) throw new Error("Length correction lost the required link");
  const wordCount = countWords(bodyHtml);
  if (wordsOutside(wordCount, range) >= wordsOutside(before, range)) throw new Error("Length correction brought the article no closer to its limits");
  return { bodyHtml, wordCount };
}
