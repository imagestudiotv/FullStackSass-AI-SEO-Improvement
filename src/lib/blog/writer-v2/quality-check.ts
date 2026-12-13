import * as cheerio from "cheerio";

import { aiPhrasesIn } from "./ai-phrases";
import { splitBlocks } from "./blocks";
import type { LengthPlan } from "./length-plan";

/**
 * The automatic quality check of the new blog writer (Daniel, 2026-12-12:
 * RepGet's own posts must read like the best customer articles, not long and
 * AI-like). It runs on every draft before it is saved; a failing draft gets
 * ONE targeted rewrite of only what failed (lib/blog/writer-v2/write.ts
 * fixDraftV2), is checked again, and is saved as a draft for a person to
 * read whatever the result - the check never publishes anything.
 *
 * The rules, each with the blocks of the body it found the problem in
 * (lib/blog/writer-v2/blocks.ts: 0 is the opening, then one per H2 section),
 * so the rewrite sends only those:
 *  - ai_phrases         a word or phrase from lib/blog/writer-v2/ai-phrases.ts
 *                       (English posts only);
 *  - repeated_phrases   the same six words, three times or more;
 *  - sentence_openings  the same two opening words on many sentences, or three
 *                       sentences in a row that start with the same word;
 *  - headings           H2 sections outside 5 to 9 (the writer is asked for 6 to 8);
 *  - paragraph_length   a paragraph over 90 words or 5 sentences;
 *  - faq_count          more than 4 FAQs;
 *  - faq_questions      an FAQ that is not a question, or repeats a heading;
 *  - word_count         the body more than 20% off its planned length;
 *  - direct_answer      no short answer, or an opening that does not answer
 *                       the question in its first sentences (a scene, a
 *                       question, "Imagine...", or none of the keyword's words).
 *
 * Pure: HTML in, a verdict out. The verdict is stored with the post's run
 * (blog_autopilot_runs.detail.quality) and shown as a badge in Admin -> Blog.
 */

export const QUALITY_RULES = [
  "ai_phrases",
  "repeated_phrases",
  "sentence_openings",
  "headings",
  "paragraph_length",
  "faq_count",
  "faq_questions",
  "word_count",
  "direct_answer",
] as const;
export type QualityRule = (typeof QUALITY_RULES)[number];

export const QUALITY_LIMITS = {
  h2: { min: 5, max: 9 },
  faqMax: 4,
  paragraphWords: 90,
  paragraphSentences: 5,
  /** A phrase of this many words... */
  repeatWords: 6,
  /** ...this many times or more. */
  repeatTimes: 3,
  /** The same two opening words on at least this many sentences (or 6% of them, if more). */
  openingTimes: 4,
  openingShare: 0.06,
  /** The opening's first sentences that must answer. */
  answerSentences: 3,
} as const;

export type QualityIssue = {
  rule: QualityRule;
  /** For the administrator, and for the rewrite: what is wrong, specifically. */
  message: string;
  /** The body's blocks it is in (0 the opening, then each H2 section). */
  blocks: number[];
  /** Fields outside the body it is in. */
  fields?: ("shortAnswer" | "faqs")[];
};

export type QualityCheck = {
  version: 1;
  passed: boolean;
  checkedAt: string;
  issues: QualityIssue[];
  metrics: { words: number; target: number; h2: number; faqs: number; longestParagraph: number };
  /** Set once the targeted rewrite ran: what the first check found. */
  firstPass?: { passed: boolean; issues: QualityIssue[] };
};

export type QualityInput = {
  bodyHtml: string;
  shortAnswer: string;
  faqs: { question: string; answer: string }[];
  primaryKeyword: string;
  length: LengthPlan;
  /** The post's language; the phrase list is English only. */
  locale?: string;
  now?: Date;
};

/** Small words that say nothing on their own: not counted as the keyword's words. */
const STOPWORDS = new Set(
  "a an and are as at be by can do does for from how i in is it of on or the to what when where which who why with you your vs versus".split(" "),
);

const HOOK = /^(?:imagine\b|picture this\b|have you ever\b|ever wondered\b|let['’]s\b|if you['’]ve ever\b|in today['’]s\b|when it comes to\b|welcome\b|you['’]re not alone\b|we['’]ve all\b|so you\b|it['’]s (?:monday|a busy|late)\b)/i;

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
const countWords = (text: string) => words(text).length;
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** Sentences of plain text: cut after . ! ? followed by a space and a capital, a digit or a quote. */
export function sentencesOf(text: string): string[] {
  return oneLine(text)
    .split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“(])/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => countWords(sentence) > 0);
}

