import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
  "Lower-cost articles", step 2 (owner, 2026-12-18): the evidence correction
  as edits, firm word limits, the outline and the short texts on the cheaper
  model. Every request is mocked: no model is asked anything. With the
  setting off, every request must be the one made without it.
*/
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: mocks.create } },
  isAiConfigured: () => true,
}));

import { LOWER_COST_MODEL, QUALITY_WRITER_MODEL, type ArticleTask, type MeasureAi } from "@/lib/ai/article-tasks";
import { QUICK_EFFORT } from "@/lib/ai/thinking";
import { describeArticleScene, describeBodyScenes } from "@/lib/images/scene";
import { ServicePausedError } from "@/lib/spending/services";
import { articleLength, FREE_WORDS, rangeInstruction } from "./article-length";
import { writeBannerWords } from "./blocks/banner-text";
import { planVisualBlocks } from "./blocks/plan";
import { correctResearchDraft } from "./evidence-correction";
import { applyEdits, editsSystem, FULL_ANSWER, parseEdits, structureLost } from "./evidence-edits";
import { generateBody, generateOutline, type ArticleBrief } from "./generate";
import type { ResearchBrief } from "./research-types";

const TASKS: ArticleTask[] = ["research_plan", "source_selection", "research", "outline", "body", "evidence_check", "evidence_correction",
  "image_scene", "body_scenes", "format_classify", "format_check", "format_correction", "visual_blocks", "banner_text", "length_correction"];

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
  faqSection: true, imageStyle: null, imageBrief: null, imageInstructions: null, research,
};
const guarded: ArticleBrief = {
  ...brief, guarded: true, offers: [], voice: { person: "we", basis: "setting" },
  seller: {
    ownNames: ["Brightframe Studio"], ownHosts: ["brightframe.example"], industry: "Web design", services: ["Web design"], country: "Italy", language: "English",
    area: null, places: [], servesWidely: false, competitors: [], allowedCompetitors: [],
  },
};
const cheap = { ...brief, lowerCost: true };

const steps = "Open the settings of your site, choose a method and confirm it. ".repeat(12);
const draft = `<h2>How it works</h2><p>Verification guarantees more visitors within a week.</p><p>${steps}</p>`
  + `<h2>Methods</h2><table><tr><th>Method</th></tr><tr><td>DNS record</td></tr></table><p>Read the <a href="https://brightframe.example/help">help page</a> first.</p>`;
const fixedOpening = "<p>Verification shows search engines that you own the site.</p>";

const reply = (text: string, stop = "end_turn") => ({ model: "m", stop_reason: stop, content: [{ type: "text", text }], usage: { input_tokens: 100, output_tokens: 50 } });
const edits = (list: { find: string; replace: string }[], rewriteNeeded = false) => reply(JSON.stringify({ edits: list, rewriteNeeded }));
const fixOpening = { find: "<p>Verification guarantees more visitors within a week.</p>", replace: fixedOpening };
const whole = (html: string) => reply(JSON.stringify({ bodyHtml: html }));
type Sent = { model: string; max_tokens: number; system: string; output_config: { effort?: string; format: { schema: { properties: Record<string, unknown> } } }; messages: { content: string }[] };
const sent = (index: number) => mocks.create.mock.calls[index]![0] as Sent;

beforeEach(() => {
  for (const task of TASKS) vi.stubEnv(`ARTICLE_MODEL_${task.toUpperCase()}`, "");
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); vi.restoreAllMocks(); });

