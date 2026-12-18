import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
  The TL;DR survives every full rewrite (18 Dec 2026): two articles written
  with "Lower-cost" and "Safer articles" lost theirs in the length or format
  correction and the evidence correction. Each rewrite is told to keep it, and
  a TL;DR it drops anyway is put back in code. Every request is mocked.
*/
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: mocks.create } },
  isAiConfigured: () => true,
}));

import type { ArticleTask } from "@/lib/ai/article-tasks";
import { keepTldr } from "./article-blocks";
import { FREE_WORDS } from "./article-length";
import { correctResearchDraft } from "./evidence-correction";
import { correctArticleFormat, type FormatPlan } from "./format";
import type { ArticleBrief } from "./generate";
import { correctArticleLength } from "./length-correction";
import type { ResearchBrief } from "./research-types";
import { keepTldrRule } from "./structure-rules";

const TASKS: ArticleTask[] = ["evidence_correction", "format_correction", "length_correction"];

const quote = "Official documentation explains how to verify ownership of a website in a few steps.";
const research: ResearchBrief = {
  version: 1, status: "ready", mode: "on", checkedAt: "2026-12-18", question: "How to verify a website?", intent: "informational",
  businessAngle: "Website setup", subquestions: ["What is verification?"],
  sources: [{ id: "S1", url: "https://example.org/guide", title: "Guide", excerpt: quote, retrievedAt: "2026-12-18T00:00:00Z" }],
  claims: [{ sourceId: "S1", text: quote, quote }], warnings: [], quality: { checked: true, issues: ["The opening promises results no source supports."] },
};
const brief: ArticleBrief = {
  title: "Verify a website", targetKeyword: "website verification", intent: "informational", relatedKeywords: [],
  brandName: "Brightframe Studio", industry: "Web design", country: "Italy", language: "English", description: "A small web studio.",
  targetAudience: "Small businesses", services: ["Web design"], customInstructions: null, articleInstructions: null, tone: null, avoid: null,
  vocabulary: null, usps: [], facts: [], socialLinks: [], backlink: null, articleStyle: "expert", targetWordCount: 900, wordRange: FREE_WORDS,
  internalLinkTarget: 3, tableOfContents: true, authorPerspective: false, mentionSimilarProducts: false, comparisonTable: true, tableCount: 1,
  faqSection: true, imageStyle: null, imageBrief: null, imageInstructions: null, research, articleTldr: true,
};
const guarded: ArticleBrief = {
  ...brief, guarded: true, offers: [], voice: { person: "we", basis: "setting" },
  seller: {
    ownNames: ["Brightframe Studio"], ownHosts: ["brightframe.example"], industry: "Web design", services: ["Web design"], country: "Italy", language: "English",
    area: null, places: [], servesWidely: false, competitors: [], allowedCompetitors: [],
  },
};
const off: ArticleBrief = { ...brief, articleTldr: false };

const intro = "<p>Verifying a website shows search engines that it is yours.</p>";
const tldr = "<h2>TL;DR</h2><ul><li>Choose one method.</li><li>Confirm it in the settings.</li></ul>";
const steps = (n: number) => `<p>${"Open the settings of your site, choose a method and confirm it. ".repeat(n)}</p>`;
const body = (n: number) => `<h2>How it works</h2>${steps(n)}<h2>Methods</h2>${steps(n)}`;
const withTldr = (n: number) => `${intro}${tldr}${body(n)}`;
const withoutTldr = (n: number) => `${intro}${body(n)}`;

const reply = (text: string) => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 100, output_tokens: 50 } });
const whole = (html: string) => reply(JSON.stringify({ bodyHtml: html }));
const edits = (list: { find: string; replace: string }[]) => reply(JSON.stringify({ edits: list, rewriteNeeded: false }));
const systemOf = (index: number) => (mocks.create.mock.calls[index]![0] as { system: string }).system;
const RULE = /keep that section, its heading text and its list/;

const plan: FormatPlan = { format: "how_to", minItems: null, basis: "serp", results: 5 };
const review = { delivers: false, items: null, problems: ["The steps come too late."] };