const plain = (html: string) => oneLine(cheerio.load(html, null, false).root().text());

/** The text a block is read for: its paragraphs and list items, not its headings or tables. */
function proseOf(html: string): { paragraphs: string[]; sentences: string[]; text: string } {
  const $ = cheerio.load(html, null, false);
  const paragraphs = $("p")
    .toArray()
    .filter((el) => $(el).parents("td, th, table").length === 0)
    .map((el) => oneLine($(el).text()))
    .filter(Boolean);
  // List items without a <p> of their own still have sentences.
  const loose = $("li")
    .toArray()
    .filter((el) => $(el).find("p").length === 0)
    .map((el) => oneLine($(el).text()))
    .filter(Boolean);
  const prose = [...paragraphs, ...loose];
  return { paragraphs, sentences: prose.flatMap(sentencesOf), text: oneLine($.root().text()) };
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : 0;
};

const quoteList = (items: string[], max = 3) => `${items.slice(0, max).map((item) => `"${item}"`).join(", ")}${items.length > max ? ` and ${items.length - max} more` : ""}`;

/** Runs every rule; `passed` when none found anything. */
export function checkBlogQuality(input: QualityInput): QualityCheck {
  const blocks = splitBlocks(input.bodyHtml);
  const read = blocks.map((block) => ({ ...block, ...proseOf(block.html), words: countWords(plain(block.html)) }));
  const issues: QualityIssue[] = [];
  const english = !input.locale || input.locale === "en";
  const totalWords = read.reduce((sum, block) => sum + block.words, 0);
  const h2 = blocks.length - 1;

  /* --- AI phrases ------------------------------------------------------- */
  if (english) {
    const found = new Set<string>();
    const where: number[] = [];
    for (const block of read) {
      const phrases = aiPhrasesIn(block.text);
      if (phrases.length) where.push(block.index);
      for (const phrase of phrases) found.add(phrase);
    }
    const fields: ("shortAnswer" | "faqs")[] = [];
    const inShort = aiPhrasesIn(input.shortAnswer);
    if (inShort.length) fields.push("shortAnswer");
    const inFaqs = input.faqs.flatMap((faq) => aiPhrasesIn(`${faq.question} ${plain(faq.answer)}`));
    if (inFaqs.length) fields.push("faqs");
    for (const phrase of [...inShort, ...inFaqs]) found.add(phrase);
    if (found.size > 0) {
      issues.push({ rule: "ai_phrases", message: `Uses phrases that read as AI-written: ${quoteList([...found], 6)}.`, blocks: where, ...(fields.length ? { fields } : {}) });
    }
  }

  /* --- Repeated phrases --------------------------------------------------- */
  {
    const keyword = words(input.primaryKeyword).join(" ");
    const counts = new Map<string, { times: number; blocks: Set<number> }>();
    for (const block of read) {
      for (const sentence of block.sentences) {
        // The keyword is meant to come back: each of its appearances breaks the phrase there.
        const line = ` ${words(sentence).join(" ")} `;
        const parts = keyword ? line.split(` ${keyword} `) : [line];
        for (const part of parts) {
          const tokens = part.split(" ").filter(Boolean);
          for (let i = 0; i + QUALITY_LIMITS.repeatWords <= tokens.length; i += 1) {
            const gram = tokens.slice(i, i + QUALITY_LIMITS.repeatWords);
            if (gram.every((token) => STOPWORDS.has(token))) continue;
            const key = gram.join(" ");
            const entry = counts.get(key) ?? { times: 0, blocks: new Set<number>() };
            entry.times += 1;
            entry.blocks.add(block.index);
            counts.set(key, entry);
          }
        }
      }
    }
    const repeated = [...counts.entries()].filter(([, entry]) => entry.times >= QUALITY_LIMITS.repeatTimes).sort((a, b) => b[1].times - a[1].times);
    if (repeated.length > 0) {
      const where = new Set<number>();
      for (const [, entry] of repeated) for (const index of entry.blocks) where.add(index);
      issues.push({
        rule: "repeated_phrases",
        message: `Repeats the same wording: ${repeated
          .slice(0, 3)
          .map(([phrase, entry]) => `"${phrase}" (${entry.times} times)`)
          .join(", ")}${repeated.length > 3 ? ` and ${repeated.length - 3} more` : ""}.`,
        blocks: [...where].sort((a, b) => a - b),
      });
    }
  }

  /* --- Sentence openings ------------------------------------------------- */
  {
    const all = read.flatMap((block) => block.sentences.map((sentence) => ({ block: block.index, opening: words(sentence).slice(0, 2).join(" "), first: words(sentence)[0] ?? "" })));
    const byOpening = new Map<string, Set<number>>();
    const counts = new Map<string, number>();
    for (const sentence of all) {
      if (!sentence.opening.includes(" ")) continue;
      counts.set(sentence.opening, (counts.get(sentence.opening) ?? 0) + 1);
      byOpening.set(sentence.opening, (byOpening.get(sentence.opening) ?? new Set()).add(sentence.block));
    }
    const limit = Math.max(QUALITY_LIMITS.openingTimes, Math.ceil(all.length * QUALITY_LIMITS.openingShare));
    const often = [...counts.entries()].filter(([, times]) => times >= limit).sort((a, b) => b[1] - a[1]);
    const where = new Set<number>();
    for (const [opening] of often) for (const index of byOpening.get(opening) ?? []) where.add(index);
    const runs: string[] = [];
    for (let i = 2; i < all.length; i += 1) {
      const [a, b, c] = [all[i - 2], all[i - 1], all[i]];
      if (a.first && a.first === b.first && b.first === c.first && a.block === c.block) {
        if (!runs.includes(c.first)) runs.push(c.first);
        where.add(c.block);
      }
    }
    if (often.length > 0 || runs.length > 0) {
      const parts = [
        often.length ? `${often.length === 1 ? "one opening is" : "openings are"} used again and again (${often.slice(0, 3).map(([opening, times]) => `"${opening}..." ${times} times`).join(", ")})` : "",
        runs.length ? `three sentences in a row start with ${quoteList(runs.map((word) => `${word}...`), 3)}` : "",
      ].filter(Boolean);
      issues.push({ rule: "sentence_openings", message: `Sentences start the same way: ${parts.join("; ")}.`, blocks: [...where].sort((a, b) => a - b) });
    }
  }

  /* --- Headings ---------------------------------------------------------- */
  if (h2 < QUALITY_LIMITS.h2.min || h2 > QUALITY_LIMITS.h2.max) {
    issues.push({
      rule: "headings",
      message: `Has ${h2} H2 section${h2 === 1 ? "" : "s"}; the new style has about 6 to 8 (${QUALITY_LIMITS.h2.min} to ${QUALITY_LIMITS.h2.max} pass).`,
      blocks: read.map((block) => block.index),
    });
  }

  /* --- Paragraph length -------------------------------------------------- */
  let longestParagraph = 0;
  {
    const where = new Set<number>();
    let long = 0;
    for (const block of read) {
      for (const paragraph of block.paragraphs) {
        const count = countWords(paragraph);
        longestParagraph = Math.max(longestParagraph, count);
        if (count > QUALITY_LIMITS.paragraphWords || sentencesOf(paragraph).length > QUALITY_LIMITS.paragraphSentences) {
          long += 1;
          where.add(block.index);
        }
      }
    }
    if (long > 0) {
      issues.push({
        rule: "paragraph_length",
        message: `${long} paragraph${long === 1 ? " is" : "s are"} too long (over ${QUALITY_LIMITS.paragraphWords} words or ${QUALITY_LIMITS.paragraphSentences} sentences).`,
        blocks: [...where].sort((a, b) => a - b),
      });
    }
  }

  /* --- FAQs -------------------------------------------------------------- */
  if (input.faqs.length > QUALITY_LIMITS.faqMax) {
    issues.push({ rule: "faq_count", message: `Has ${input.faqs.length} FAQs; at most ${QUALITY_LIMITS.faqMax}, and only questions the article does not already answer.`, blocks: [], fields: ["faqs"] });
  }
  {
    const headings = new Set(blocks.filter((block) => block.heading).map((block) => words(block.heading ?? "").join(" ")));
    const bad = input.faqs
      .map((faq) => oneLine(faq.question))
      .filter((question) => !question.endsWith("?") || headings.has(words(question).join(" ")));
    if (bad.length > 0) {
      issues.push({ rule: "faq_questions", message: `FAQs that are not real questions, or repeat a heading: ${quoteList(bad)}.`, blocks: [], fields: ["faqs"] });
    }
  }

  /* --- Length ------------------------------------------------------------ */
  if (totalWords < input.length.range.min || totalWords > input.length.range.max) {
    const sections = read.filter((block) => block.index > 0);
    const middle = median(sections.map((block) => block.words));
    const tooLong = totalWords > input.length.range.max;
    const chosen = sections.filter((block) => (tooLong ? block.words >= middle : block.words <= middle)).map((block) => block.index);
    issues.push({
      rule: "word_count",
      message: `Is ${totalWords.toLocaleString("en-US")} words; the plan is about ${input.length.words.toLocaleString("en-US")} (${input.length.range.min.toLocaleString("en-US")} to ${input.length.range.max.toLocaleString("en-US")} pass). ${tooLong ? `Cut about ${(totalWords - input.length.words).toLocaleString("en-US")} words` : `Add about ${(input.length.words - totalWords).toLocaleString("en-US")} words of concrete detail`}.`,
      blocks: chosen,
    });
  }

  /* --- A direct answer first --------------------------------------------- */
  {
    const problems: string[] = [];
    const fields: ("shortAnswer" | "faqs")[] = [];
    if (!oneLine(input.shortAnswer)) {
      problems.push("the short answer is empty");
      fields.push("shortAnswer");
    }
    const opening = read[0];
    const first = opening.sentences.slice(0, QUALITY_LIMITS.answerSentences);
    if (first.length === 0) {
      problems.push("there is no opening before the first heading");
    } else {
      if (first[0].endsWith("?")) problems.push("the first sentence is a question, not the answer");
      else if (HOOK.test(first[0])) problems.push(`the first sentence sets a scene ("${first[0].split(" ").slice(0, 4).join(" ")}...") instead of answering`);
      const wanted = [...new Set(words(input.primaryKeyword).filter((word) => word.length > 2 && !STOPWORDS.has(word)))];
      if (wanted.length > 0) {
        const said = new Set(words(first.join(" ")).map((word) => word.slice(0, 5)));
        const met = wanted.filter((word) => said.has(word.slice(0, 5))).length;
        if (met / wanted.length < 0.5) problems.push(`the first ${first.length === 1 ? "sentence does" : `${first.length} sentences do`} not mention what the article is about ("${input.primaryKeyword}")`);
      }
    }
    if (problems.length > 0) {
      issues.push({
        rule: "direct_answer",
        message: `Does not answer first: ${problems.join("; ")}.`,
        blocks: problems.some((problem) => !problem.startsWith("the short answer")) ? [0] : [],
        ...(fields.length ? { fields } : {}),
      });
    }
  }

  return {
    version: 1,
    passed: issues.length === 0,
    checkedAt: (input.now ?? new Date()).toISOString(),
    issues,
    metrics: { words: totalWords, target: input.length.words, h2, faqs: input.faqs.length, longestParagraph },
  };
}

