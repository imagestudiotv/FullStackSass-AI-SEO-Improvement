import "server-only";

import * as cheerio from "cheerio";

import { cleanDashes, cleanDashesHtml } from "@/lib/articles/dashes";
import { DEFAULT_AUTOPILOT_AUTHOR } from "@/lib/blog/authors";
import { checkLinks, type RemovedLink } from "@/lib/blog/autopilot/links";
import { askClaude, SpentError, type CallUsage } from "@/lib/blog/autopilot/model";
import { internalPaths, tidyPart, topicBlock, type ArticlePlan, type PictureIdea, type TopicClaim, type WriterContext } from "@/lib/blog/autopilot/write";
import { keywordReport } from "@/lib/blog/keywords";
import { LANGUAGE_NAMES_EN } from "@/lib/blog/locale";
import { blogSiteHosts, type BlogPostInput } from "@/lib/blog/post-fields";
import { blogSlug, type BlogFaq } from "@/lib/blog/shared";
import { TLDR_LIMITS, tldrPoints } from "@/lib/blog/tldr";
import { localizeLinks, type LinkTargets } from "@/lib/blog/translation-links";
import type { Locale } from "@/lib/i18n/config";

import { splitBlocks, replaceBlocks } from "./blocks";
import { ARTICLE_FORMATS, readLengthInputs, SEARCH_INTENTS, STRUCTURE, targetLength, TOPIC_SCOPES, type ArticleFormat, type LengthPlan, type SearchIntent, type TopicScope } from "./length-plan";
import { blogWriterV2Instructions } from "./prompt";
import { checkBlogQuality, RULE_LABELS, type QualityCheck } from "./quality-check";

/**
 * The new blog writer (Daniel, 2026-12-12), behind the "New blog writer"
 * switch (lib/blog/writer-v2/switch.ts) for the autopilot, and used by the
 * rewrite tool for existing posts (lib/blog/rewrite). Three calls at most,
 * each its own background step:
 *
 *   1. plan:   every field of the post, the search intent, the format and how
 *              wide the topic is - from which CODE sets the length
 *              (lib/blog/writer-v2/length-plan.ts), 6 to 8 sections, 0 to 4
 *              FAQ questions, 1 or 2 diagrams;
 *   2. body:   the whole body and its FAQs in one call (1,000 to 1,700 words
 *              fit one answer, so there are no parts to stitch);
 *   3. fix:    only when the quality check failed: ONE targeted rewrite of
 *              only the blocks and fields that failed (lib/blog/writer-v2/
 *              blocks.ts), then the check runs again and the draft is saved
 *              whatever it says. Never more than one.
 *
 * Every call has the same instructions (cached after the first). The draft is
 * cleaned of dashes (the customer writer's cleaner, lib/articles/dashes.ts),
 * its links checked against RepGet's own pages (lib/blog/autopilot/links.ts),
 * and - for a rewrite of a post in another language - its links pointed at
 * that language's pages (lib/blog/translation-links.ts).
 */

export type ArticlePlanV2 = ArticlePlan & { intent: SearchIntent; format: ArticleFormat; scope: TopicScope; length: LengthPlan };

/**
 * A rewrite of an existing post (lib/blog/rewrite): what stays. The new text
 * keeps the post's address, title, search title, keyword, category and
 * language; the plan is told so and the fields are put back after it anyway.
 */
export type RewriteOf = {
  title: string;
  seoTitle: string | null;
  primaryKeyword: string | null;
  category: string;
  slug: string;
  author: string;
  /** Its H2 headings now, for reference only. */
  headings: string[];
  shortAnswer: string | null;
};

export type WriterV2Options = {
  /** English for the autopilot; a rewrite keeps its post's language. */
  locale?: Locale;
  rewrite?: RewriteOf;
};

export type WrittenBody = { html: string; faqs: BlogFaq[]; usage: CallUsage };

export type DraftReportV2 = {
  writer: "v2";
  words: number;
  sections: number;
  subheadings: number;
  tables: number;
  links: { internal: number; fragments: number; removed: RemovedLink[] };
  keywordMissing: string[];
  warnings: string[];
  pictures: PictureIdea[];
  length: LengthPlan & { intent: SearchIntent; format: ArticleFormat; scope: TopicScope };
  quality: QualityCheck;
};

