import { describe, expect, it } from "vitest";

import { dealSlots } from "./calendar";
import type { KeywordCluster } from "./cluster";
import { keepOffers, LEAD_TOPICS, leadWithOffers, namesOffer, sameStem, type LeadContext, type TermFacts } from "./first-topics";
import { CATERER, MEASURED, TEA_SHOP, WEB_AGENCY } from "./first-topics.fixtures";
import { rankKeywords } from "./score";
import type { BusinessScope } from "./topic-fit";
import { normalizeTerm } from "./variants";

/*
  A trial customer's first article was about a dish it does not sell
  (December 2026): the plan began with the highest score, whatever the
  business. Every business here is made up.
*/

type Fixture = { scope: BusinessScope; rows: { term: string; volume: number | null; difficulty: number | null; cpc: number | null; intent: "informational" | "commercial" | "transactional" | "navigational" | null }[] };

const topic = (term: string, offers?: string[]): KeywordCluster => ({ name: term, pillarKeyword: term, terms: [term], ...(offers ? { offers } : {}) });

function setUp(fixture: Fixture, change: Partial<LeadContext> = {}) {
  const ranked = rankKeywords(fixture.rows);
  const facts: TermFacts = new Map(ranked.map((row) => [normalizeTerm(row.term), { intent: row.intent, score: row.priorityScore }]));
  const context: LeadContext = { scope: fixture.scope, siteType: "business", facts, ...change };
  return { ranked, context, topics: ranked.map((row) => topic(row.term)) };
}
const firstThree = (topics: KeywordCluster[]) => dealSlots(topics, 30).slice(0, 3).map((slot) => slot.keyword);

describe("the first articles of a business", () => {
  it("a caterer with hardly any difficulty data: what it sells, in its city, not a dish", () => {
    const { topics, context } = setUp(CATERER);
    expect(firstThree(leadWithOffers(topics, LEAD_TOPICS, context))).toEqual(["catering cluj", "catering firme cluj", "catering nuntă cluj"]);
  });

  it("an agency whose profile is in another language than its keywords: the terms the clustering named", () => {
    const { topics, context } = setUp(WEB_AGENCY);
    const named = ["realizzazione siti web verona", "creazione sito e-commerce", "web agency milano"];
    const lead = firstThree(leadWithOffers(topics.map((t) => (named.includes(t.pillarKeyword) ? topic(t.pillarKeyword, [t.pillarKeyword]) : t)), LEAD_TOPICS, context));
    expect(lead.slice(0, 2)).toEqual(["realizzazione siti web verona", "creazione sito e-commerce"]);
    // Named by the model, but in another city: its word is a hint, not enough.
    expect(lead).not.toContain("web agency milano");
    expect(lead).not.toContain("html");
  });

  it("an English shop in Germany: its own city, not another one", () => {
    const { topics, context } = setUp(TEA_SHOP);
    const lead = firstThree(leadWithOffers(topics, LEAD_TOPICS, context));
    expect(lead[0]).toBe("tea shop berlin");
    expect(lead).toContain("tea tasting berlin");
    expect(lead).not.toContain("caffeine");
    expect(lead).not.toContain("tea shop munich");
  });

  it("a well measured site keeps buyers' terms in front of the encyclopedia's", () => {
    const { topics, context } = setUp(MEASURED);
    const lead = firstThree(leadWithOffers(topics, LEAD_TOPICS, context));
    expect(lead).toEqual(expect.arrayContaining(["teeth whitening dublin", "invisalign dublin"]));
    expect(lead).not.toContain("teeth");
  });

  it("loses and adds no keyword, and leaves the topics after the first ones in their order", () => {
    const { topics, context } = setUp(CATERER);
    const led = leadWithOffers(topics, LEAD_TOPICS, context);
    expect(led.flatMap((t) => t.terms).sort()).toEqual(topics.flatMap((t) => t.terms).sort());
    const lead = new Set(led.slice(0, 3).map((t) => t.pillarKeyword));
    expect(led.slice(3)).toEqual(topics.filter((t) => !lead.has(t.pillarKeyword)));
  });

  it("takes different topics first, and a second term of one topic before a term that does not fit", () => {
    const { context } = setUp(CATERER);
    const one: KeywordCluster = { name: "Catering", pillarKeyword: "catering nuntă cluj", terms: ["catering nuntă cluj", "catering firme cluj"] };
    const dish = topic("plăcintă");
    const led = leadWithOffers([dish, one], LEAD_TOPICS, context);
    expect(dealSlots(led, 3).map((slot) => slot.keyword)).toEqual(["catering firme cluj", "catering nuntă cluj", "plăcintă"]);
    // The second one keeps its topic's name, which the calendar files it under.
    expect(led.slice(0, 2).map((t) => t.name)).toEqual(["Catering", "Catering"]);
    // With another topic that fits, that one goes second.
    const platters = topic("platouri festive");
    expect(dealSlots(leadWithOffers([dish, one, platters], 2, context), 2).map((slot) => slot.keyword)).toEqual(["catering firme cluj", "platouri festive"]);
  });

  it("does not plan the same article twice under a city's two names", () => {
    const { context } = setUp(CATERER);
    const led = leadWithOffers([topic("catering cluj"), topic("catering cluj napoca"), topic("platouri festive")], 2, context);
    expect(led.slice(0, 2).map((t) => t.pillarKeyword)).toEqual(["catering cluj", "platouri festive"]);
  });

  it("never leaves the plan empty: when nothing fits, several words and a buyer's search go before the bare word", () => {
    const { context } = setUp(CATERER);
    const led = leadWithOffers([topic("plăcintă"), topic("rețete aperitive"), topic("supermarket non stop")], LEAD_TOPICS, context);
    expect(led.map((t) => t.pillarKeyword)).toEqual(["supermarket non stop", "rețete aperitive", "plăcintă"]);
    expect(leadWithOffers([topic("plăcintă")], LEAD_TOPICS, context)).toHaveLength(1);
  });

  it("takes the customer's own keyword before one that does not fit, and never a professional's or a deleted article's", () => {
    const { topics, context } = setUp(CATERER);
    const facts: TermFacts = new Map(context.facts).set("sarmale la comandă", { intent: null, score: null, manual: true });
    const led = leadWithOffers([topic("plăcintă"), topic("sarmale la comandă")], LEAD_TOPICS, { ...context, facts });
    expect(led[0].pillarKeyword).toBe("sarmale la comandă");
    expect(firstThree(leadWithOffers(topics, LEAD_TOPICS, { ...context, skip: new Set(["catering cluj"]) }))).not.toContain("catering cluj");
  });
});

