import { afterEach, describe, expect, it, vi } from "vitest";

import type { ArticleBrief } from "./generate";
import type { ExcludedSeller, SellerContext } from "./guard-types";
import { collectResearchSources, planResearchSearch, rankResearchSources, RESEARCH_REASONS, synthesizeResearch, type ResearchCandidate } from "./research";
import { researchTally } from "./research-diagnostics";
import { readResearch } from "./research-types";

const mocks = vi.hoisted(() => ({ create: vi.fn(), search: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/ai/client", () => ({
  anthropic: { messages: { create: mocks.create } }, isAiConfigured: () => true,
  MODELS: { EXTRACTION: "cheap", GENERATION: "writer", BLOG: "blog" },
}));
vi.mock("@/lib/providers/dataforseo", () => ({ isDataForSeoConfigured: () => true, articleSearch: mocks.search }));
vi.mock("@/lib/net/safe-fetch", async original => ({ ...(await original<object>()), safeFetch: mocks.fetch }));
afterEach(() => { vi.resetAllMocks(); });

const seller: SellerContext = {
  ownNames: ["Platter Demo"], ownHosts: ["shop.example", "www.shop.example"], industry: "Catering", services: ["Food platters"],
  country: "United States", language: "English", area: "Springfield", places: [], servesWidely: false, allowedCompetitors: [],
  competitors: [{ name: "Rival Foods", host: "rival.example" }, { name: "Tenant", host: "tenant.myshopify.com" }],
};
const brief = { title: "How many platters for 20 guests", targetKeyword: "food platters price", language: "English", country: "United States",
  relatedKeywords: [], services: [], usps: [], facts: [], socialLinks: [], backlink: null, intent: null, guarded: true, seller,
} as unknown as ArticleBrief;
const text = "Plan the number of food platters by the length of the event and the age of the guests. ".repeat(6);
const reply = (body: unknown, stop_reason = "end_turn") =>
  ({ model: "writer", stop_reason, content: [{ type: "text", text: JSON.stringify(body) }], usage: { input_tokens: 1, output_tokens: 1 } });

/** Pages by address; `to` is where a redirect ends. */
function web(pages: Record<string, { html?: string; to?: string; status?: number }>) {
  mocks.fetch.mockImplementation(async (url: string) => {
    const page = pages[url] ?? {};
    const response = new Response(page.html ?? `<title>Guide</title><main>${text}</main>`, { status: page.status ?? 200, headers: { "content-type": "text/html" } });
    Object.defineProperty(response, "url", { value: page.to ?? url });
    return response;
  });
}

describe("guarded research: whose pages may be read", () => {
  it.each<[string, ResearchCandidate, { html?: string; to?: string }, string]>([
    ["a known rival", { url: "https://blog.rival.example/guide" }, {}, "refused_seller"],
    ["the customer's own site", { url: "https://www.shop.example/guide" }, {}, "own_site"],
    ["a rival's shop on a platform", { url: "https://tenant.myshopify.com/guide" }, {}, "refused_seller"],
    ["another shop on that platform", { url: "https://maker.myshopify.com/guide" }, {}, "read"],
    ["a redirect into a rival", { url: "https://short.example/a" }, { to: "https://rival.example/guide" }, "refused_seller"],
    ["a Google link shown as a rival", { url: "https://www.google.com/goto?url=x", host: "rival.example" }, {}, "refused_seller"],
    ["a Google link that resolves to nothing", { url: "https://www.google.com/goto?url=x", host: "guide.example" }, {}, "unresolved_redirect"],
    ["an unknown rival seller", { url: "https://unknown.example/guide" },
      { html: `<meta property="og:site_name" content="Unknown Platters"><header><a href="/cart">Cart</a></header><main>${text}</main>` }, "refused_seller"],
    ["a public body", { url: "https://food-safety.example/rules" }, {}, "read"],
  ])("%s", async (_, candidate, page, outcome) => {
    mocks.search.mockResolvedValueOnce({ items: [candidate] }).mockResolvedValue({ items: [] });
    web({ [candidate.url]: page });
    const tally = researchTally();
    const seen: string[] = [];
    const sources = await collectResearchSources(brief, vi.fn(), result => { seen.push(result.outcome); tally.onSource(result); }, { onExcluded: tally.onExcluded });
    expect(seen).toContain(outcome);
    expect(sources).toHaveLength(outcome === "read" ? 1 : 0);
    expect(tally.excluded()).toHaveLength(outcome === "refused_seller" ? 1 : 0);
  });

  it("keeps a manufacturer's page with a shop when the source choice says so", async () => {
    const maker = { url: "https://maker.example/products/tray" };
    mocks.search.mockResolvedValue({ items: [maker, { url: "https://guide.example/a" }] });
    web({ [maker.url]: { html: `<main>${text}<button>Add to cart</button></main>` } });
    const sources = await collectResearchSources(brief, vi.fn(), undefined, {
      rank: async found => found.map(page => ({ ...page, role: page.url === maker.url ? "manufacturer" as const : "independent" as const })),
    });
    expect(sources.map(source => source.url)).toEqual([maker.url, "https://guide.example/a"]);
  });

  it("reads a shortlist made in code when the source choice fails, without shop pages", async () => {
    mocks.search.mockResolvedValue({ items: [
      { url: "https://rival.example/guide" }, { url: "https://store.example/product/tray" },
      { url: "https://deals.example/a", title: "Platters $20, add to cart" }, { url: "https://one.example/a" }, { url: "https://two.example/a" },
    ] });
    web({});
    const seen: string[] = [];
    const sources = await collectResearchSources(brief, vi.fn(), result => seen.push(result.outcome), { rank: async () => { throw new Error("Timeout"); } });
    expect(sources.map(source => source.url)).toEqual(["https://one.example/a", "https://two.example/a"]);
    expect(seen).toContain("rank_failed");
  });

  it("searches once more for a guide when too little is usable, within three searches", async () => {
    mocks.search.mockResolvedValueOnce({ items: [{ url: "https://authority.example/a" }] }).mockResolvedValueOnce({ items: [{ url: "https://rival.example/b" }] })
      .mockResolvedValue({ items: [{ url: "https://guide.example/c" }] });
    web({});
    const sources = await collectResearchSources(brief, vi.fn(), undefined, { primaryQuery: "platters per guest", supportingQuery: "party food quantities" });
    expect(sources.map(source => source.url)).toEqual(["https://authority.example/a", "https://guide.example/c"]);
    expect(mocks.search.mock.calls.map(call => call[0])).toEqual(["platters per guest", "party food quantities", "food platters guide"]);
  });
});