const oneLine = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();
const strings = (value: unknown) => (Array.isArray(value) ? value.map(oneLine).filter(Boolean) : []);
const STRING = { type: "string" } as const;
const STRINGS = { type: "array", items: { type: "string" } } as const;
const FAQS = {
  type: "array",
  items: { type: "object", additionalProperties: false, properties: { question: STRING, answer: STRING }, required: ["question", "answer"] },
} as const;

/** What the rewrite keeps, as the plan reads it. Tags in it are neutralised so it cannot end its own block. */
function rewriteBlock(rewrite: RewriteOf | undefined): string {
  if (!rewrite) return "";
  const lines = [
    "This article replaces an existing post at the same address. Readers and Google already find it, so:",
    `- Keep the title exactly: ${rewrite.title}`,
    rewrite.primaryKeyword ? `- Keep the primary keyword exactly: ${rewrite.primaryKeyword}` : "",
    `- Keep the category exactly: ${rewrite.category}`,
    "- Answer the same main question, completely, in the new style. Do not copy the old structure: it is the long one this replaces.",
    rewrite.headings.length ? `Its headings now, for reference only:\n${rewrite.headings.map((heading) => `- ${heading}`).join("\n")}` : "",
    rewrite.shortAnswer ? `Its short answer now: ${rewrite.shortAnswer}` : "",
  ].filter(Boolean);
  return `<rewrite>\n${lines.join("\n").replace(/<\/?\s*rewrite/gi, (match) => match.replace("<", "&lt;"))}\n</rewrite>`;
}

/* ------------------------------------------------------------------ */
/* 1. The plan                                                         */
/* ------------------------------------------------------------------ */

function planSchemaV2(categories: string[]): Record<string, unknown> {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      searchIntent: { type: "string", enum: [...SEARCH_INTENTS] },
      format: { type: "string", enum: [...ARTICLE_FORMATS] },
      scope: { type: "string", enum: [...TOPIC_SCOPES] },
      title: STRING,
      slug: STRING,
      seoTitle: STRING,
      description: STRING,
      primaryKeyword: STRING,
      secondaryKeywords: STRINGS,
      category: { type: "string", enum: categories },
      shortAnswer: STRING,
      tldr: STRINGS,
      reader: STRING,
      opening: STRING,
      sections: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: { heading: STRING, covers: STRING, subheadings: STRINGS, table: STRING, links: STRINGS },
          required: ["heading", "covers", "subheadings", "table", "links"],
        },
      },
      pictures: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: { afterSection: { type: "integer" }, title: STRING, idea: STRING, labels: STRINGS, alt: STRING },
          required: ["afterSection", "title", "idea", "labels", "alt"],
        },
      },
      faqQuestions: STRINGS,
    },
    required: [
      "searchIntent",
      "format",
      "scope",
      "title",
      "slug",
      "seoTitle",
      "description",
      "primaryKeyword",
      "secondaryKeywords",
      "category",
      "shortAnswer",
      "tldr",
      "reader",
      "opening",
      "sections",
      "pictures",
      "faqQuestions",
    ],
  };
}

