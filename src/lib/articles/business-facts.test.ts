import { describe, expect, it } from "vitest";

import type { BusinessFact, BusinessSheet } from "@/lib/quality/facts";

import { amountsIn, factsForTopic, withoutPriceConflicts } from "./business-facts";

const fact = (kind: BusinessFact["kind"], text: string, over: Partial<BusinessFact> = {}): BusinessFact => ({ kind, text, sourceUrl: null, origin: "site", ...over });
const sheet = (language: string, facts: BusinessFact[], area: string | null = null): BusinessSheet => ({ facts, market: { country: null, area, language, servesWidely: false }, competitors: [], updatedAt: null });
const topic = (title: string, targetKeyword: string, relatedKeywords: string[] = []) => ({ title, targetKeyword, relatedKeywords });

describe("the facts for an article on the safer rules", () => {
  it.each([
    [
      "one strong product word, in another form",
      sheet("Romanian", [fact("price", "Platou cu brânzeturi, 150 lei"), fact("service", "Torturi pentru nunți"), fact("price", "Plata cu cardul, comision 5 lei")]),
      topic("Cum alegi platourile pentru aniversare", "platouri aniversare"),
      ["Platou cu brânzeturi, 150 lei"],
      [],
    ],
    [
      "a German compound and its plural",
      sheet("German", [fact("price", "Schnittchenplatte für 10 Personen ab 89 €"), fact("price", "Mietgeschirr ab 2 €")]),
      topic("Welche Platten passen zur Firmenfeier?", "Platten Firmenfeier"),
      ["Schnittchenplatte für 10 Personen ab 89 €"],
      [],
    ],
    [
      "the industry's word or the town alone is not enough",
      sheet("English", [fact("price", "Corporate video from €900"), fact("package", "Wedding video package in Milan, €1,900"), fact("service", "Event video in Milan"), fact("service", "Drone video editing")], "Milan"),
      topic("What a wedding video costs in Milan", "wedding video Milan"),
      ["Wedding video package in Milan, €1,900"],
      ["Wedding video package in Milan, €1,900"],
    ],
  ])("match on %s", (_, facts, about, guarded, today) => {
    expect(factsForTopic(facts, about, undefined, { guarded: true }).map((entry) => entry.text)).toEqual(guarded);
    expect(factsForTopic(facts, about).map((entry) => entry.text)).toEqual(expect.arrayContaining(today));
    if (today.length === 0) expect(factsForTopic(facts, about).map((entry) => entry.text)).not.toEqual(guarded);
  });

  it("put the matching offer's price first and the owner's word over the page's, at most twelve", () => {
    const facts = sheet("English", [
      ...Array.from({ length: 20 }, (_, index) => fact("location", `Shop number ${index} in town`)),
      fact("price", "Party platter for 6, £45", { sourceUrl: "https://shop.example/party-platter" }),
      fact("price", "Party platter for 6, £49", { origin: "customer" }),
      fact("price", "Party platter for 12, £85"),
    ]);
    const chosen = factsForTopic(facts, topic("Party platters for a birthday", "party platters"), undefined, { guarded: true });
    expect(chosen).toHaveLength(12);
    expect(chosen.slice(0, 2).map((entry) => entry.text)).toEqual(["Party platter for 6, £49", "Party platter for 12, £85"]);
  });

  it("leaves out two prices for one offer when nothing says which is right, never two sizes", () => {
    const page = (text: string, sourceUrl: string) => fact("price", text, { sourceUrl });
    const kept = (...facts: BusinessFact[]) => withoutPriceConflicts(facts).map((entry) => entry.text);
    expect(kept(page("Tort 120 lei", "https://shop.example/a"), page("Tort 140 lei", "https://shop.example/b"))).toEqual([]);
    expect(kept(page("Tort 120 lei", "https://shop.example/oferta"), page("Tort 140 lei", "https://shop.example/tort"))).toEqual(["Tort 140 lei"]);
    expect(kept(page("Tort 1 kg 120 lei", "https://shop.example/tort"), page("Tort 2 kg 230 lei", "https://shop.example/tort"))).toHaveLength(2);
  });

  it("reads amounts as they are written", () => {
    expect(amountsIn("€1.900, 1,900 EUR, 120,50 zł, 1 900 € and 0 lei for 6 persons").map((amount) => [amount.value, amount.currency])).toEqual([[1900, "EUR"], [1900, "EUR"], [120.5, "PLN"], [1900, "EUR"]]);
  });
});