describe("the evidence correction on lower cost", () => {
  it("asks the cheaper model for edits only, and applies them", async () => {
    mocks.create.mockResolvedValueOnce(edits([fixOpening]));
    const measure = vi.fn<MeasureAi>(async () => {});
    const result = await correctResearchDraft(draft, cheap, research, measure);

    expect(mocks.create).toHaveBeenCalledTimes(1);
    const request = sent(0);
    expect(request.model).toBe(LOWER_COST_MODEL);
    expect(request.output_config.effort).toBe("medium");
    expect(Object.keys(request.output_config.format.schema.properties)).toEqual(["edits", "rewriteNeeded"]);
    expect(request.system).not.toContain(FULL_ANSWER);
    expect(request.system).toContain('"rewriteNeeded": true');
    // The same rules and material as the full correction.
    expect(request.system).toContain("Treat the reported issues as leads to verify");
    expect(request.messages[0]!.content).toContain("The opening promises results no source supports.");

    expect(result.bodyHtml).toContain(fixedOpening);
    expect(result.bodyHtml).not.toContain("guarantees");
    expect(result.bodyHtml).toContain('href="https://brightframe.example/help"');
    expect(measure).toHaveBeenCalledTimes(1);
    expect(measure.mock.calls[0]![0]).toMatchObject({ task: "evidence_correction", promptVersion: "article-evidence_correction-edits1" });
  });

  it("keeps the Safer articles rules in the edits' instructions", async () => {
    mocks.create.mockResolvedValueOnce(edits([fixOpening]));
    const measure = vi.fn<MeasureAi>(async () => {});
    await correctResearchDraft(draft, { ...guarded, lowerCost: true }, research, measure);
    const { system } = sent(0);
    expect(system).toContain("Correct the supplied article where the findings say it is wrong.");
    expect(system).toContain("Keep every correct statement of the business's own offers");
    expect(system).not.toContain(FULL_ANSWER);
    expect(measure.mock.calls[0]![0].promptVersion).toBe("article-evidence_correction-edits1-safe1");
  });

  it.each<[string, ReturnType<typeof reply>, RegExp]>([
    ["an edit is not found", edits([{ find: "<p>Text the draft does not have.</p>", replace: fixedOpening }]), /was not found/],
    ["an edit would apply twice", edits([{ find: "choose a method", replace: "pick a method" }]), /more than once/],
    ["the structure is lost: a link", edits([{ find: '<a href="https://brightframe.example/help">help page</a>', replace: "help page" }]), /link/],
    ["the structure is lost: a heading", edits([{ find: "<h2>Methods</h2>", replace: "" }]), /heading/],
    ["the structure is lost: a table", edits([{ find: "<table><tr><th>Method</th></tr><tr><td>DNS record</td></tr></table>", replace: "" }]), /table/],
  ])("asks once more, then falls back to the full correction on the writer's model when %s again", async (_name, answer, reason) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const corrected = draft.replace("<p>Verification guarantees more visitors within a week.</p>", fixedOpening);
    mocks.create.mockResolvedValueOnce(answer).mockResolvedValueOnce(answer).mockResolvedValueOnce(whole(corrected));
    const measure = vi.fn<MeasureAi>(async () => {});
    const result = await correctResearchDraft(draft, cheap, research, measure);

    expect(mocks.create).toHaveBeenCalledTimes(3);
    expect(sent(1).model).toBe(LOWER_COST_MODEL);
    expect(sent(2).model).toBe(QUALITY_WRITER_MODEL);
    expect(sent(2).system).toContain(FULL_ANSWER);
    expect(result.bodyHtml).toContain(fixedOpening);
    expect(measure.mock.calls.map(([call]) => call.promptVersion)).toEqual([
      "article-evidence_correction-edits1", "article-evidence_correction-edits1-retry1", "article-evidence_correction-v7-fallback1",
    ]);
    const fallback = measure.mock.calls[2]![0];
    expect(fallback.fallbackReason).toMatch(reason);
    expect(fallback.fallbackReason).toMatch(/^round 1: 1 of 1 edits failed .*; retry: Edit 1 of 1 /);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("corrected in full"), { reason: expect.stringMatching(reason) });
  });

  it.each<[string, ReturnType<typeof reply>, RegExp]>([
    ["the model asks for a rewrite", edits([], true), /full rewrite/],
    ["no edits come back", edits([]), /no edits/],
    ["the answer is cut off", reply("{\"edits\":[", "max_tokens"), /did not finish/],
  ])("falls back to the full correction on the writer's model when %s", async (_name, answer, reason) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const corrected = draft.replace("<p>Verification guarantees more visitors within a week.</p>", fixedOpening);
    mocks.create.mockResolvedValueOnce(answer).mockResolvedValueOnce(whole(corrected));
    const measure = vi.fn<MeasureAi>(async () => {});
    const result = await correctResearchDraft(draft, cheap, research, measure);

    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(sent(1).model).toBe(QUALITY_WRITER_MODEL);
    expect(sent(1).system).toContain(FULL_ANSWER);
    expect(result.bodyHtml).toContain(fixedOpening);
    const fallback = measure.mock.calls[1]![0];
    expect(fallback.promptVersion).toBe("article-evidence_correction-v7-fallback1");
    expect(fallback.fallbackReason).toMatch(reason);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("corrected in full"), { reason: expect.stringMatching(reason) });
  });

  it("marks a guarded fall-back before its safe version", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.create.mockResolvedValueOnce(edits([], true)).mockResolvedValueOnce(whole(draft));
    const measure = vi.fn<MeasureAi>(async () => {});
    await correctResearchDraft(draft, { ...guarded, lowerCost: true }, research, measure);
    expect(measure.mock.calls[1]![0].promptVersion).toBe("article-evidence_correction-v7-fallback1-safe1");
  });

  it("spends nothing more when a limit stops the edits", async () => {
    mocks.create.mockRejectedValueOnce(new ServicePausedError("anthropic", "limit", null));
    await expect(correctResearchDraft(draft, cheap, research)).rejects.toBeInstanceOf(ServicePausedError);
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });

  it("off: one full correction on the writer's model, exactly the request made without the setting", async () => {
    const corrected = draft.replace("<p>Verification guarantees more visitors within a week.</p>", fixedOpening);
    for (const input of [brief, { ...brief, lowerCost: false }, guarded, { ...guarded, lowerCost: false }]) {
      mocks.create.mockReset().mockResolvedValue(whole(corrected));
      await correctResearchDraft(draft, input, research);
      expect(mocks.create).toHaveBeenCalledTimes(1);
      const request = sent(0);
      expect(request.model).toBe(QUALITY_WRITER_MODEL);
      expect(request.system).toContain(FULL_ANSWER);
      expect(request.output_config).not.toHaveProperty("effort");
    }
  });
});

