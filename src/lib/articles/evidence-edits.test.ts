import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

/*
  "Lower-cost articles": the evidence correction as edits, made more
  tolerant (2026-12-18). Small differences of form no longer lose an edit,
  an edit that fails no longer discards the others, the failed ones are asked
  for once more, and a link to another website may go with its sentence.
  Every request is mocked: no model is asked anything. Made-up texts only.
*/
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: mocks.create } },
  isAiConfigured: () => true,
}));

import { LOWER_COST_MODEL, QUALITY_WRITER_MODEL, type ArticleTask, type MeasureAi } from "@/lib/ai/article-tasks";
import { FREE_WORDS } from "./article-length";
import { correctResearchDraft } from "./evidence-correction";
import { applyEdits, editsSystem, FULL_ANSWER, linkRulesFor, structureLost, type LinkRules } from "./evidence-edits";
import type { ArticleBrief } from "./generate";
import type { ResearchBrief } from "./research-types";

const TASKS: ArticleTask[] = ["research_plan", "source_selection", "research", "outline", "body", "evidence_check", "evidence_correction",
  "image_scene", "body_scenes", "format_classify", "format_check", "format_correction", "visual_blocks", "banner_text", "length_correction"];

const quote = "Official documentation explains how to verify ownership of a website in a few steps.";
const research: ResearchBrief = {
  version: 1, status: "ready", mode: "on", checkedAt: "2026-12-18", question: "How to verify a website?", intent: "informational",
  businessAngle: "Website setup", subquestions: ["What is verification?"],
  sources: [{ id: "S1", url: "https://docs.example.org/guide", title: "Guide", excerpt: quote, retrievedAt: "2026-12-18T00:00:00Z" }],
  claims: [{ sourceId: "S1", text: quote, quote }], warnings: [],
  quality: { checked: true, issues: ["The opening promises results no source supports.", "A report's figure is not in the evidence."] },
};
const brief: ArticleBrief = {
  title: "Verify a website", targetKeyword: "website verification", intent: "informational", relatedKeywords: [],
  brandName: "Brightframe Studio", industry: "Web design", country: "Italy", language: "English", description: "A small web studio.",
  targetAudience: "Small businesses", services: ["Web design"], customInstructions: null, articleInstructions: null, tone: null, avoid: null,
  vocabulary: null, usps: [], facts: [], socialLinks: [], backlink: null, articleStyle: "expert", targetWordCount: 900, wordRange: FREE_WORDS,
  internalLinkTarget: 3, tableOfContents: true, authorPerspective: false, mentionSimilarProducts: false, comparisonTable: true, tableCount: 1,
  faqSection: true, imageStyle: null, imageBrief: null, imageInstructions: null, research, lowerCost: true,
  sitePages: [{ url: "https://brightframe.example/help", title: "Help", description: null }],
};
const guarded: ArticleBrief = {
  ...brief, guarded: true, offers: [], voice: { person: "we", basis: "setting" },
  seller: {
    ownNames: ["Brightframe Studio"], ownHosts: ["brightframe.example", "www.brightframe.example"], industry: "Web design", services: ["Web design"],
    country: "Italy", language: "English", area: null, places: [], servesWidely: false, competitors: [], allowedCompetitors: [],
  },
};

const steps = "Open the settings of your site, choose a method and confirm it. ".repeat(12);
const opening = "<p>Verification guarantees more visitors within a week.</p>";
const fixedOpening = "<p>Verification shows search engines that you own the site.</p>";
const report = '<p>A <a href="https://news.example.org/report">recent report</a> says 90% of sites are verified.</p>';
const draft = `<h2>How it works</h2>\n${opening}\n<p>Design &amp; build in one place.</p><p>${steps}</p>${report}`
  + `<h2>Methods</h2><table><tr><th>Method</th></tr><tr><td>DNS record</td></tr></table><p>Read the <a href="https://brightframe.example/help">help page</a> first.</p>`;

const reply = (text: string, stop = "end_turn") => ({ model: "m", stop_reason: stop, content: [{ type: "text", text }], usage: { input_tokens: 100, output_tokens: 50 } });
const edits = (list: { find: string; replace: string }[], rewriteNeeded = false) => reply(JSON.stringify({ edits: list, rewriteNeeded }));
const whole = (html: string) => reply(JSON.stringify({ bodyHtml: html }));
type Sent = { model: string; system: string; output_config: { effort?: string }; messages: { content: string }[] };
const sent = (index: number) => mocks.create.mock.calls[index]![0] as Sent;
const versions = (measure: Mock<MeasureAi>) => measure.mock.calls.map(([call]) => call.promptVersion);

