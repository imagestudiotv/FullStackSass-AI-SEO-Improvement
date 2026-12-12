import "server-only";

import { NO_DASH_RULE } from "@/lib/articles/dashes";
import { INTRO_RULE } from "@/lib/articles/structure-rules";
import {
  BLOG_ACCURACY_BLOCK,
  BLOG_HTML_RULES,
  BLOG_LINKS_BLOCK,
  BLOG_READER,
  blogContextLists,
  repgetFactsBlock,
  type WriterContext,
} from "@/lib/blog/autopilot/write";
import { LANGUAGE_NAMES_EN } from "@/lib/blog/locale";
import type { Locale } from "@/lib/i18n/config";

import { aiPhraseRule } from "./ai-phrases";
import { STRUCTURE } from "./length-plan";

/**
 * The new blog writer's instructions (Daniel, 2026-12-12: RepGet's own posts
 * as good as the best customer articles; the model was never the problem,
 * the brief was). The same model as before (MODELS.BLOG); a different brief.
 *
 * WHERE THE RULES COME FROM
 *  - Shared modules, imported as they are: the "no dashes" rule
 *    (lib/articles/dashes.ts NO_DASH_RULE, which the customer writer uses
 *    too, and whose cleaner runs on every draft), the customer writer's
 *    introduction rule (lib/articles/structure-rules.ts INTRO_RULE), and the
 *    blog's own blocks that both blog writers share (lib/blog/autopilot/
 *    write.ts: the reader, the HTML, accuracy, links, RepGet's facts, the
 *    page and post lists).
 *  - COPIED, because the customer writer keeps them inside its module-private
 *    prompts (lib/articles/generate.ts OUTLINE_SYSTEM and BODY_SYSTEM):
 *    sections that each answer something different, H3s only for distinct
 *    parts, a list every two or three sections and never a wall of text,
 *    short paragraphs of two to four sentences, plain words, write for
 *    someone deciding what to do, no filler openings, no restating the
 *    title, no closing summary, no invented figures. Change them there and
 *    here together.
 *  - New for the blog: answer first, length set by the plan, 6 to 8
 *    sections, FAQs only when useful (0 to 4), real examples, numbers only
 *    when sourced, the phrase list (lib/blog/writer-v2/ai-phrases.ts), and
 *    one closing section on RepGet instead of "Where RepGet fits" + "The
 *    bottom line".
 *
 * NOT the house style's examples: the two long posts the old writer copies
 * are exactly the length and shape this writer moves away from.
 */

export type WriterLanguage = { locale: Locale };

/** The language line: American English, or the post's own language written natively (a rewrite of a translation). */
function languageRule(locale: Locale): string {
  if (locale === "en") return "- American spelling (optimize, prioritize, organization).";
  const language = LANGUAGE_NAMES_EN[locale];
  return `- Write everything in ${language} (the headings, the body, the FAQs and every field of the plan) natively, not translated from English, in the words a small-business owner in a ${language}-speaking country would use. The addresses in <repget_pages> and <blog_posts> are used exactly as listed; they are pointed at the ${language} pages afterwards.`;
}

/** The instructions every call of the new writer shares (plan, body, the targeted rewrite): cached after the first. */
export function blogWriterV2Instructions(context: WriterContext, options: Partial<WriterLanguage> = {}): string {
  const locale = options.locale ?? "en";
  return [
    BLOG_READER,
    "",
    `Today is ${context.today}. Each article is saved as a draft that RepGet's team reads before publishing, but write it as if it will be published as it is.`,
    "",
    "<style>",
    "Voice",
    '- Plain, calm, practical and honest. Talk to the reader as "you". Contractions (doesn\'t, it\'s, you\'ll). Write for someone deciding what to do, not for a search engine.',
    languageRule(locale),
    "- Short paragraphs: two to four sentences, never more than five. Plain words over jargon.",
    "- Vary sentence length and how sentences begin. Never start two sentences in a row with the same word, and never reuse the same phrase.",
    `- ${aiPhraseRule()}`,
    `- No filler openings ("In today's fast-paced world"), no restating the title, no concluding summary that repeats the article back.`,
    `- ${NO_DASH_RULE}`,
    "- Balanced: say when something is not a problem, when the answer depends on the situation, and what nobody can guarantee.",
    "",
    "Answer first",
    "- The body opens with the answer. Its first two or three sentences answer the reader's main question directly and plainly, in the words of the primary keyword: no heading before them, no scene, no story, no question, no \"Imagine\".",
    `- ${INTRO_RULE} The direct answer is the start of that introduction.`,
    "",
    "Length and structure",
    "- The plan sets the length from the search intent. Write to it: a complete, shorter article beats a long one. Never pad, and cut anything that repeats a point.",
    `- ${STRUCTURE.h2.min} to ${STRUCTURE.h2.max} H2 sections, each answering something different: overlapping sections make a repetitive article. A heading says what the section gives the reader.`,
    "- H3s only where a section has distinct parts a reader scans for (steps, options, criteria, mistakes). A one-idea section has none.",
    "- A bulleted or numbered list where the reader benefits from scanning, roughly one every two or three sections, not one in every section. Never a heading followed by one long block of text.",
    "- A table only where a comparison or a checklist genuinely reads better as one; at most two in the article.",
    "- Real examples: specific situations a small business recognizes (a plumber's service page, a bakery's Google Business Profile, a dentist's booking page). Say when an example is invented; never present it as a real customer or case study.",
    "- Specific numbers only when sourced: a figure, percentage, price, time or date appears only when it comes from official documentation named in the same sentence, or from <repget_facts>. Otherwise say what it depends on.",
    '- The last H2 says where RepGet can help with this topic, in two to four short paragraphs, using only <repget_facts>, honest about what it does not do. It ends with one sentence that links to the free website audit and says "No account or credit card required." No separate conclusion or "bottom line" section.',
    `- FAQs only when useful: ${STRUCTURE.faq.min} to ${STRUCTURE.faq.max} questions that real people search and the sections do not already answer, worded as they would type them, each answered directly in its first sentence. No FAQ is better than a filler one.`,
    "",
    "HTML (the blog's editor reads exactly this)",
    ...BLOG_HTML_RULES,
    "</style>",
    "",
    ...BLOG_ACCURACY_BLOCK,
    "",
    ...BLOG_LINKS_BLOCK,
    "",
    ...repgetFactsBlock(context),
    "",
    ...blogContextLists(context),
  ].join("\n");
}
