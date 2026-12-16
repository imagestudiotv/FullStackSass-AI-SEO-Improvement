import { beforeEach, describe, expect, it, vi } from "vitest";

const ai = vi.hoisted(() => ({ create: vi.fn(), configured: true }));
vi.mock("@/lib/ai/client", () => ({
  anthropic: { messages: { create: ai.create } },
  isAiConfigured: () => ai.configured,
  MODELS: { EXTRACTION: "claude-haiku-4-5" },
}));

import { EMPTY_SHEET, type BusinessSheet } from "@/lib/quality/facts";
import { CATERER } from "./first-topics.fixtures";
import { admitTopics, businessScope, checkFit, FIT_BATCH, marketRejection, OTHER_TOPIC, scopeFacts, topicTitles, withoutRejected, type FitDecision } from "./topic-fit";

/* A generic Italian photo and video studio, as in the live test of 2026-11-29. */
const site = {
  brandName: "Studio Example",
  industry: "Photo and video production",
  description: "Photo and video studio for weddings, events and companies",
  targetAudience: "Couples and companies in northern Italy",
  services: ["Wedding photography", "Corporate video", "Photo studio rental"],
  country: "Italy",
  language: "Italian",
};

const answer = (keywords: { n: number; fit: boolean; why: string }[]) => ({
  stop_reason: "end_turn",
  usage: { input_tokens: 800, output_tokens: 120 },
  content: [{ type: "text", text: JSON.stringify({ keywords }) }],
});

beforeEach(() => {
  ai.create.mockReset();
  ai.configured = true;
});

describe("businessScope", () => {
  it("works from the profile alone when the facts sheet is empty", () => {
    const scope = businessScope(site, EMPTY_SHEET);
    expect(scope.services).toEqual(site.services);
    expect(scope.market).toEqual({ country: "Italy", area: null, language: "Italian", servesWidely: false });
  });

  it("adds the sheet's services and takes its market where it says something", () => {
    const sheet: BusinessSheet = {
      facts: [
        { kind: "service", text: "Drone filming", sourceUrl: "https://example.com/services", origin: "site" },
        { kind: "service", text: "wedding photography", sourceUrl: null, origin: "customer" },
        { kind: "price", text: "From EUR 900", sourceUrl: null, origin: "site" },
      ],
      market: { country: null, area: "Milan", language: null, servesWidely: true },
      competitors: [],
      updatedAt: null,
    };
    const scope = businessScope(site, sheet);
    expect(scope.services).toEqual([...site.services, "Drone filming"]);
    expect(scope.market).toEqual({ country: "Italy", area: "Milan", language: "Italian", servesWidely: true });
    expect(scopeFacts(scope)).toContain("Market area: Milan");
  });

  it("has no market when nothing says where", () => {
    expect(businessScope({ ...site, country: null, language: null }, EMPTY_SHEET).market).toBeNull();
  });
});