export const PLAN_REQUEST_V2 = [
  "Plan an article for RepGet's blog on the topic in <topic>. The plan is the brief the article is then written from, so make every field specific to this topic.",
  "",
  "First, the three things the article's length is set from. Choose them honestly, never to make the article longer:",
  "- searchIntent: what the person searching the primary keyword wants. informational: to understand something or learn how. commercial: to compare options before choosing. transactional: to do or get something now. navigational: to find a particular page or brand.",
  "- format: the kind of article that searcher expects. explainer: what something is and how it works. how_to: the steps to do one thing. guide: a complete practical guide to a wider topic. comparison: options side by side. examples: a collection of ready-to-use examples or ideas. review: an assessment of one thing. local_service: finding or choosing a local service.",
  "- scope: narrow (one specific question), standard, or broad (a topic with many distinct parts).",
  "",
  "Then:",
  '- title: the headline, 50 to 70 characters, with the primary keyword at or near the start ("<Primary keyword>: <what the reader gets>" works well).',
  "- slug: the address, 2 to 5 lowercase words joined by hyphens, usually the primary keyword.",
  "- seoTitle: the title in search results, 45 to 60 characters, starting with or containing the primary keyword.",
  "- description: the meta description, 130 to 158 characters, containing the primary keyword and saying what the reader will learn.",
  "- primaryKeyword: the phrase a small-business owner would type into Google for this topic. Use the search phrase in <topic> when there is one. Not a phrase one of the <blog_posts> already targets.",
  "- secondaryKeywords: 3 to 6 related phrases people search with; none repeats the primary keyword.",
  "- category: the best fit from <categories>.",
  "- shortAnswer: plain text (no HTML), 250 to 400 characters: the direct answer to the article's main question in two or three sentences.",
  "- tldr: 3 to 5 points, plain text (no HTML, no list markers), each one sentence of 60 to 160 characters with a concrete takeaway the article backs up. None repeats the short answer word for word.",
  "- reader: in a sentence, who this is for and what they can do after reading.",
  "- opening: in a sentence or two, the direct answer the article opens with.",
  `- sections: ${STRUCTURE.h2.min} to ${STRUCTURE.h2.max}, in reading order, each answering something different. For each: heading (its H2), covers (what it says, specifically, in a sentence or two), subheadings (its H3s, 0 to 3, only where the section has distinct parts), table (what its table compares and its columns, or empty; at most two tables in the article), links (full addresses it links to, only from <repget_pages> or <blog_posts>; may be empty). At least one section works through a real-world example. The last section is where RepGet can help.`,
  "- pictures: 1 or 2 diagrams that make a point of the article easier to grasp at a glance (a flow, a decision tree, a checklist, a simple comparison). For each: afterSection (the number, from 1, of the section it illustrates, not the last), title (its headline, under 50 characters), idea (what it shows and how it is laid out, for an illustrator), labels (every other text in it, 3 to 10 short texts), alt (alt text under 125 characters).",
  `- faqQuestions: ${STRUCTURE.faq.min} to ${STRUCTURE.faq.max} questions people search about this topic that the sections do not already answer, worded as they would type them. Empty when the sections answer everything.`,
  "",
  "If one of the <blog_posts> already covers this topic's main question, choose an angle that adds something new and link to that post instead of repeating it.",
].join("\n");