describe("the edits, in code", () => {
  it("are applied in order, each to the text the earlier ones left", () => {
    expect(applyEdits("<p>a b c</p>", [{ find: "a b", replace: "x" }, { find: "x c", replace: "y" }])).toEqual({ html: "<p>y</p>", failed: [] });
    expect(applyEdits("<p>$1 a</p>", [{ find: "a", replace: "$& b" }])).toEqual({ html: "<p>$1 $& b</p>", failed: [] });
  });
  it("refuse an empty, missing or repeated find", () => {
    for (const [html, find] of [["<p>a</p>", ""], ["<p>a</p>", "z"], ["<p>aa</p>", "a"]] as const) {
      const result = applyEdits(html, [{ find, replace: "b" }]);
      expect(result.html).toBe(html);
      expect(result.failed).toHaveLength(1);
    }
  });
  it("must keep every heading, table, link and picture; their words may change", () => {
    const before = '<h2>A</h2><h3>B</h3><p><a href="https://x.example/">x</a> <img src="/p.png" alt=""></p><table><tr><td>1</td></tr></table>';
    expect(structureLost(before, before.replace(">x<", ">the x page<").replace("<h2>A</h2>", "<h2>Better A</h2>"))).toBeNull();
    expect(structureLost(before, before.replace("<h3>B</h3>", ""))).toMatch(/heading/);
    expect(structureLost(before, before.replace("https://x.example/", "https://y.example/"))).toMatch(/link/);
    expect(structureLost(before, before.replace('<img src="/p.png" alt="">', ""))).toMatch(/picture/);
    expect(structureLost(before, before.replace(/<table>.*<\/table>/, ""))).toMatch(/table/);
  });
  it("are read only from a well-formed answer", () => {
    expect(parseEdits("not json")).toHaveProperty("problem");
    expect(parseEdits(JSON.stringify({ edits: [{ find: "a" }], rewriteNeeded: false }))).toHaveProperty("problem");
    expect(parseEdits(JSON.stringify({ edits: [{ find: "a", replace: "b" }], rewriteNeeded: false }))).toEqual({ edits: [{ find: "a", replace: "b" }] });
    expect(() => editsSystem("Some other instructions.")).toThrow();
  });
});

describe("firm word limits on lower cost", () => {
  it("hold a paid article to its own length, and change nothing for Free or with the setting off", () => {
    expect(articleLength({ free: false, chosen: null, lowerCost: true })).toEqual({ targetWordCount: 1500, wordRange: { min: 1350, max: 1650 } });
    expect(articleLength({ free: false, chosen: 2400, lowerCost: true })).toEqual({ targetWordCount: 2400, wordRange: { min: 2160, max: 2640 } });
    expect(articleLength({ free: true, chosen: 2400, lowerCost: true })).toEqual(articleLength({ free: true, chosen: 2400 }));
    expect(articleLength({ free: false, chosen: 2400, lowerCost: false })).toEqual({ targetWordCount: 2400, wordRange: null });
  });
  it("are told firmly to the outline and the body; off, the words are today's", async () => {
    expect(rangeInstruction(FREE_WORDS, { firm: false })).toBe(rangeInstruction(FREE_WORDS));
    expect(rangeInstruction(FREE_WORDS, { firm: true })).toContain("1,000 words is a firm maximum");
    expect(rangeInstruction({ min: 1350, max: 1650 }, { firm: true })).toContain("plan 5-6 sections");
    const outline = { sections: [{ heading: "How it works", subheadings: [], points: ["Steps"] }], metaDescription: "Verify a website", faq: [] };
    for (const input of [{ ...cheap, research: null }, { ...guarded, research: null, lowerCost: true }]) {
      mocks.create.mockReset()
        .mockResolvedValueOnce(reply(JSON.stringify(outline)))
        .mockResolvedValueOnce(reply(draft));
      await generateBody(input, await generateOutline(input));
      for (const index of [0, 1]) expect(JSON.stringify(sent(index))).toContain("1,000 words is a firm maximum");
    }
    mocks.create.mockReset().mockResolvedValueOnce(reply(JSON.stringify(outline))).mockResolvedValueOnce(reply(draft));
    await generateBody({ ...brief, research: null }, await generateOutline({ ...brief, research: null }));
    for (const index of [0, 1]) expect(JSON.stringify(sent(index))).not.toContain("firm maximum");
  });
});