describe("checkFit", () => {
  const scope = businessScope(site, EMPTY_SHEET);

  it("rejects another country's places for free, and asks the model about the rest", async () => {
    ai.create.mockResolvedValue(
      answer([
        { n: 1, fit: true, why: "fits" },
        { n: 2, fit: false, why: "other_meaning" },
        { n: 3, fit: false, why: "other_subject" },
      ]),
    );
    const check = await checkFit(scope, [
      { term: "rent photo studio new york" },
      { term: "fotografo matrimonio milano" },
      { term: "dandy's world characters" },
      { term: "mtv vmas winners" },
      { term: "fotografo matrimonio milano" },
    ]);
    expect(check.rejected).toEqual([
      { term: "rent photo studio new york", reason: 'market: names "new york" (US), market Italy' },
      { term: "dandy's world characters", reason: "ai: same word, another meaning" },
      { term: "mtv vmas winners", reason: "ai: not about its services" },
    ]);
    expect(check.passed).toEqual(["fotografo matrimonio milano"]);
    expect(check.sentToModel).toBe(3);
    expect(check.usage).toEqual({ inputTokens: 800, outputTokens: 120 });
    // The place the free pass rejected is not paid for again; the business goes as material.
    const request = ai.create.mock.calls[0][0];
    expect(request.model).toBe("claude-haiku-4-5");
    expect(request.messages[0].content).toContain("<business_profile>");
    expect(request.messages[0].content).toContain("1. fotografo matrimonio milano");
    expect(request.messages[0].content).not.toContain("new york");
  });

  it("names other businesses, trivia and other cities as misfits, thinking at medium effort (quality test 2026-12-01)", async () => {
    const sheet: BusinessSheet = {
      facts: [{ kind: "location", text: "Studio in Via Roma 1, Bergamo", sourceUrl: "https://example.com/contact", origin: "site" }],
      market: { country: "Italy", area: "Bergamo", language: "Italian", servesWidely: true },
      competitors: [{ name: "Foto Rossi", url: null }],
      updatedAt: null,
    };
    const local = businessScope(site, sheet);
    expect(local.places).toEqual(["Studio in Via Roma 1, Bergamo"]);
    expect(local.competitors).toEqual(["Foto Rossi"]);
    ai.create.mockResolvedValue(
      answer([
        { n: 1, fit: false, why: "other_business" },
        { n: 2, fit: false, why: "no_customer" },
        { n: 3, fit: false, why: "other_market" },
        { n: 4, fit: true, why: "fits" },
        { n: 5, fit: true, why: "for_professionals" },
      ]),
    );
    const check = await checkFit(local, [
      { term: "foto rossi recensioni" },
      { term: "frasi sulla fotografia" },
      { term: "fotografo matrimonio torino" },
      { term: "fotografo matrimonio bergamo" },
      { term: "impostazioni fotocamera matrimonio" },
    ]);
    expect(check.rejected).toEqual([
      { term: "foto rossi recensioni", reason: "ai: looks for another business or site" },
      { term: "frasi sulla fotografia", reason: "ai: not searched by a customer" },
      { term: "fotografo matrimonio torino", reason: "ai: outside its market" },
    ]);
    // Kept for expertise, tagged so the planner gives it at most one article in five (owner decision 2026-12-01).
    expect(check.passed).toEqual(["fotografo matrimonio bergamo", "impostazioni fotocamera matrimonio"]);
    expect(check.professional).toEqual(["impostazioni fotocamera matrimonio"]);
    const request = ai.create.mock.calls[0][0];
    expect(request.output_config.effort).toBe("medium");
    expect(request.output_config.format.schema.properties.keywords.items.properties.why.enum).toEqual([
      "fits", "for_professionals", "other_subject", "other_meaning", "other_business", "no_customer", "other_market",
    ]);
    expect(request.messages[0].content).toContain("Places it says it works in: Studio in Via Roma 1, Bergamo");
    expect(request.messages[0].content).toContain("Competitors (other businesses): Foto Rossi");
    expect(request.system).not.toContain("When unsure, it fits");
    expect(request.system).toContain("3. Language:");
  });

  it("only gives the free pass to what the model already passed", async () => {
    const check = await checkFit(scope, [
      { term: "wedding photographer los angeles", freeOnly: true },
      { term: "fotografo matrimonio", freeOnly: true },
    ]);
    expect(check.rejected.map((entry) => entry.term)).toEqual(["wedding photographer los angeles"]);
    expect(ai.create).not.toHaveBeenCalled();
  });

  it("shows the topic a keyword is planned under", async () => {
    ai.create.mockResolvedValue(answer([{ n: 1, fit: true, why: "fits" }]));
    await checkFit(scope, [{ term: "studio rental cost", topic: "Photo studio rental" }]);
    expect(ai.create.mock.calls[0][0].messages[0].content).toContain("1. studio rental cost (topic: Photo studio rental)");
  });

  it("keeps a keyword the model leaves out or answers badly", async () => {
    ai.create.mockResolvedValue(answer([{ n: 7, fit: false, why: "other_subject" }, { n: 1, fit: "no" as never, why: "x" }]));
    const check = await checkFit(scope, [{ term: "fotografo eventi" }, { term: "video aziendale" }]);
    expect(check.rejected).toEqual([]);
    expect(check.passed).toEqual(["fotografo eventi", "video aziendale"]);
  });

  it("sends a large set in turns", async () => {
    ai.create.mockImplementation(async () => answer([]));
    const items = Array.from({ length: FIT_BATCH + 5 }, (_, i) => ({ term: `keyword ${i}` }));
    const check = await checkFit(scope, items);
    expect(ai.create).toHaveBeenCalledTimes(2);
    expect(check.sentToModel).toBe(FIT_BATCH + 5);
  });

  it("falls back to the free pass without a key, without a profile, or when the model fails", async () => {
    ai.configured = false;
    let check = await checkFit(scope, [{ term: "photo studio miami" }, { term: "dandy's world" }]);
    expect(check.rejected.map((entry) => entry.term)).toEqual(["photo studio miami"]);
    expect(check.modelSkipped).toBe("ANTHROPIC_API_KEY is not set");

    ai.configured = true;
    const empty = businessScope({ ...site, industry: null, description: null, services: [] }, EMPTY_SHEET);
    check = await checkFit(empty, [{ term: "dandy's world" }]);
    expect(check.modelSkipped).toBe("no profile to judge by");
    expect(ai.create).not.toHaveBeenCalled();

    ai.create.mockRejectedValue(new Error("Model down"));
    check = await checkFit(scope, [{ term: "photo studio miami" }, { term: "dandy's world" }]);
    expect(check.rejected.map((entry) => entry.term)).toEqual(["photo studio miami"]);
    expect(check.passed).toEqual([]);
    expect(check.modelSkipped).toBe("Model down");
  });

  it.each([false, true])("keeps what an earlier batch decided when a later one fails (strict: %s)", async (strict) => {
    const items = Array.from({ length: FIT_BATCH + 3 }, (_, i) => ({ term: `parola ${i}` }));
    ai.create.mockResolvedValueOnce(answer(items.slice(0, FIT_BATCH).map((_, i) => ({ n: i + 1, fit: i !== 4, why: i === 4 ? "other_subject" : i === 5 ? "for_professionals" : "fits" }))));
    ai.create.mockRejectedValue(new Error("Model down"));
    const check = await checkFit(scope, items, { strict });
    expect(check.rejected).toEqual([{ term: "parola 4", reason: "ai: not about its services" }]);
    expect(check.passed).toHaveLength(FIT_BATCH - 1);
    expect(check.professional).toEqual(["parola 5"]);
    expect(check.modelSkipped).toBe("Model down");
    expect(check.decisions).toHaveLength(items.length);
    expect(check.decisions.filter((entry) => entry.decision === "unchecked").map((entry) => entry.term)).toEqual(["parola 150", "parola 151", "parola 152"]);
    // Strict asks the failed batch once more; otherwise the calls are the ones it always made.
    expect(ai.create).toHaveBeenCalledTimes(strict ? 3 : 2);
  });

  /* What the model says of "parola uno", beside a good answer for "parola due". */
  const oddAnswers: [string, { n: number; fit: boolean; why: string }[]][] = [
    ["left out", []],
    ["fit, with a reason to reject", [{ n: 1, fit: true, why: "other_market" }]],
    ["no fit, for the reason that it fits", [{ n: 1, fit: false, why: "fits" }]],
    ["answered twice", [{ n: 1, fit: true, why: "fits" }, { n: 1, fit: false, why: "other_subject" }]],
    ["a number out of range", [{ n: 9, fit: true, why: "fits" }]],
  ];
  it.each(oddAnswers)("strict: %s is no answer, and only that keyword is asked about once more", async (_name, odd) => {
    ai.create.mockResolvedValueOnce(answer([...odd, { n: 2, fit: true, why: "fits" }])).mockResolvedValueOnce(answer([]));
    const check = await checkFit(scope, [{ term: "parola uno" }, { term: "parola due" }], { strict: true });
    expect(check.decisions).toEqual([
      { term: "parola uno", decision: "unchecked", by: "none", reason: null },
      { term: "parola due", decision: "fits", by: "ai", reason: null },
    ]);
    expect(check.passed).toEqual(["parola due"]);
    expect(check.rejected).toEqual([]);
    expect(ai.create).toHaveBeenCalledTimes(2);
    expect(ai.create.mock.calls[1][0].messages[0].content).not.toContain("parola due");
    expect(check.usage.inputTokens).toBe(1600);
  });

  it("strict: without an answer only what certainly names something it sells may be planned", async () => {
    ai.create.mockResolvedValue({ stop_reason: "max_tokens", usage: { input_tokens: 10, output_tokens: 5 }, content: [] });
    const check = await checkFit(scope, [{ term: "wedding photography prices milano" }, { term: "wedding dress" }, { term: "corporate video miami" }], { strict: true });
    expect(check.decisions.map(({ decision, by }) => [decision, by])).toEqual([["fits", "service_match"], ["unchecked", "none"], ["rejected", "market"]]);
    expect(check.passed).toEqual([]);
    // Paid for, though it could not be used: the call and its one repeat.
    expect(check.usage).toEqual({ inputTokens: 20, outputTokens: 10 });
  });

  it("names the market a place falls outside of", () => {
    expect(marketRejection("studio fotografico milano", scope)).toBeNull();
    expect(marketRejection("photo studio brooklyn", scope)).toMatch(/^market: names "brooklyn"/);
  });
});