beforeEach(() => {
  for (const task of TASKS) vi.stubEnv(`ARTICLE_MODEL_${task.toUpperCase()}`, "");
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

/** The TL;DR section's place: after the intro, before the first other section. */
function tldrAt(html: string): number {
  return html.search(/<h2[^>]*>TL;DR<\/h2>/);
}

describe("keepTldr", () => {
  it("puts a dropped TL;DR back after the intro, before the first section", () => {
    const kept = keepTldr(withTldr(2), withoutTldr(2), { enabled: true });
    expect(tldrAt(kept)).toBeGreaterThan(kept.indexOf(intro));
    expect(tldrAt(kept)).toBeLessThan(kept.indexOf("<h2>How it works</h2>"));
    expect(kept).toContain("<li>Choose one method.</li><li>Confirm it in the settings.</li>");
  });

  it("changes nothing when the rewrite kept it, even with corrected points", () => {
    const corrected = withTldr(2).replace("Choose one method.", "Choose one of the methods.");
    expect(keepTldr(withTldr(2), corrected, { enabled: true })).toBe(corrected);
  });

  it("adds nothing with the TL;DR off, or when the draft had none", () => {
    expect(keepTldr(withTldr(2), withoutTldr(2), { enabled: false })).toBe(withoutTldr(2));
    expect(keepTldr(withoutTldr(2), withoutTldr(1), { enabled: true })).toBe(withoutTldr(1));
  });

  it("is idempotent and finds a marked TL;DR too", () => {
    const marked = withTldr(2).replace("<h2>TL;DR</h2>", '<h2 id="article-tldr">TL;DR</h2>');
    const once = keepTldr(marked, withoutTldr(2), { enabled: true });
    expect(keepTldr(marked, once, { enabled: true })).toBe(once);
    expect(once.match(/article-tldr/g)).toHaveLength(1);
  });

  it("appends it to an answer with no section at all", () => {
    expect(keepTldr(withTldr(1), intro, { enabled: true })).toMatch(/<\/p><h2[^>]*>TL;DR<\/h2><ul>/);
  });
});

describe("the keep rule", () => {
  it("is said only with the TL;DR on; the length correction also hears it is never the part removed", () => {
    expect(keepTldrRule(off)).toBeNull();
    expect(keepTldrRule(brief)).toMatch(RULE);
    expect(keepTldrRule(brief)).not.toMatch(/never the part removed/);
    expect(keepTldrRule(brief, { length: true })).toMatch(/never the part removed/);
  });
});

describe("every full rewrite keeps the TL;DR", () => {
  it("the length correction: told to keep it, and a dropped one comes back", async () => {
    mocks.create.mockResolvedValueOnce(whole(withoutTldr(38)));
    const result = await correctArticleLength(withTldr(45), brief, FREE_WORDS);
    expect(systemOf(0)).toMatch(/never the part removed/);
    expect(tldrAt(result.bodyHtml)).toBeGreaterThan(0);
    expect(tldrAt(result.bodyHtml)).toBeLessThan(result.bodyHtml.indexOf("<h2>How it works</h2>"));
  });

  it("the format correction: told to keep it, and a dropped one comes back", async () => {
    mocks.create.mockResolvedValueOnce(whole(withoutTldr(8)));
    const result = await correctArticleFormat(withTldr(8), brief, plan, review);
    expect(systemOf(0)).toMatch(RULE);
    expect(tldrAt(result.bodyHtml)).toBeGreaterThan(0);
  });

  it("the evidence correction, plain and safer: told to keep it, and a dropped one comes back", async () => {
    for (const [index, given] of [brief, guarded].entries()) {
      mocks.create.mockResolvedValueOnce(whole(withoutTldr(8)));
      const result = await correctResearchDraft(withTldr(8), given, research);
      expect(systemOf(index)).toMatch(RULE);
      expect(tldrAt(result.bodyHtml)).toBeGreaterThan(0);
    }
  });

  it("the lower-cost edits: told to keep it, and edits that remove it are put right", async () => {
    // An edit that removes the TL;DR heading is refused (evidence-edits.ts) and asked for once more; the retry's answer keeps it.
    mocks.create.mockResolvedValueOnce(edits([{ find: tldr, replace: "" }]));
    mocks.create.mockResolvedValueOnce(edits([{ find: "Choose one method.", replace: "Choose one of the methods." }]));
    const result = await correctResearchDraft(withTldr(8), { ...brief, lowerCost: true }, research);
    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(systemOf(0)).toMatch(/Return only the edits/);
    expect(systemOf(0)).toMatch(RULE);
    expect(systemOf(1)).toMatch(RULE);
    expect(tldrAt(result.bodyHtml)).toBeGreaterThan(0);
    expect(result.bodyHtml).toContain("Choose one of the methods.");
  });

  it("an answer that keeps it is left as it is", async () => {
    const corrected = withTldr(8).replace("Choose one method.", "Choose one of the methods.");
    mocks.create.mockResolvedValueOnce(whole(corrected));
    const result = await correctArticleFormat(withTldr(8), brief, plan, review);
    expect(result.bodyHtml.match(/<h2>TL;DR<\/h2>/g)).toHaveLength(1);
    expect(result.bodyHtml).toContain("Choose one of the methods.");
  });

  it("with the TL;DR off: no rule and nothing added", async () => {
    mocks.create.mockResolvedValueOnce(whole(withoutTldr(8)));
    const result = await correctResearchDraft(withTldr(8), off, research);
    expect(systemOf(0)).not.toMatch(RULE);
    expect(result.bodyHtml).not.toContain("TL;DR");
  });
});