const fixOpening = { find: opening, replace: fixedOpening };
const missing = { find: "<p>Design and build in one place!</p>", replace: "<p>Design and build together.</p>" };

beforeEach(() => {
  for (const task of TASKS) vi.stubEnv(`ARTICLE_MODEL_${task.toUpperCase()}`, "");
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); vi.restoreAllMocks(); });

const own: LinkRules = linkRulesFor({ sitePages: [{ url: "https://brightframe.example/", title: "Home", description: null }], backlink: null });

describe("an edit's place, with small differences of form", () => {
  it.each([
    ["spaces and line breaks", "<p>Brightframe Studio builds\n   fast sites.</p>", "<p>Brightframe Studio builds fast sites.</p>"],
    ["an entity in the draft", "<p>Design &amp; build in one place.</p>", "<p>Design & build in one place.</p>"],
    ["an entity in the edit", "<p>Design & build in one place.</p>", "<p>Design &amp; build in one place.</p>"],
    ["a non-breaking space", "<p>Ready in 10&nbsp;days.</p>", "<p>Ready in 10 days.</p>"],
    ["typographic quotation marks", "<p>The “fast” plan is Brightframe Studio’s own.</p>", "<p>The \"fast\" plan is Brightframe Studio's own.</p>"],
    ["a dash", "<p>Two steps – then done.</p>", "<p>Two steps - then done.</p>"],
    ["a self-closing tag", "<p>Line one<br>Line two</p>", "<p>Line one<br />Line two</p>"],
    ["the quotes of an attribute", "<p class='lead'>Our page</p>", '<p class="lead">Our page</p>'],
    ["spaces between tags", "<p>One.</p>\n\n<p>Two.</p>", "<p>One.</p><p>Two.</p>"],
  ])("applies an edit that differs from the draft only in %s, on the exact span", (_name, part, find) => {
    const html = `<h2>Intro</h2>\n${part}\n<p>Last words.</p>`;
    const result = applyEdits(html, [{ find, replace: "<p>New words.</p>" }], own);
    expect(result.failed).toEqual([]);
    expect(result.html).toBe("<h2>Intro</h2>\n<p>New words.</p>\n<p>Last words.</p>");
  });

  it("replaces only the matched words inside a paragraph", () => {
    const result = applyEdits("<p>We   build &amp; host sites.</p>", [{ find: "build & host", replace: "build and host" }]);
    expect(result).toEqual({ html: "<p>We   build and host sites.</p>", failed: [] });
  });

  it("refuses a place that is ambiguous once the form is ignored", () => {
    const html = "<p>Fast  sites.</p><p>Fast\nsites.</p>";
    const result = applyEdits(html, [{ find: "Fast sites.", replace: "Quick sites." }]);
    expect(result.html).toBe(html);
    expect(result.failed[0]!.problem).toMatch(/more than once/);
  });

  it("refuses a place that begins or ends inside a tag", () => {
    const html = '<p>Read the <a href="https://brightframe.example/help">help\n page</a>.</p>';
    for (const find of ["help page</a", 'href="https://brightframe.example/help">help page']) {
      const result = applyEdits(html, [{ find, replace: "x" }]);
      expect(result.html).toBe(html);
      expect(result.failed[0]!.problem).toMatch(/inside a tag/);
    }
  });

  it("refuses an edit that leaves a tag unclosed", () => {
    const html = "<p>One.</p><p>Two.</p>";
    const result = applyEdits(html, [{ find: "One.</p>", replace: "One." }]);
    expect(result.html).toBe(html);
    expect(result.failed[0]!.problem).toMatch(/unclosed/);
  });

  it("keeps the edits that apply when one does not", () => {
    const html = "<p>One.</p><p>Two.</p><p>Three.</p>";
    const result = applyEdits(html, [
      { find: "One.", replace: "First." }, { find: "Zero.", replace: "None." }, { find: "Three.", replace: "Third." },
    ]);
    expect(result.html).toBe("<p>First.</p><p>Two.</p><p>Third.</p>");
    expect(result.failed).toEqual([{ index: 1, edit: { find: "Zero.", replace: "None." }, problem: "Edit 2 of 3 was not found in the draft" }]);
  });
});