describe("admitTopics", () => {
  it("keeps only keywords decided as fitting and the customer's own, and renames a topic whose name is not", () => {
    const said = (term: string, decision: FitDecision["decision"]): FitDecision => ({ term, decision, by: "ai", reason: null });
    const admitted = admitTopics(
      [
        { name: "Celebrity weddings", pillarKeyword: "mtv vmas", terms: ["mtv vmas", "fotografo matrimonio", "parola"] },
        { name: OTHER_TOPIC, pillarKeyword: "video aziendale", terms: ["video aziendale", "Noleggio droni"] },
        { name: "Nothing left", pillarKeyword: "parola", terms: ["parola"] },
      ],
      { decisions: [said("mtv vmas", "rejected"), said("fotografo matrimonio", "fits"), said("parola", "unchecked"), said("video aziendale", "professional"), said("Noleggio droni", "rejected"), said("Nothing left", "fits")] },
      new Set(["noleggio droni"]),
    );
    expect(admitted).toEqual({
      clusters: [
        { name: "fotografo matrimonio", pillarKeyword: "fotografo matrimonio", terms: ["fotografo matrimonio"] },
        { name: OTHER_TOPIC, pillarKeyword: "video aziendale", terms: ["video aziendale", "Noleggio droni"] },
      ],
      rejected: ["mtv vmas"],
      unchecked: ["parola"],
      riskyTyped: ["Noleggio droni"],
    });
  });
});

