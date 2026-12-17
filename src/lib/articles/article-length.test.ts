import { beforeEach, describe, expect, it, vi } from "vitest";

const ai = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: ai.create } },
  isAiConfigured: () => true,
}));

import { articleLength, FREE_WORDS, STANDARD_WORDS, wordsOutside } from "./article-length";
import { countWords, generateBody, generateOutline, type ArticleBrief } from "./generate";
import { correctArticleLength } from "./length-correction";

/** Word limits (client, 2026-12-17): Free articles of 800 to 1,000 words, a standard length for paid ones. */

describe("how long an article is", () => {
  it("on Free is 800 to 1,000 words, whatever the website has saved", () => {
    expect(FREE_WORDS).toEqual({ min: 800, max: 1000 });
    for (const chosen of [null, 300, 900, 5000]) expect(articleLength({ free: true, chosen })).toEqual({ targetWordCount: 900, wordRange: FREE_WORDS });
  });
  it("on a paid plan is the customer's number, or the standard when none is set", () => {
    expect(articleLength({ free: false, chosen: 2400 })).toEqual({ targetWordCount: 2400, wordRange: null });
    expect(articleLength({ free: false, chosen: null })).toEqual({ targetWordCount: STANDARD_WORDS, wordRange: null });
  });
  it("is outside its limits by so many words", () => {
    expect([799, 800, 1000, 1240].map((words) => wordsOutside(words, FREE_WORDS))).toEqual([1, 0, 0, 240]);
  });
});

const brief: ArticleBrief = {
  title: "Choosing a photo studio", targetKeyword: "photo studio", intent: "informational", relatedKeywords: [],
  brandName: "Brightframe Studio", industry: "Photography", country: "United Kingdom", language: "English", description: null, targetAudience: null,
  services: ["Portraits"], customInstructions: null, articleInstructions: null, tone: null, avoid: null, vocabulary: null, usps: [], facts: [],
  socialLinks: [], backlink: null, articleStyle: "expert", targetWordCount: 900, wordRange: FREE_WORDS, internalLinkTarget: 3, tableOfContents: true,
  authorPerspective: true, mentionSimilarProducts: true, comparisonTable: true, tableCount: 1, faqSection: true,
  imageStyle: null, imageBrief: null, imageInstructions: null,
};
const guarded: ArticleBrief = {
  ...brief, guarded: true, offers: [], voice: { person: "we", basis: "setting" },
  seller: {
    ownNames: ["Brightframe Studio"], ownHosts: ["brightframe.example"], industry: "Photography", services: ["Portraits"], country: "United Kingdom", language: "English",
    area: null, places: [], servesWidely: false, competitors: [], allowedCompetitors: [],
  },
};
const article = (sentences: number) => `<h2>How to choose</h2><p>${"Look at the light in the room first. ".repeat(sentences)}</p>`;
const reply = (text: string, stop = "end_turn") => ({ model: "m", stop_reason: stop, content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } });
const sent = (index: number) => {
  const request = ai.create.mock.calls[index]![0] as { system: string; messages: { content: string }[] };
  return `${request.system}\n${request.messages[0]!.content}`;
};
beforeEach(() => ai.create.mockReset());

describe.each([["the normal writer", brief], ["the writer of Safer articles", guarded]])("%s", (_name, input) => {
  const outline = { sections: [{ heading: "How to choose", subheadings: [], points: ["Light"] }], metaDescription: "Choose well", faq: [] };
  it("is told the limits, and no other length", async () => {
    ai.create.mockResolvedValueOnce(reply(JSON.stringify(outline))).mockResolvedValueOnce(reply(article(130)));
    await generateBody(input, await generateOutline(input));
    expect(sent(0) + sent(1)).toContain("between 800 and 1,000 words");
    expect(sent(1)).toContain("between 800 and 1,000 words");
    expect(sent(1)).not.toMatch(/1,200-2,000 words|aim for about 900 words/i);
  });
  it("keeps the customer's number on a paid plan", async () => {
    ai.create.mockResolvedValueOnce(reply(article(130)));
    await generateBody({ ...input, wordRange: null, targetWordCount: 2400 }, outline);
    expect(sent(0)).toMatch(/2,?400 words/);
    expect(sent(0)).not.toContain("between 800 and 1,000 words");
  });
  it("is asked once to bring a long article inside the limits", async () => {
    const long = article(200);
    ai.create.mockResolvedValueOnce(reply(JSON.stringify({ bodyHtml: article(120) })));
    const fixed = await correctArticleLength(long, input, FREE_WORDS);
    expect(ai.create).toHaveBeenCalledTimes(1);
    expect(sent(0)).toContain("It is too long");
    expect(wordsOutside(fixed.wordCount, FREE_WORDS)).toBe(0);
    expect(fixed.bodyHtml).toMatch(/first\. ?<\/p>$/);
  });
});

describe("a length correction that may not be used", () => {
  const long = article(200);
  it.each<[string, () => ReturnType<typeof reply>, RegExp]>([
    ["cut off mid-sentence", () => reply(JSON.stringify({ bodyHtml: article(120) }), "max_tokens"), /did not finish/],
    ["no closer to the limits", () => reply(JSON.stringify({ bodyHtml: article(201) })), /no closer/],
    ["not a whole article", () => reply(JSON.stringify({ bodyHtml: "<p>Short.</p>" })), /incomplete article/],
  ])("%s", async (_name, answer, reason) => {
    ai.create.mockResolvedValueOnce(answer());
    await expect(correctArticleLength(long, brief, FREE_WORDS)).rejects.toThrow(reason);
    expect(countWords(long)).toBeGreaterThan(1000);
  });
  it("keeps a link the article must carry", async () => {
    const backlink = { url: "https://partner.example/guide", anchorText: "guide" } as ArticleBrief["backlink"];
    ai.create.mockResolvedValueOnce(reply(JSON.stringify({ bodyHtml: article(120) })));
    await expect(correctArticleLength(`${long}<p>See the <a href="https://partner.example/guide">guide</a>.</p>`, { ...brief, backlink }, FREE_WORDS)).rejects.toThrow(/required link/);
  });
});