describe("the links an edit must keep", () => {
  const html = '<h2>A</h2><p>See <a href="https://brightframe.example/help">our help</a> and <a href="/contact">contact us</a>.</p>'
    + '<p>A <a href="https://news.example.org/report">report</a> says so.</p><p>Partner: <a href="https://partner.example.net/offer">offer</a>.</p>';
  const rules: LinkRules = { ...own, keep: ["https://partner.example.net/offer"] };

  it.each([
    ["removes a link to the business's own website", '<a href="https://brightframe.example/help">our help</a>', "our help"],
    ["changes the address of an own link", "https://brightframe.example/help", "https://brightframe.example/other"],
    ["removes a relative link", '<a href="/contact">contact us</a>', "contact us"],
    ["removes the required partner link", "<p>Partner: <a href=\"https://partner.example.net/offer\">offer</a>.</p>", ""],
  ])("refuses an edit that %s", (_name, find, replace) => {
    const result = applyEdits(html, [{ find, replace }], rules);
    expect(result.html).toBe(html);
    expect(result.failed[0]!.problem).toMatch(/own website or a required link/);
  });

  it("accepts an edit that removes a link to another website with its sentence, or unwraps it", () => {
    expect(applyEdits(html, [{ find: '<p>A <a href="https://news.example.org/report">report</a> says so.</p>', replace: "" }], rules).failed).toEqual([]);
    expect(applyEdits(html, [{ find: '<a href="https://news.example.org/report">report</a>', replace: "report" }], rules).failed).toEqual([]);
  });

  it("refuses an edit that points a link to another website at another address", () => {
    const result = applyEdits(html, [{ find: "https://news.example.org/report", replace: "https://other.example.org/page" }], rules);
    expect(result.html).toBe(html);
    expect(result.failed[0]!.problem).toMatch(/changed the address of a link to another website/);
  });

  it("keeps every link when the brief does not say which website is the business's, as before", () => {
    const unknown = linkRulesFor({ backlink: null });
    expect(unknown.ownHosts).toBeNull();
    expect(structureLost(html, html.replace('<a href="https://news.example.org/report">report</a>', "report"), unknown)).toMatch(/removed or changed a link/);
    expect(editsSystem(`x ${FULL_ANSWER}`, unknown)).toContain("Keep every link of the draft");
  });

  it("reads the business's own website from the safer writer's hosts and the writer's pages", () => {
    expect([...linkRulesFor(guarded).ownHosts!].sort()).toEqual(["brightframe.example", "www.brightframe.example"]);
    expect([...linkRulesFor({ sitePages: [{ url: "https://www.brightframe.example/a", title: "A", description: null }], backlink: null }).ownHosts!].sort())
      .toEqual(["brightframe.example", "www.brightframe.example"]);
    expect(linkRulesFor({ ...brief, backlink: { url: "https://partner.example.net/offer", anchor: null } }).keep).toEqual(["https://partner.example.net/offer"]);
  });
});