/** Reads the plan, refusing one that cannot be written from; what is only off-target becomes a warning. */
export function readPlanV2(value: Record<string, unknown>, context: WriterContext, options: WriterV2Options = {}): { plan: ArticlePlanV2; warnings: string[] } {
  const warnings: string[] = [];
  const rewrite = options.rewrite;
  const title = rewrite?.title ?? oneLine(value.title);
  if (title.length < 10 || title.length > 200) throw new Error("The plan's title is missing or too long. Try again.");
  const primaryKeyword = rewrite ? (rewrite.primaryKeyword ?? "") : oneLine(value.primaryKeyword);
  const slug = rewrite?.slug ?? blogSlug(oneLine(value.slug) || primaryKeyword || title).slice(0, 80).replace(/-+$/, "");
  if (!slug) throw new Error("The plan has no address for the article. Try again.");
  const category = rewrite?.category ?? oneLine(value.category);
  if (!rewrite && !context.categories.some((known) => known.name === category)) throw new Error(`The plan chose an unknown category ("${category}"). Try again.`);

  const sections = (Array.isArray(value.sections) ? value.sections : [])
    .map((raw) => {
      const section = (raw ?? {}) as Record<string, unknown>;
      return { heading: oneLine(section.heading), covers: oneLine(section.covers), subheadings: strings(section.subheadings).slice(0, 4), table: oneLine(section.table), links: strings(section.links) };
    })
    .filter((section) => section.heading);
  if (sections.length < 4 || sections.length > 10) throw new Error(`The plan has ${sections.length} sections, not ${STRUCTURE.h2.min} to ${STRUCTURE.h2.max}. Try again.`);

  const pictures: PictureIdea[] = (Array.isArray(value.pictures) ? value.pictures : [])
    .map((raw) => {
      const picture = (raw ?? {}) as Record<string, unknown>;
      const afterSection = Math.trunc(Number(picture.afterSection));
      return {
        afterSection,
        heading: sections[afterSection - 1]?.heading ?? "",
        title: oneLine(picture.title).slice(0, 80),
        idea: oneLine(picture.idea),
        labels: strings(picture.labels).slice(0, 12),
        alt: oneLine(picture.alt).slice(0, 200),
      };
    })
    .filter((picture) => picture.heading && picture.idea && picture.title && picture.alt)
    .slice(0, 2);

  const description = oneLine(value.description);
  if (!description) throw new Error("The plan has no description. Try again.");
  const { intent, format, scope } = readLengthInputs({ intent: value.searchIntent, format: value.format, scope: value.scope });
  const plan: ArticlePlanV2 = {
    title,
    slug,
    seoTitle: rewrite ? (rewrite.seoTitle ?? "") : oneLine(value.seoTitle),
    description,
    primaryKeyword,
    secondaryKeywords: strings(value.secondaryKeywords).slice(0, 8),
    category,
    shortAnswer: oneLine(value.shortAnswer),
    tldr: tldrPoints(strings(value.tldr)).filter((point) => point.length <= TLDR_LIMITS.point).slice(0, 5),
    reader: oneLine(value.reader),
    opening: oneLine(value.opening),
    sections,
    pictures,
    faqQuestions: strings(value.faqQuestions).slice(0, STRUCTURE.faq.max),
    intent,
    format,
    scope,
    length: targetLength(intent, format, scope),
  };

  if (!rewrite && plan.seoTitle.length > 60) warnings.push(`The search title is ${plan.seoTitle.length} characters; search results show about 60.`);
  if (plan.description.length < 120 || plan.description.length > 158) warnings.push(`The description is ${plan.description.length} characters; 120 to 158 shows best in search results.`);
  if (!plan.shortAnswer) warnings.push("The short answer is empty.");
  if ((plan.tldr?.length ?? 0) < 3) warnings.push(`The TL;DR has ${plan.tldr?.length ?? 0} of its 3 to 5 points.`);
  if (!rewrite) {
    const taken = context.posts.find((post) => post.keyword && primaryKeyword && post.keyword.toLowerCase() === primaryKeyword.toLowerCase());
    if (taken) warnings.push(`"${taken.title}" already targets the keyword "${primaryKeyword}".`);
  }
  return { plan, warnings };
}

export async function planArticleV2(claim: TopicClaim, context: WriterContext, options: WriterV2Options = {}): Promise<{ plan: ArticlePlanV2; warnings: string[]; usage: CallUsage }> {
  if (context.categories.length === 0) throw new Error("The blog has no categories. Add one in Admin > Blog > Categories, then try again.");
  const categories = context.categories.map((category) => category.name);
  // A rewrite keeps its category even when it is not one the writer may choose (a customer story's).
  if (options.rewrite && !categories.includes(options.rewrite.category)) categories.push(options.rewrite.category);
  const { value, usage } = await askClaude({
    system: blogWriterV2Instructions(context, { locale: options.locale }),
    request: [topicBlock(claim), rewriteBlock(options.rewrite), PLAN_REQUEST_V2].filter(Boolean).join("\n\n"),
    schema: planSchemaV2(categories),
    // medium, as the client articles on Lower-cost (Daniel, 22 Dec 2026: "set the style and spending as we are doing for the clients").
    effort: "medium",
    cache: true,
  });
  try {
    return { ...readPlanV2(value, context, options), usage };
  } catch (error) {
    throw new SpentError(error instanceof Error ? error.message : "The plan could not be used. Try again.", usage);
  }
}

/* ------------------------------------------------------------------ */
/* 2. The body                                                         */
/* ------------------------------------------------------------------ */

const BODY_SCHEMA = { type: "object", additionalProperties: false, properties: { bodyHtml: STRING, faqs: FAQS }, required: ["bodyHtml", "faqs"] };

