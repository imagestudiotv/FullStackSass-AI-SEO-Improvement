import { afterEach, describe, expect, it, vi } from "vitest";

/*
  The writer on the quality switch (quality plan, Step 3): Opus for the
  outline and the body, the business facts that fit the topic, the site's own
  voice, and the evidence check that accepts the facts sheet. Off is proven
  by switch-off-baseline.test.ts. No model is called: the client is a fake.
*/
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: mocks.create } },
  isAiConfigured: () => true,
}));

import { articleTask, QUALITY_WRITER_MODEL } from "@/lib/ai/article-tasks";
import { EMPTY_SHEET, type BusinessSheet } from "@/lib/quality/facts";
import { factsForTopic, factsMentioned, NO_INVENTED_BUSINESS_FACTS, type BriefFact } from "./business-facts";
import { correctResearchDraft } from "./evidence-correction";
import { formatCheckRecord, formatVerdict, readFormatCheck } from "./format-record";
import { briefContext, generateBody, generateOutline, type ArticleBrief } from "./generate";
import { BUSINESS_FACTS_CHECK, checkResearchEvidence } from "./research";
import type { ResearchBrief } from "./research-types";
import { voiceExcerpt } from "./site-voice";

const reply = (text: string) => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } });
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

const sheet = (facts: BusinessSheet["facts"]): BusinessSheet => ({ ...EMPTY_SHEET, facts });
const fact = (kind: BusinessSheet["facts"][number]["kind"], text: string, origin: "site" | "customer" = "site") =>
  ({ kind, text, sourceUrl: "https://studio.example/about", origin });

const brief: ArticleBrief = {
  title: "Wedding videography in Sorrento", targetKeyword: "wedding videographer sorrento", intent: null, relatedKeywords: ["wedding film"],
  brandName: "Example Studio", industry: "Film", country: "Italy", language: "English", description: null, targetAudience: null,
  services: ["Wedding films"], customInstructions: null, articleInstructions: null, tone: "Warm", avoid: null, vocabulary: null,
  usps: [], facts: [], socialLinks: [], backlink: null, articleStyle: null, targetWordCount: null, internalLinkTarget: 0,
  tableOfContents: false, authorPerspective: false, mentionSimilarProducts: false, comparisonTable: false, imageStyle: null,
  imageBrief: null, imageInstructions: null,
};
const facts: BriefFact[] = [
  { id: "F1", kind: "price", text: "Wedding film packages from €1,900", sourceUrl: "https://studio.example/prices", origin: "site" },
  { id: "F2", kind: "years_in_business", text: "Filming weddings since 2009", sourceUrl: null, origin: "customer" },
];

describe("the writer's model on the quality switch", () => {
  it("is Opus 5.5 for the outline and the body, researched or not", () => {
    for (const researched of [false, true]) {
      expect(articleTask("outline", researched, { qualityV2: true }).model).toBe(QUALITY_WRITER_MODEL);
      expect(articleTask("body", researched, { qualityV2: true }).model).toBe("claude-opus-5-5");
    }
  });

  it("is Opus 5.5 for every step, on the switch or off, and an ARTICLE_MODEL_* value still wins", () => {
    // Owner decisions: 2026-11-30 the Sonnet steps on the switch, 2026-12-01 every Claude call.
    for (const task of ["source_selection", "research", "evidence_correction", "format_correction"] as const) {
      for (const researched of [false, true]) {
        expect(articleTask(task, researched).model).toBe("claude-opus-5-5");
        expect(articleTask(task, researched, { qualityV2: true })).toEqual({ ...articleTask(task, researched), model: QUALITY_WRITER_MODEL });
      }
    }
    // The evidence check, and the short sorting and labelling steps (once Haiku): the same on the switch.
    for (const task of ["evidence_check", "research_plan", "image_scene", "body_scenes", "format_classify", "format_check", "visual_blocks"] as const) {
      expect(articleTask(task, true, { qualityV2: true })).toEqual(articleTask(task, true));
      expect(articleTask(task).model).toBe("claude-opus-5-5");
    }
    vi.stubEnv("ARTICLE_MODEL_RESEARCH", "claude-sonnet-5-5");
    expect(articleTask("research", false, { qualityV2: true }).model).toBe("claude-sonnet-5-5");
    vi.stubEnv("ARTICLE_MODEL_BODY", "claude-sonnet-5-5");
    expect(articleTask("body", true, { qualityV2: true }).model).toBe("claude-sonnet-5-5");
  });

  it("sends the outline and the body to Opus when the brief is on the switch", async () => {
    const outline = { sections: [{ heading: "A", subheadings: [], points: ["p"] }], metaDescription: "m", faq: [] };
    mocks.create.mockResolvedValueOnce(reply(JSON.stringify(outline))).mockResolvedValueOnce(reply("<h2>A</h2><p>Text.</p>"));
    await generateOutline({ ...brief, qualityV2: true });
    await generateBody({ ...brief, qualityV2: true }, outline);
    expect(mocks.create.mock.calls.map(([request]) => request.model)).toEqual(["claude-opus-5-5", "claude-opus-5-5"]);
  });
});