describe("the evidence correction as edits, tolerant", () => {
  it("applies an edit that differs from the draft only in an entity, in one request", async () => {
    mocks.create.mockResolvedValueOnce(edits([fixOpening, { find: "<p>Design & build in one place.</p>", replace: "<p>Design and build together.</p>" }]));
    const measure = vi.fn<MeasureAi>(async () => {});
    const result = await correctResearchDraft(draft, brief, research, measure);
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(result.bodyHtml).toContain(fixedOpening);
    expect(result.bodyHtml).toContain("Design and build together.");
    expect(versions(measure)).toEqual(["article-evidence_correction-edits1"]);
  });

  it("accepts an outside link removed with its unsupported sentence; the own link stays", async () => {
    mocks.create.mockResolvedValueOnce(edits([fixOpening, { find: report, replace: "" }]));
    const result = await correctResearchDraft(draft, { ...guarded, lowerCost: true }, research);
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(result.bodyHtml).not.toContain("news.example.org");
    expect(result.bodyHtml).toContain('href="https://brightframe.example/help"');
  });

  it("tells the model short exact finds, and which links may go", async () => {
    mocks.create.mockResolvedValueOnce(edits([fixOpening]));
    await correctResearchDraft(draft, brief, research);
    const { system } = sent(0);
    expect(system).not.toContain(FULL_ANSWER);
    expect(system).toContain("Keep it short: one sentence or less, inside one paragraph");
    expect(system).toContain("A link to any other website may be removed together with its sentence");
    expect(system).toContain("brightframe.example");
  });

  it("keeps the good edits and asks once for the failed one only, against the draft as the good ones left it", async () => {
    mocks.create
      .mockResolvedValueOnce(edits([fixOpening, missing]))
      .mockResolvedValueOnce(edits([{ find: "<p>Design &amp; build in one place.</p>", replace: "<p>Design and build together.</p>" }]));
    const measure = vi.fn<MeasureAi>(async () => {});
    const result = await correctResearchDraft(draft, brief, research, measure);

    expect(mocks.create).toHaveBeenCalledTimes(2);
    const retry = sent(1);
    expect(retry.model).toBe(LOWER_COST_MODEL);
    expect(retry.output_config.effort).toBe("medium");
    expect(retry.system).toContain("second and last request");
    expect(retry.system).not.toContain(FULL_ANSWER);
    const content = retry.messages[0]!.content;
    // The draft as the good edit left it, the original findings, and only the failed edit with why.
    expect(content).toContain("Verification shows search engines that you own the site.");
    expect(content).not.toContain("guarantees more visitors");
    expect(content).toContain("A report's figure is not in the evidence.");
    const failed = JSON.parse(content.slice(content.lastIndexOf("<website_page>") + 14, content.lastIndexOf("</website_page>"))) as { failedEdits: { find: string; problem: string }[] };
    expect(failed.failedEdits).toEqual([{ find: missing.find, replace: missing.replace, problem: "Edit 2 of 2 was not found in the draft" }]);

    expect(result.bodyHtml).toContain(fixedOpening);
    expect(result.bodyHtml).toContain("Design and build together.");
    expect(versions(measure)).toEqual(["article-evidence_correction-edits1", "article-evidence_correction-edits1-retry1"]);
    expect(measure.mock.calls[1]![0]).toMatchObject({ task: "evidence_correction" });
  });

  it("names its retry before the safe version", async () => {
    mocks.create.mockResolvedValueOnce(edits([fixOpening, missing])).mockResolvedValueOnce(edits([{ find: "Design &amp; build", replace: "Design and build" }]));
    const measure = vi.fn<MeasureAi>(async () => {});
    await correctResearchDraft(draft, { ...guarded, lowerCost: true }, research, measure);
    expect(versions(measure)).toEqual(["article-evidence_correction-edits1-safe1", "article-evidence_correction-edits1-retry1-safe1"]);
  });

  it.each<[string, ReturnType<typeof reply>, RegExp]>([
    ["its edit fails too", edits([missing]), /; retry: Edit 1 of 1 was not found in the draft$/],
    ["the model asks for a rewrite", edits([], true), /; retry: The model asked for a full rewrite$/],
    ["it is cut off", reply("{\"edits\":[", "max_tokens"), /; retry: The edits did not finish \(max_tokens\)$/],
  ])("corrects in full on the writer's model when the retry fails: %s, with both rounds in the reason", async (_name, answer, reason) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const corrected = draft.replace(opening, fixedOpening);
    mocks.create.mockResolvedValueOnce(edits([fixOpening, missing])).mockResolvedValueOnce(answer).mockResolvedValueOnce(whole(corrected));
    const measure = vi.fn<MeasureAi>(async () => {});
    const result = await correctResearchDraft(draft, brief, research, measure);

    expect(mocks.create).toHaveBeenCalledTimes(3);
    expect(sent(2).model).toBe(QUALITY_WRITER_MODEL);
    expect(sent(2).system).toContain(FULL_ANSWER);
    // The full correction starts from the draft itself, not from the edited one.
    expect(sent(2).messages[0]!.content).toContain("guarantees more visitors");
    expect(result.bodyHtml).toContain(fixedOpening);
    expect(versions(measure)).toEqual([
      "article-evidence_correction-edits1", "article-evidence_correction-edits1-retry1", "article-evidence_correction-v7-fallback1",
    ]);
    const { fallbackReason } = measure.mock.calls[2]![0];
    expect(fallbackReason).toMatch(/^round 1: 1 of 2 edits failed \(Edit 2 of 2 was not found in the draft\)/);
    expect(fallbackReason).toMatch(reason);
    expect(fallbackReason!.length).toBeLessThanOrEqual(200);
  });
});
