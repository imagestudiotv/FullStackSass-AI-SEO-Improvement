import { afterEach, describe, expect, it, vi } from "vitest";

/*
  The body writer is handed the website's verified pages (2026-12-02), on
  both pipelines - the quality switch on and off - and with and without
  research. Without pages the request is the one before (the switch-off
  baseline snapshot proves it byte for byte). No real model call: the
  Anthropic client is mocked.
*/
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: mocks.create } },
  isAiConfigured: () => true,
}));

import { generateBody, generateOutline, type ArticleBrief } from "./generate";
import type { ResearchBrief } from "./research-types";

const sitePages = [
  { url: "https://small-saas.example/pricing", title: "Pricing", description: "Plans for teams of every size." },
  { url: "https://small-saas.example/example-report", title: "Example report", description: null },
  { url: "https://small-saas.example/showcase", title: "Showcase", description: "Dashboards built by customers." },
];

const brief: ArticleBrief = {
  title: "How to choose AI visibility tools", targetKeyword: "ai visibility tools", intent: "commercial", relatedKeywords: [],
  brandName: "Small SaaS", industry: "Software", country: null, language: "English", description: null,
  targetAudience: null, services: [], customInstructions: null, articleInstructions: null, tone: null, avoid: null,
  vocabulary: null, usps: [], facts: [], socialLinks: [], backlink: null, articleStyle: null, targetWordCount: null,
  internalLinkTarget: 3, tableOfContents: false, authorPerspective: false, mentionSimilarProducts: false,
  comparisonTable: false, imageStyle: null, imageBrief: null, imageInstructions: null,
};
const quote = "Assistants answer differently from week to week.";
const research: ResearchBrief = {
  version: 1, status: "ready", mode: "on", checkedAt: "2026-12-01", question: "Which tool?", intent: "commercial",
  businessAngle: "", subquestions: [], warnings: [],
  sources: [{ id: "S1", url: "https://research.example/a", title: "A", excerpt: quote, retrievedAt: "2026-12-01T00:00:00Z" }],
  claims: [{ sourceId: "S1", text: quote, quote }],
};
const outline = { sections: [{ heading: "Choosing", subheadings: [], points: ["Compare"] }], metaDescription: "Meta", faq: [] };
const html = `<h2>Choosing</h2><p>${"Compare what each tool tracks before you pay for one. ".repeat(10)}</p>`;
const reply = (text: string) => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } });

type Request = { system: string; messages: { content: string }[] };
const lastRequest = () => mocks.create.mock.calls.at(-1)![0] as Request;

afterEach(() => vi.resetAllMocks());

describe("the body writer and the website's pages", () => {
  it.each([
    ["quality switch off", false],
    ["quality switch on", true],
  ])("lists the verified pages and how to link them (%s)", async (_label, qualityV2) => {
    mocks.create.mockResolvedValueOnce(reply(html));
    await generateBody({ ...brief, qualityV2, sitePages }, outline);
    const { system, messages } = lastRequest();
    const content = messages[0].content;

    expect(content).toContain("<site_data>");
    for (const page of sitePages) expect(content).toContain(page.url);
    expect(content).toContain("Plans for teams of every size.");
    expect(content).toMatch(/Link 2-3 of them where it genuinely helps the reader/);
    expect(content).toMatch(/descriptive words .*never the bare address/);
    expect(content).toMatch(/not in headings, the TL;DR, the FAQ or tables/);
    // The rules allow these pages, and only these.
    expect(system).toContain("Link to the business's own website only with the checked pages listed in");
    expect(system).not.toContain("Do NOT link to pages of the business's own website");
    expect(system).toContain("The <site_data> block");
  });

  it("allows the listed pages in the researched writer too", async () => {
    mocks.create.mockResolvedValueOnce(reply(JSON.stringify({ bodyHtml: html })));
    await generateBody({ ...brief, research, sitePages }, outline);
    const { system, messages } = lastRequest();
    expect(messages[0].content).toContain("https://small-saas.example/pricing");
    expect(system).toContain("and the pages of the business's own website listed in the <site_data> block, exactly as listed.");
    expect(system).toContain("The <site_data> block");
  });

  it("without pages, asks for no site link and sends no page list", async () => {
    mocks.create.mockResolvedValueOnce(reply(html));
    await generateBody(brief, outline);
    const { system, messages } = lastRequest();
    expect(messages[0].content).not.toContain("<site_data>");
    expect(system).toContain("Do NOT link to pages of the business's own website");
    expect(system).not.toContain("site_data");
  });

  it("does not hand the pages to the outline, which links nothing", async () => {
    mocks.create.mockResolvedValueOnce(reply(JSON.stringify(outline)));
    await generateOutline({ ...brief, sitePages });
    const { messages } = lastRequest();
    expect(messages[0].content).not.toContain("<site_data>");
  });
});