export function bodyRequestV2(plan: ArticlePlanV2): string {
  const { words, range } = plan.length;
  return [
    "Write the article's body and its FAQs, following the plan in <plan_json>.",
    "",
    `- About ${words.toLocaleString("en-US")} words in the body (${range.min.toLocaleString("en-US")} to ${range.max.toLocaleString("en-US")}). This length was set from the search intent: do not go past it.`,
    "- Open with the direct answer the plan's opening describes: the first two or three sentences answer the main question. No heading before it.",
    "- Then the sections, each H2 exactly as the plan gives it, with its H3 subheadings (an H3's wording may change where it reads better), its table if it has one, and its links.",
    `- faqs: answer the plan's faqQuestions, in order (none when it has none): each answer is one <p> of two or three sentences that answers directly in its first sentence. A question may be reworded slightly to read naturally; leave out one the article already answers. At most ${STRUCTURE.faq.max}.`,
    "",
    "Return the HTML in bodyHtml.",
  ].join("\n");
}

/** An FAQ answer as the editor stores it: HTML. */
function answerHtml(answer: string): string {
  const text = answer.trim();
  return text.startsWith("<") ? text : `<p>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`;
}

function readFaqs(value: unknown): BlogFaq[] {
  const faqs: BlogFaq[] = [];
  for (const raw of Array.isArray(value) ? value : []) {
    const faq = (raw ?? {}) as Record<string, unknown>;
    const question = oneLine(faq.question);
    const answer = String(faq.answer ?? "").trim();
    if (question && answer) faqs.push({ question, answer: answerHtml(answer) });
  }
  return faqs;
}

export async function writeBodyV2(claim: TopicClaim, context: WriterContext, plan: ArticlePlanV2, options: WriterV2Options = {}): Promise<WrittenBody> {
  const request = [topicBlock(claim), rewriteBlock(options.rewrite), `<plan_json>\n${JSON.stringify(plan)}\n</plan_json>`, bodyRequestV2(plan)].filter(Boolean).join("\n\n");
  const { value, usage } = await askClaude({ system: blogWriterV2Instructions(context, { locale: options.locale }), request, schema: BODY_SCHEMA, effort: "medium", cache: true });
  const html = tidyPart(String(value.bodyHtml ?? ""));
  const $ = cheerio.load(html, null, false);
  if (!$.root().text().trim() || $("h2").length === 0) throw new SpentError("The article came back without its sections. Try again.", usage);
  return { html, faqs: readFaqs(value.faqs), usage };
}

/* ------------------------------------------------------------------ */
/* 3. The draft and its check                                          */
/* ------------------------------------------------------------------ */

export type FinishOptions = WriterV2Options & {
  /** Who the post is written as: the autopilot's setting; a rewrite keeps its post's. */
  author?: string;
  /** A rewrite of a post in another language: where its links go. Fetched by the caller (lib/blog/translation-links.ts blogLinkTargets). */
  linkTargets?: LinkTargets | null;
  /** The short answer, when the targeted rewrite gave a new one. */
  shortAnswer?: string;
  now?: Date;
};

/**
 * Joins what was written into the post's fields, cleans it, checks its links
 * and runs the quality check. Nothing is refused here: the check's verdict
 * travels with the draft, which a person reads before it is published.
 */