describe("guarded research: the model's part", () => {
  it("drops and reports the sellers it names, and keeps only names the result shows", async () => {
    mocks.create.mockResolvedValue(reply({
      read: [{ id: 1, role: "official" }, { id: 2, role: "seller" }, { id: 99, role: "other" }],
      refused: [{ id: 3, role: "seller", name: "Corner Platters" }, { id: 4, role: "seller", name: "Invented" }],
    }));
    const excluded: ExcludedSeller[] = [];
    const meter = vi.fn();
    const read = await rankResearchSources(brief, [
      { url: "https://rival.example/a", title: "Never sent" }, { url: "https://authority.example/a" }, { url: "https://b.example/a" },
      { url: "https://c.example/a", title: "Corner Platters | Order" }, { url: "https://d.example/a", title: "Platters" },
    ], meter, found => excluded.push(found));
    expect(read).toEqual([{ url: "https://authority.example/a", role: "official" }]);
    expect(excluded).toEqual([{ host: "c.example", name: "Corner Platters" }, { host: "d.example", name: null }, { host: "b.example", name: null }]);
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create.mock.calls[0][0].messages[0].content).not.toContain("Never sent");
    expect(meter).toHaveBeenCalledWith(expect.objectContaining({ promptVersion: expect.stringMatching(/-safe1$/) }));
  });

  it("does not let the planner send the search to a rival", async () => {
    mocks.create.mockResolvedValue(reply({ primaryQuery: "platters per guest", primaryDomain: "rival.example", primaryPath: "/blog", supportingQuery: "party food" }));
    expect(await planResearchSearch(brief)).toEqual({ primaryQuery: "platters per guest", primaryDomain: null, primaryPath: null, supportingQuery: "party food" });
  });

  const sources = ["one", "two", "three"].map((name, index) => ({ id: `S${index + 1}`, url: `https://${name}.example/a`, title: name, retrievedAt: "2026-12-16", excerpt: text }));
  const summary = { question: "How many?", intent: "informational", businessAngle: "", subquestions: ["How many?"], warnings: [],
    relevantSourceIds: ["S1", "S2", "S3"], competingSourceIds: ["S3"], canAnswerQuestion: true };

  it("drops a competing source with its claims, and another business's terms", async () => {
    mocks.create.mockResolvedValue(reply({ ...summary, claims: [
      { text: "Count the guests first.", passageId: "S1:P1" }, { text: "Their guide says ten.", passageId: "S3:P1" },
      { text: "Call +1 555 0100 200 to order.", passageId: "S2:P1" }, { text: "A platter is $30 with delivery.", passageId: "S2:P1" },
    ] }));
    const excluded = vi.fn();
    const result = await synthesizeResearch(brief, sources, "on", undefined, excluded);
    expect(result).toMatchObject({ status: "ready", warnings: [] });
    expect(result.sources.map(source => source.id)).toEqual(["S1", "S2"]);
    expect(result.claims.map(claim => claim.text)).toEqual(["Count the guests first."]);
    expect(excluded).toHaveBeenCalledWith({ host: "three.example", name: null });
  });

  it("keeps the usable sources and says why when the summary is thin or fails", async () => {
    mocks.create.mockResolvedValueOnce(reply({ ...summary, canAnswerQuestion: false, claims: [] })).mockResolvedValueOnce(reply({}, "max_tokens"));
    expect(await synthesizeResearch(brief, sources, "on")).toMatchObject({ status: "incomplete", sources: sources.slice(0, 2), warnings: [RESEARCH_REASONS.notAnswered] });
    const failed = await synthesizeResearch(brief, sources, "on");
    expect(failed).toMatchObject({ status: "unavailable", sources, warnings: [RESEARCH_REASONS.unfinished] });
    const stored = { ...failed, diagnostics: researchTally().result(3), excludedSellers: [{ host: "rival.example", name: null }] };
    expect(readResearch(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
    // A row stored before these fields existed.
    expect(readResearch(failed)).toEqual(failed);
  });
});