describe("the business facts that fit the topic", () => {
  it("keeps facts about the whole business and the topic's own service, never another service's price", () => {
    const chosen = factsForTopic(sheet([
      fact("price", "Corporate video from €900"),
      fact("price", "Wedding film packages from €1,900"),
      fact("location", "Studio in Sorrento, Italy"),
      fact("years_in_business", "Filming weddings since 2009", "customer"),
      fact("service", "Drone filming for real estate"),
    ]), brief);
    expect(chosen.map((entry) => entry.text)).toEqual(expect.arrayContaining(["Wedding film packages from €1,900", "Studio in Sorrento, Italy", "Filming weddings since 2009"]));
    expect(chosen.map((entry) => entry.text)).not.toContain("Corporate video from €900");
    expect(chosen.map((entry) => entry.text)).not.toContain("Drone filming for real estate");
    expect(chosen.map((entry) => entry.id)).toEqual(chosen.map((_, index) => `F${index + 1}`));
  });

  it("gives nothing from an empty sheet, and at most ten from a long one", () => {
    expect(factsForTopic(EMPTY_SHEET, brief)).toEqual([]);
    const many = sheet(Array.from({ length: 30 }, (_, i) => fact("location", `Office number ${i} in Sorrento`)));
    expect(factsForTopic(many, brief)).toHaveLength(10);
  });

  it("tells the writer the facts, and never to invent others; with an empty sheet only the rule", () => {
    const withFacts = briefContext({ ...brief, qualityV2: true, siteFacts: facts });
    expect(withFacts).toContain("[F1] (price) Wedding film packages from €1,900");
    expect(withFacts).toContain("<business_profile>");
    expect(withFacts).toContain(NO_INVENTED_BUSINESS_FACTS);
    const empty = briefContext({ ...brief, qualityV2: true, siteFacts: [] });
    expect(empty).toContain(NO_INVENTED_BUSINESS_FACTS);
    expect(empty).not.toContain("[F1]");
  });

  it("adds nothing to the prompt for a website off the switch, even with facts and examples on the brief", () => {
    const material = { siteFacts: facts, styleExamples: [{ url: "https://studio.example/a", text: "Our own words." }] };
    expect(briefContext({ ...brief, ...material })).toBe(briefContext(brief));
    expect(briefContext({ ...brief, ...material, qualityV2: false })).toBe(briefContext(brief));
  });

  it("estimates which facts the article states, from their figures and words", () => {
    expect(factsMentioned("<p>Our wedding film packages start from €1.900 in Sorrento.</p>", facts)).toEqual(["F1"]);
    expect(factsMentioned("<p>Packages start at €2,500.</p>", facts)).toEqual([]);
    expect(factsMentioned("<p>We have been filming weddings since 2009.</p>", facts)).toEqual(["F2"]);
  });
});

describe("the site's own voice", () => {
  const prose = "We film weddings the way they feel, not the way a checklist says they should look. ".repeat(3);
  it("takes the post's own paragraphs, not its menu, buttons or captions", () => {
    const html = `<html><body><nav><p>${"Home About Contact menu text that is long enough to count. ".repeat(2)}</p></nav>
      <article><div class="entry-content"><p>${prose}</p><p>Read more</p><p>${prose}</p></div></article>
      <footer><p>${"Copyright and legal footer text that is long enough to count here. ".repeat(2)}</p></footer></body></html>`;
    const excerpt = voiceExcerpt(html)!;
    expect(excerpt).toContain("We film weddings the way they feel");
    expect(excerpt).not.toMatch(/menu|Copyright|Read more/);
    expect(excerpt.length).toBeLessThanOrEqual(900);
  });

  it("gives nothing for a page with too little prose", () => {
    expect(voiceExcerpt("<html><body><main><p>Short.</p></main></body></html>")).toBeNull();
  });

  it("is given to the writer as style material, after the brand settings", () => {
    const context = briefContext({ ...brief, qualityV2: true, styleExamples: [{ url: "https://studio.example/a", text: prose }] });
    expect(context).toContain("<site_data>");
    expect(context).toContain("never copy their sentences");
    expect(context.indexOf("Brand tone: Warm")).toBeLessThan(context.indexOf("<site_data>"));
  });
});