export function finishDraftV2(
  context: WriterContext,
  plan: ArticlePlanV2,
  written: Pick<WrittenBody, "html" | "faqs">,
  planWarnings: string[] = [],
  options: FinishOptions = {},
): { draft: BlogPostInput; report: DraftReportV2 } {
  const locale = options.locale ?? "en";
  const language = LANGUAGE_NAMES_EN[locale];
  // The customer writer's dash cleaner, before anything reads or checks the text (lib/articles/dashes.ts).
  const body = cleanDashesHtml(tidyPart(written.html), { language });
  const faqs = written.faqs.map((faq) => ({ question: cleanDashes(faq.question, { language }), answer: cleanDashesHtml(faq.answer, { language }) }));
  const checked = checkLinks([body, ...faqs.map((faq) => faq.answer)], { siteOrigin: context.origin, siteHosts: blogSiteHosts(), internalPaths: internalPaths(context) });
  const localize = (html: string) => (locale !== "en" && options.linkTargets ? localizeLinks(html, locale, options.linkTargets) : html);
  const [bodyHtml, ...answers] = checked.html.map(localize);
  const checkedFaqs = faqs.map((faq, index) => ({ question: faq.question, answer: answers[index] }));
  const shortAnswer = cleanDashes(options.shortAnswer ?? plan.shortAnswer, { language });

  const draft: BlogPostInput = {
    title: cleanDashes(plan.title, { language }),
    slug: plan.slug,
    description: cleanDashes(plan.description, { language }),
    seoTitle: plan.seoTitle,
    primaryKeyword: plan.primaryKeyword,
    secondaryKeywords: plan.secondaryKeywords,
    breadcrumbLabel: plan.title.length <= 100 ? plan.title : "",
    category: plan.category,
    author: options.rewrite?.author ?? options.author ?? DEFAULT_AUTOPILOT_AUTHOR,
    shortAnswer,
    tldr: (plan.tldr ?? []).map((point) => cleanDashes(point, { language })),
    bodyHtml,
    faqs: checkedFaqs,
    sources: [],
    locale,
  };

  const quality = checkBlogQuality({ bodyHtml, shortAnswer, faqs: checkedFaqs, primaryKeyword: plan.primaryKeyword, length: plan.length, locale, now: options.now });
  const count = (pattern: RegExp) => (bodyHtml.match(pattern) ?? []).length;
  const warnings = [...planWarnings];
  if (checked.removed.length > 0) {
    const named = checked.removed.slice(0, 3).map((link) => `"${link.text || link.href}" (${link.reason})`);
    const more = checked.removed.length > 3 ? ` and ${checked.removed.length - 3} more` : "";
    warnings.push(`Links removed, their words kept: ${named.join(", ")}${more}.`);
  }
  const keywords = keywordReport({ ...draft, shortAnswer: draft.shortAnswer, faqs: checkedFaqs });
  return {
    draft,
    report: {
      writer: "v2",
      words: quality.metrics.words,
      sections: count(/<h2[\s>]/gi),
      subheadings: count(/<h3[\s>]/gi),
      tables: count(/<table[\s>]/gi),
      links: { ...checked.kept, removed: checked.removed },
      keywordMissing: keywords.primary.filter((place) => !place.found).map((place) => place.label),
      warnings,
      pictures: plan.pictures,
      length: { ...plan.length, intent: plan.intent, format: plan.format, scope: plan.scope },
      quality,
    },
  };
}

/** The check's findings as warnings on the run, the email and the admin list. */
export function qualityWarnings(quality: QualityCheck): string[] {
  return quality.passed ? [] : quality.issues.map((issue) => `Quality check (${RULE_LABELS[issue.rule]}): ${issue.message}`);
}

/* ------------------------------------------------------------------ */
/* 4. The one targeted rewrite                                         */
/* ------------------------------------------------------------------ */

const FIX_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    bodyHtml: STRING,
    blocks: { type: "array", items: { type: "object", additionalProperties: false, properties: { index: { type: "integer" }, html: STRING }, required: ["index", "html"] } },
    shortAnswer: STRING,
    faqsChanged: { type: "boolean" },
    faqs: FAQS,
  },
  required: ["bodyHtml", "blocks", "shortAnswer", "faqsChanged", "faqs"],
};

export type FixPlan = { whole: boolean; blocks: number[]; shortAnswer: boolean; faqs: boolean };

/** What the rewrite sends: the blocks and fields the failing rules named, or the whole body when the number of sections is wrong. */
export function fixPlan(quality: QualityCheck): FixPlan {
  const whole = quality.issues.some((issue) => issue.rule === "headings");
  const blocks = new Set<number>();
  for (const issue of quality.issues) for (const index of issue.blocks) blocks.add(index);
  return {
    whole,
    blocks: whole ? [] : [...blocks].sort((a, b) => a - b),
    shortAnswer: quality.issues.some((issue) => issue.fields?.includes("shortAnswer")),
    faqs: quality.issues.some((issue) => issue.fields?.includes("faqs")),
  };
}