describe("the outline and the short texts on lower cost", () => {
  const outline = { sections: [{ heading: "How it works", subheadings: [], points: ["Steps"] }], metaDescription: "Verify a website", faq: [] };

  it("the outline on the cheaper model at medium effort; the body stays on the writer's", async () => {
    mocks.create.mockResolvedValueOnce(reply(JSON.stringify(outline))).mockResolvedValueOnce(reply(JSON.stringify({ bodyHtml: draft })));
    await generateBody(cheap, await generateOutline(cheap));
    expect(sent(0)).toMatchObject({ model: LOWER_COST_MODEL, output_config: { effort: "medium" } });
    expect(sent(1).model).toBe(QUALITY_WRITER_MODEL);

    mocks.create.mockReset().mockResolvedValueOnce(reply(JSON.stringify(outline)));
    await generateOutline(brief);
    expect(sent(0).model).toBe(QUALITY_WRITER_MODEL);
    expect(sent(0).output_config).not.toHaveProperty("effort");
  });

  it("pictures' descriptions, banner words and the graphic's plan on the cheaper model, with their quick effort and room", async () => {
    const measure = vi.fn<MeasureAi>(async () => {});
    const scene = reply(JSON.stringify({ scene: "A laptop on a desk", alt: "A laptop" }));
    const scenes = reply(JSON.stringify({ images: [{ scene: "A desk", alt: "A desk" }] }));
    const banner = reply(JSON.stringify({ headerLine: "Web design", footerHeadline: "Talk to us", footerLine: "A small web studio.", buttonText: "Contact", label: "Studio", tagline: "Web design" }));
    const plan = reply(JSON.stringify({ graphic: { use: false }, address: null, mapSection: null, mapHeading: null, mapLine: null, contactHeading: "Write to us", contactLine: "We answer every message." }));
    const article = { title: "Verify a website", bodyHtml: draft };
    const body = { title: "Verify a website", sections: [{ heading: "Methods", text: "DNS record" }] };
    const words = { title: "Verify a website", targetKeyword: null, language: "English", brandName: "Brightframe Studio", description: "A small web studio.", services: ["Web design"], points: [] };
    const blocks = { title: "Verify a website", language: "English", brandName: "Brightframe Studio", sections: ["How it works", "Methods"], faq: false,
      facts: [{ kind: "contact" as const, text: "Write to hello@brightframe.example." }], area: null, wants: { graphic: false, map: false, contact: true } };

    const run = async (lowerCost: boolean) => {
      mocks.create.mockReset().mockResolvedValueOnce(scene).mockResolvedValueOnce(scenes).mockResolvedValueOnce(banner).mockResolvedValueOnce(plan);
      const extra = lowerCost ? { lowerCost } : {};
      await describeArticleScene({ ...article, ...extra }, measure);
      await describeBodyScenes({ ...body, ...extra }, measure);
      await writeBannerWords({ ...words, ...extra }, measure);
      await planVisualBlocks({ ...blocks, ...extra }, measure);
      return [0, 1, 2, 3].map(sent);
    };
    const usual = await run(false);
    const lower = await run(true);
    for (const [index, request] of lower.entries()) {
      expect(request.model).toBe(LOWER_COST_MODEL);
      expect(request.output_config.effort).toBe(QUICK_EFFORT);
      expect(request.max_tokens).toBe(usual[index]!.max_tokens);
      expect({ ...request, model: usual[index]!.model }).toEqual(usual[index]);
      expect(usual[index]!.model).toBe(QUALITY_WRITER_MODEL);
    }
  });
});