describe("what stays as it was", () => {
  it("a website that has had its first three articles", () => {
    const { topics, context } = setUp(CATERER);
    expect(leadWithOffers(topics, 0, context)).toBe(topics);
    expect(leadWithOffers(topics, -2, context)).toBe(topics);
  });

  it("a publisher, and a website nothing is known about", () => {
    const { topics, context } = setUp(CATERER);
    expect(leadWithOffers(topics, LEAD_TOPICS, { ...context, siteType: "publisher" })).toBe(topics);
    const unknown = { ...CATERER.scope, industry: null, description: null, services: [] };
    expect(leadWithOffers(topics, LEAD_TOPICS, { ...context, scope: unknown })).toBe(topics);
  });
});

describe("keepOffers", () => {
  it("keeps terms the business sells within Free's ten, in place of the lowest-scored", () => {
    const { ranked, context } = setUp(CATERER);
    // As if volume alone had decided: no term of the business among the ten.
    const byVolume = [...ranked].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
    expect(byVolume.slice(0, 10).map((row) => row.term)).not.toContain("catering cluj");
    const kept = keepOffers(byVolume, 10, LEAD_TOPICS, context).map((row) => row.term);
    expect(kept).toHaveLength(10);
    expect(kept).toEqual(expect.arrayContaining(["catering cluj", "catering firme cluj", "catering nuntă cluj"]));
    expect(kept.slice(0, 3)).toEqual(byVolume.slice(0, 3).map((row) => row.term));
  });

  it("changes nothing with room for all of them, or with the best ones kept already", () => {
    const { ranked, context } = setUp(CATERER);
    expect(keepOffers(ranked, 500, LEAD_TOPICS, context)).toEqual(ranked);
    expect(keepOffers(ranked, 0, LEAD_TOPICS, context)).toEqual([]);
    const best = [...ranked].sort((a, b) => Number(b.term.includes("cluj")) - Number(a.term.includes("cluj")));
    expect(keepOffers(best, 10, LEAD_TOPICS, context)).toEqual(best.slice(0, 10));
  });
});

describe("namesOffer: proof without a model that a keyword names something sold", () => {
  const yoga: BusinessScope = { ...TEA_SHOP.scope, brandName: "Asana Example", industry: "Yoga studio", description: "Yoga classes.", services: ["Yoga classes"], competitors: ["Yoga Classes Rival"], market: { country: "Germany", area: null, language: "English", servesWidely: true } };
  it.each([
    ["platouri festive pret cluj", CATERER.scope, true],
    ["platou festiv", CATERER.scope, true],
    ["catering", CATERER.scope, false],
    ["catering firme cluj", CATERER.scope, true],
    ["catering firme timisoara", CATERER.scope, false],
    ["platouri festive chisinau", CATERER.scope, false],
    ["rețete platouri festive", CATERER.scope, false],
    ["plăcintă", CATERER.scope, false],
    ["pret cluj", CATERER.scope, false],
    ["yoga classes", yoga, true],
    ["yoga clothes", yoga, false],
    ["online yoga classes", yoga, false],
    ["yoga classes new york", yoga, false],
    ["yoga classes rival prices", yoga, false],
  ])("%s", (term, scope, expected) => {
    expect(namesOffer(term, scope)).toBe(expected);
  });
});

describe("sameStem", () => {
  it.each([["nunta", "nunti"], ["siti", "sito"], ["catering", "caterer"], ["platou", "platouri"], ["implant", "implants"]])("%s / %s are one word", (a, b) => {
    expect(sameStem(a, b)).toBe(true);
  });
  it.each([["cart", "cars"], ["web", "wet"], ["tea", "team"], ["plante", "platou"], ["menu", "mens"]])("%s / %s are not", (a, b) => {
    expect(sameStem(a, b)).toBe(false);
  });
  it("reads a German compound only where words are compounds", () => {
    expect(sameStem("hochzeitstorten", "torten", true)).toBe(true);
    expect(sameStem("hochzeitstorten", "torten")).toBe(false);
  });
});
