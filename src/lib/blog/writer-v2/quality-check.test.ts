import { describe, expect, it } from "vitest";

import { ANSWER, articleBody, KEYWORD, paragraph, SHORT_ANSWER, sentence } from "@/test/blog-writer-v2";

import { aiPhrasesIn } from "./ai-phrases";
import { checkBlogQuality, readQualityCheck, sentencesOf, type QualityInput } from "./quality-check";

/** The new blog writer's quality check (Daniel, 2026-12-12): each rule on its own. */

const LENGTH = { words: 1_300, range: { min: 1_040, max: 1_560 } };
const input = (overrides: Partial<QualityInput> = {}): QualityInput => ({
  bodyHtml: articleBody(),
  shortAnswer: SHORT_ANSWER,
  faqs: [
    { question: "How long does local SEO take for a plumber?", answer: `<p>${sentence()}</p>` },
    { question: "Do plumbers need a website for local SEO?", answer: `<p>${sentence()}</p>` },
  ],
  primaryKeyword: KEYWORD,
  length: LENGTH,
  now: new Date("2026-12-12T10:00:00Z"),
  ...overrides,
});
const rules = (value: QualityInput) => checkBlogQuality(value).issues.map((issue) => issue.rule);

describe("a clean article", () => {
  it("passes, with its figures", () => {
    const check = checkBlogQuality(input());
    expect(check.issues).toEqual([]);
    expect(check.passed).toBe(true);
    expect(check.version).toBe(1);
    expect(check.checkedAt).toBe("2026-12-12T10:00:00.000Z");
    expect(check.metrics.h2).toBe(7);
    expect(check.metrics.faqs).toBe(2);
    expect(check.metrics.target).toBe(1_300);
    expect(check.metrics.words).toBeGreaterThan(1_040);
    expect(check.metrics.words).toBeLessThan(1_560);
  });
});

describe("AI phrases", () => {
  it("are found as whole words in any case and apostrophe, not inside other words", () => {
    expect(aiPhrasesIn("Let’s DIVE INTO the data. It's worth noting this. Time to dive into it.")).toEqual(["let's dive", "it's worth noting", "dive into"]);
    expect(aiPhrasesIn("The realm of options")).toEqual(["realm"]);
    // "realms" or "unlocked" are other words; "landscaper" is not "landscape of".
    expect(aiPhrasesIn("Two realms, an unlocked door, a landscaper")).toEqual([]);
  });

  it("fail the check in the body, the short answer or the FAQs, naming where", () => {
    const body = articleBody({ extra: (n) => (n === 3 ? "<p>Good reviews will supercharge your calls this month.</p>" : "") });
    const check = checkBlogQuality(input({ bodyHtml: body, shortAnswer: `${SHORT_ANSWER} Let us delve deeper.`, faqs: [{ question: "Is it seamless?", answer: "<p>Mostly yes.</p>" }] }));
    const issue = check.issues.find((entry) => entry.rule === "ai_phrases");
    expect(issue?.message).toContain('"supercharge"');
    expect(issue?.message).toContain('"delve"');
    expect(issue?.message).toContain('"seamless"');
    expect(issue?.blocks).toEqual([3]);
    expect(issue?.fields).toEqual(["shortAnswer", "faqs"]);
  });

  it("are checked only in English posts", () => {
    const body = articleBody({ extra: (n) => (n === 2 ? "<p>Una frase con leverage dentro.</p>" : "") });
    expect(rules(input({ bodyHtml: body, locale: "it" }))).not.toContain("ai_phrases");
    expect(rules(input({ bodyHtml: body }))).toContain("ai_phrases");
  });
});

describe("repeated wording", () => {
  it("fails when the same six words come back three times", () => {
    const repeat = "<p>Plumbers who answer the phone first win the job most weeks here.</p>";
    const body = articleBody({ extra: (n) => (n <= 3 ? repeat.replace("weeks", `weeks q${n}z`) : "") });
    const issue = checkBlogQuality(input({ bodyHtml: body })).issues.find((entry) => entry.rule === "repeated_phrases");
    expect(issue?.message).toContain('"plumbers who answer the phone first" (3 times)');
    expect(issue?.blocks).toEqual([1, 2, 3]);
  });

  it("lets the keyword come back as often as it needs", () => {
    const body = articleBody({ extra: (n) => (n <= 4 ? `<p>Here local seo for plumbers matters q${n}k.</p>` : "") });
    expect(rules(input({ bodyHtml: body }))).not.toContain("repeated_phrases");
  });
});

describe("sentence openings", () => {
  it("fails when many sentences open with the same two words (4, or 6% of the sentences if more)", () => {
    const body = articleBody({ extra: (n) => (n <= 5 ? `<p>You should check q${n}m first. ${sentence()} You should test q${n}n later.</p>` : "") });
    const issue = checkBlogQuality(input({ bodyHtml: body })).issues.find((entry) => entry.rule === "sentence_openings");
    expect(issue?.message).toContain('"you should..." 10 times');
    expect(issue?.blocks).toEqual([1, 2, 3, 4, 5]);
  });

  it("fails on three sentences in a row starting with the same word", () => {
    const body = articleBody({ extra: (n) => (n === 2 ? "<p>This helps q1r. This costs q2r. This works q3r.</p>" : "") });
    const issue = checkBlogQuality(input({ bodyHtml: body })).issues.find((entry) => entry.rule === "sentence_openings");
    expect(issue?.message).toContain('"this..."');
    expect(issue?.blocks).toEqual([2]);
  });
});