export function fixRequestV2(draft: Pick<BlogPostInput, "bodyHtml" | "shortAnswer" | "faqs">, quality: QualityCheck, plan: ArticlePlanV2): string {
  const parts = fixPlan(quality);
  const blocks = splitBlocks(draft.bodyHtml);
  const wordsOf = (html: string) => cheerio.load(html, null, false).root().text().split(/\s+/).filter(Boolean).length;
  const lines = [
    "A quality check found the problems in <problems> in the article below. Fix them: rewrite ONLY what is in <to_fix>, and keep everything else about it (its facts, its links, its tables) unless a problem is about that. Follow every rule of <style>.",
    "",
    "<outline>",
    ...blocks.map((block) => `${block.index}. ${block.heading ?? "(the opening, before the first heading)"}: ${wordsOf(block.html)} words`),
    `The plan's length: about ${plan.length.words} words (${plan.length.range.min} to ${plan.length.range.max}).`,
    "</outline>",
    "",
    "<problems>",
    ...quality.issues.map((issue) => `- ${issue.message}`),
    "</problems>",
    "",
    "<to_fix>",
    ...(parts.whole ? [`<body_html>${draft.bodyHtml}</body_html>`] : parts.blocks.map((index) => `<block index="${index}">${blocks[index]?.html ?? ""}</block>`)),
    ...(parts.shortAnswer ? [`<short_answer>${draft.shortAnswer}</short_answer>`] : []),
    ...(parts.faqs ? [`<faqs_json>${JSON.stringify(draft.faqs)}</faqs_json>`] : []),
    "</to_fix>",
    "",
    "Return:",
    parts.whole
      ? `- bodyHtml: the whole body rewritten with ${STRUCTURE.h2.min} to ${STRUCTURE.h2.max} H2 sections (merge or split sections to get there). blocks: [].`
      : '- blocks: each block of <to_fix>, with its index and its complete new HTML. A section block starts with its <h2>, unchanged; block 0 (the opening) has no heading. bodyHtml: "".',
    parts.shortAnswer ? "- shortAnswer: the new short answer, plain text, two or three sentences that answer the main question directly." : '- shortAnswer: "".',
    parts.faqs
      ? `- faqsChanged: true, and faqs: the FAQs fixed (0 to ${STRUCTURE.faq.max}; only real questions the sections do not answer, each ending with a question mark).`
      : "- faqsChanged: false, and faqs: [].",
  ];
  return lines.join("\n");
}

/**
 * The ONE targeted rewrite: only the failing blocks and fields go to the
 * model and only they are put back (the whole body only when the number of
 * sections is wrong). Returns the written body and FAQs for finishDraftV2 to
 * check again, and the short answer when it was rewritten.
 */
export async function fixDraftV2(
  claim: TopicClaim,
  context: WriterContext,
  plan: ArticlePlanV2,
  draft: Pick<BlogPostInput, "bodyHtml" | "shortAnswer" | "faqs">,
  quality: QualityCheck,
  options: WriterV2Options = {},
): Promise<WrittenBody & { shortAnswer?: string }> {
  const parts = fixPlan(quality);
  const request = [topicBlock(claim), `<plan_json>\n${JSON.stringify(plan)}\n</plan_json>`, fixRequestV2(draft, quality, plan)].join("\n\n");
  const { value, usage } = await askClaude({ system: blogWriterV2Instructions(context, { locale: options.locale }), request, schema: FIX_SCHEMA, effort: "medium", cache: true });

  let html = draft.bodyHtml;
  if (parts.whole) {
    const whole = tidyPart(String(value.bodyHtml ?? ""));
    if (cheerio.load(whole, null, false)("h2").length > 0) html = whole;
  } else {
    const wanted = new Set(parts.blocks);
    const replacements = (Array.isArray(value.blocks) ? value.blocks : [])
      .map((raw) => (raw ?? {}) as Record<string, unknown>)
      .map((block) => ({ index: Math.trunc(Number(block.index)), html: tidyPart(String(block.html ?? "")) }))
      // Only the blocks that were sent: anything else the model returned is ignored.
      .filter((block) => wanted.has(block.index) && block.html.trim());
    html = replaceBlocks(draft.bodyHtml, replacements);
  }
  const shortAnswer = parts.shortAnswer ? oneLine(value.shortAnswer) : "";
  const faqs = parts.faqs && value.faqsChanged === true ? readFaqs(value.faqs) : draft.faqs;
  return { html, faqs, usage, ...(shortAnswer ? { shortAnswer } : {}) };
}

/** The first check kept with the second, so the badge can say the draft was rewritten once. */
export function withFirstPass(second: QualityCheck, first: QualityCheck): QualityCheck {
  return { ...second, firstPass: { passed: first.passed, issues: first.issues } };
}