/** A stored verdict, read defensively; null for anything else (a post written before the check). */
export function readQualityCheck(value: unknown): QualityCheck | null {
  if (!value || typeof value !== "object") return null;
  const check = value as Partial<QualityCheck>;
  if (check.version !== 1 || typeof check.passed !== "boolean" || !Array.isArray(check.issues)) return null;
  const issues = check.issues.filter(
    (issue): issue is QualityIssue => Boolean(issue) && typeof issue === "object" && (QUALITY_RULES as readonly string[]).includes(issue.rule) && typeof issue.message === "string",
  );
  const metrics = (check.metrics ?? {}) as Partial<QualityCheck["metrics"]>;
  const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  return {
    version: 1,
    passed: check.passed,
    checkedAt: typeof check.checkedAt === "string" ? check.checkedAt : "",
    issues: issues.map((issue) => ({ ...issue, blocks: Array.isArray(issue.blocks) ? issue.blocks.filter(Number.isInteger) : [] })),
    metrics: { words: number(metrics.words), target: number(metrics.target), h2: number(metrics.h2), faqs: number(metrics.faqs), longestParagraph: number(metrics.longestParagraph) },
    ...(check.firstPass && typeof check.firstPass === "object" ? { firstPass: { passed: Boolean(check.firstPass.passed), issues: Array.isArray(check.firstPass.issues) ? check.firstPass.issues : [] } } : {}),
  };
}

/** Short names for the badge's list. */
export const RULE_LABELS: Record<QualityRule, string> = {
  ai_phrases: "AI phrases",
  repeated_phrases: "Repeated wording",
  sentence_openings: "Same sentence openings",
  headings: "Heading count",
  paragraph_length: "Long paragraphs",
  faq_count: "Too many FAQs",
  faq_questions: "FAQ questions",
  word_count: "Length",
  direct_answer: "No direct answer",
};