describe("topicTitles", () => {
  it.each([
    ["a raw search gives way to the topic's name", "platouri aperitive pret cluj", "platouri aperitive pret cluj", "Platouri pentru petreceri", "Platouri pentru petreceri: ghid practic"],
    ["another town than its keyword's", "Catering de nuntă în Timișoara", "catering nuntă", "Catering pentru nunți", "Catering pentru nunți: ghid practic"],
    ["a name that says nothing more", "Catering de nuntă în Timișoara", "catering nuntă", "catering nuntă", "Catering nuntă: ghid practic"],
    ["a written title stays", "Cât costă un platou festiv în Cluj", "platouri aperitive pret cluj", "Platouri", "Cât costă un platou festiv în Cluj"],
    ["a short keyword is a title like any other", "platouri festive", "platouri festive", "Platouri pentru petreceri", "platouri festive"],
  ])("%s", (_name, title, targetKeyword, clusterName, expected) => {
    expect(topicTitles([{ title, targetKeyword, clusterName }], CATERER.scope, "Romanian")[0].title).toBe(expected);
  });
});

describe("withoutRejected", () => {
  it("drops rejected keywords, hands a topic to its next keyword, and drops an empty topic", () => {
    const rejected = new Set(["rent photo studio new york", "photo studio los angeles"]);
    const result = withoutRejected(
      [
        { name: "Studio rental", pillarKeyword: "Rent photo studio New York", terms: ["Rent photo studio New York", "noleggio studio fotografico"] },
        { name: "US studios", pillarKeyword: "photo studio los angeles", terms: ["photo studio los angeles"] },
        { name: "Weddings", pillarKeyword: "fotografo matrimonio", terms: ["fotografo matrimonio"] },
      ],
      rejected,
    );
    expect(result.clusters).toEqual([
      { name: "Studio rental", pillarKeyword: "noleggio studio fotografico", terms: ["noleggio studio fotografico"] },
      { name: "Weddings", pillarKeyword: "fotografo matrimonio", terms: ["fotografo matrimonio"] },
    ]);
    expect(result.dropped).toEqual(["Rent photo studio New York", "photo studio los angeles"]);
  });
});