describe("the evidence check and the facts sheet", () => {
  const quote = "Official documentation explains how wedding films are delivered to couples.";
  const research: ResearchBrief = {
    version: 1, status: "ready", mode: "on", checkedAt: "2026-11-30", question: "q", intent: "informational", businessAngle: "",
    subquestions: ["s"], sources: [{ id: "S1", url: "https://example.org/g", title: "G", excerpt: quote, retrievedAt: "2026-11-30" }],
    claims: [{ sourceId: "S1", text: quote, quote }], warnings: [], quality: { checked: true, issues: ["x"] },
  };
  const html = `<h2>A</h2><p>${"Wedding film packages from €1,900 are delivered in a month. ".repeat(10)}</p>`;

  it("counts a facts-sheet fact as support and still asks for invented business claims to be flagged", async () => {
    mocks.create.mockResolvedValue(reply(JSON.stringify({ issues: [] })));
    await checkResearchEvidence(html, { ...brief, qualityV2: true, siteFacts: facts, research }, research);
    const [request] = mocks.create.mock.calls[0];
    expect(request.system).toContain(BUSINESS_FACTS_CHECK);
    const profile = JSON.parse(request.messages[0].content.split("<business_profile>\n")[1].split("\n</business_profile>")[0]);
    expect(profile.siteFacts).toEqual([
      { id: "F1", kind: "price", fact: "Wedding film packages from €1,900", page: "https://studio.example/prices" },
      { id: "F2", kind: "years_in_business", fact: "Filming weddings since 2009", page: null },
    ]);
  });

  it("asks for invented business claims to be flagged on the switch even with an empty sheet", async () => {
    mocks.create.mockResolvedValue(reply(JSON.stringify({ issues: [] })));
    await checkResearchEvidence(html, { ...brief, qualityV2: true, siteFacts: [], research }, research);
    const [request] = mocks.create.mock.calls[0];
    expect(request.system).toContain(BUSINESS_FACTS_CHECK);
    expect(request.messages[0].content).not.toContain("siteFacts");
  });

  it("lets the correction keep what the facts sheet supports", async () => {
    mocks.create.mockResolvedValue(reply(JSON.stringify({ bodyHtml: html })));
    await correctResearchDraft(html, { ...brief, qualityV2: true, siteFacts: facts, research }, research);
    const [request] = mocks.create.mock.calls[0];
    expect(request.system).toContain("siteFacts come from the business's own website");
    expect(request.messages[0].content).toContain("Filming weddings since 2009");
  });
});

describe("the format check record", () => {
  const plan = { format: "examples" as const, minItems: 15, basis: "serp" as const, results: 10 };
  const miss = { delivers: false, items: 3, problems: ["Only 3 examples"] };
  const pass = { delivers: true, items: 20, problems: [] };
  it.each([
    [null, null, false, null, "no_format"],
    [{ ...plan, format: "guide" as const, minItems: null }, null, false, null, "guide"],
    [plan, null, false, null, "not_checked"],
    [plan, pass, false, null, "delivers"],
    [plan, miss, true, pass, "corrected"],
    [plan, miss, true, miss, "held"],
    [plan, miss, false, null, "held"],
  ] as const)("plan %j, first %j, corrected %s, recheck %j: %s", (p, first, corrected, recheck, verdict) => {
    expect(formatVerdict(p, first, corrected, recheck)).toBe(verdict);
  });

  it("keeps the problems only for a held article, and reads back only its own shape", () => {
    const held = formatCheckRecord({ plan, firstCheck: miss, corrected: true, recheck: miss, now: new Date("2026-11-30T00:00:00Z") });
    expect(held).toMatchObject({ version: 1, verdict: "held", problems: ["Only 3 examples"], checkedAt: "2026-11-30T00:00:00.000Z" });
    expect(held).not.toHaveProperty("businessFacts");
    expect(formatCheckRecord({ plan, firstCheck: pass, corrected: false, recheck: null }).problems).toEqual([]);
    expect(readFormatCheck(JSON.parse(JSON.stringify(held)))).toEqual(held);
    expect(readFormatCheck({ verdict: "held" })).toBeNull();
    expect(readFormatCheck(null)).toBeNull();
  });
});