describe("structure", () => {
  it("fails with too few or too many sections, and sends the whole body", () => {
    const few = checkBlogQuality(input({ bodyHtml: articleBody({ sections: 4, paragraphs: 9 }) }));
    expect(few.issues.find((issue) => issue.rule === "headings")?.blocks).toEqual([0, 1, 2, 3, 4]);
    expect(rules(input({ bodyHtml: articleBody({ sections: 12, paragraphs: 3 }) }))).toContain("headings");
    expect(rules(input({ bodyHtml: articleBody({ sections: 9, paragraphs: 4 }) }))).not.toContain("headings");
  });

  it("fails on a paragraph over 90 words or 5 sentences, but not on a table", () => {
    const long = articleBody({ extra: (n) => (n === 4 ? paragraph(6) : "") });
    const issue = checkBlogQuality(input({ bodyHtml: long })).issues.find((entry) => entry.rule === "paragraph_length");
    expect(issue?.message).toBe("1 paragraph is too long (over 90 words or 5 sentences).");
    expect(issue?.blocks).toEqual([4]);
    const table = articleBody({ extra: (n) => (n === 4 ? `<table><tr><td>${paragraph(7)}</td></tr></table>` : "") });
    expect(rules(input({ bodyHtml: table }))).not.toContain("paragraph_length");
  });

  it("fails on more than 4 FAQs, and on FAQs that are not questions or repeat a heading", () => {
    const faq = (question: string) => ({ question, answer: "<p>Yes.</p>" });
    const five = checkBlogQuality(input({ faqs: ["A?", "B?", "C?", "D?", "E?"].map((q) => faq(`Question ${q}`)) }));
    expect(five.issues.find((issue) => issue.rule === "faq_count")?.fields).toEqual(["faqs"]);
    const bad = checkBlogQuality(input({ faqs: [faq("Pricing for plumbers"), faq("Section 2 heading h2x?")] }));
    expect(bad.issues.find((issue) => issue.rule === "faq_questions")?.message).toContain('"Pricing for plumbers", "Section 2 heading h2x?"');
    expect(rules(input({ faqs: [] }))).toEqual([]);
  });
});

describe("length", () => {
  it("fails a body far past the planned length, sending the longer sections", () => {
    const body = articleBody({ extra: (n) => (n === 2 || n === 6 ? Array.from({ length: 10 }, () => paragraph()).join("") : "") });
    const issue = checkBlogQuality(input({ bodyHtml: body })).issues.find((entry) => entry.rule === "word_count");
    expect(issue?.message).toMatch(/^Is 1,\d{3} words; the plan is about 1,300 \(1,040 to 1,560 pass\)\. Cut about \d+ words\.$/);
    expect(issue?.blocks).toContain(2);
    expect(issue?.blocks).toContain(6);
  });

  it("fails a body far short of it", () => {
    const issue = checkBlogQuality(input({ bodyHtml: articleBody({ paragraphs: 2 }) })).issues.find((entry) => entry.rule === "word_count");
    expect(issue?.message).toContain("Add about");
  });
});

describe("a direct answer first", () => {
  const opening = (html: string) => articleBody({ opening: html });

  it("fails an opening that is a question, a scene or off the topic", () => {
    const message = (html: string) => checkBlogQuality(input({ bodyHtml: opening(html) })).issues.find((issue) => issue.rule === "direct_answer")?.message ?? "";
    expect(message(`<p>Is local SEO for plumbers worth it? ${ANSWER}</p>`)).toContain("the first sentence is a question");
    expect(message(`<p>Imagine it is Monday and the phone is quiet. ${ANSWER}</p>`)).toContain('sets a scene ("Imagine it is Monday...")');
    expect(message("<p>Marketing is hard for every small trade. Budgets are tight. Time is short.</p>")).toContain('do not mention what the article is about ("local seo for plumbers")');
    expect(message(`<p>${ANSWER}</p>`)).toBe("");
  });

  it("fails with no opening or an empty short answer, naming the field", () => {
    const none = checkBlogQuality(input({ bodyHtml: articleBody({ opening: "" }), shortAnswer: " " })).issues.find((issue) => issue.rule === "direct_answer");
    expect(none?.message).toBe("Does not answer first: the short answer is empty; there is no opening before the first heading.");
    expect(none?.blocks).toEqual([0]);
    expect(none?.fields).toEqual(["shortAnswer"]);
  });
});

describe("helpers", () => {
  it("cut sentences at their ends, not inside numbers or abbreviations followed by lower case", () => {
    expect(sentencesOf("It costs $1.50 a day. Most owners pay e.g. less. 3 calls came in!")).toEqual(["It costs $1.50 a day.", "Most owners pay e.g. less.", "3 calls came in!"]);
  });

  it("read a stored verdict back, and nothing else", () => {
    const check = checkBlogQuality(input());
    expect(readQualityCheck(JSON.parse(JSON.stringify(check)))).toEqual(check);
    expect(readQualityCheck({ version: 2, passed: true, issues: [] })).toBeNull();
    expect(readQualityCheck(null)).toBeNull();
    expect(readQualityCheck({ version: 1, passed: false, issues: [{ rule: "made_up", message: "x" }, { rule: "headings", message: "y" }] })?.issues).toEqual([{ rule: "headings", message: "y", blocks: [] }]);
  });
});
