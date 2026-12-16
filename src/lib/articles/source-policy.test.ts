import { describe, expect, it } from "vitest";

import type { ExcludedSeller, SellerContext } from "./guard-types";
import { researchTally } from "./research-diagnostics";
import { hostKey, hostRole, sellersNamedIn } from "./source-policy";

const seller: SellerContext = {
  ownNames: ["Platouri Demo", "shop"], ownHosts: ["shop.example", "www.shop.example"], industry: "Catering", services: ["Platou aperitiv", "Catering pentru evenimente"],
  country: "Romania", language: "Romanian", area: "Cluj", places: ["Livrare în Cluj"], servesWidely: false, allowedCompetitors: [],
  competitors: [
    { name: "Gustări Rapide SRL", host: "www.rival.example" },
    { name: null, host: "bücher-rival.example" },
    { name: "Vecina", host: "vecina.myshopify.com" },
    { name: "Casa Verde", host: "facebook.com" },
    { name: "Bloom", host: null },
    { name: "Platouri Festive", host: null },
    { name: "Best Catering", host: null },
    { name: "AB", host: null },
    { name: "Platouri Demo", host: null },
  ],
};

describe("hostKey", () => {
  it.each([
    ["https://WWW.Rival.Example./x?y#z", "rival.example"],
    ["rival.example:8080/pret", "rival.example"],
    ["//rival.example/a", "rival.example"],
    ["https://bücher.example/", "xn--bcher-kva.example"],
    ["/despre-noi", null], ["#sus", null], ["mailto:a@rival.example", null], ["", null],
  ])("%s -> %s", (url, host) => expect(hostKey(url)).toBe(host));
});

describe("hostRole", () => {
  it.each([
    ["https://blog.shop.example/x", "own"],
    ["https://rival.example/pret", "competitor"],
    ["https://comenzi.rival.example./", "competitor"],
    ["https://BÜCHER-rival.example/", "competitor"],
    // Not the same site: no part of the text, no "last two labels".
    ["https://notrival.example/", "other"], ["https://rival.example.org/", "other"], ["https://example/", "other"],
    // One tenant of a platform, never its neighbours or the platform.
    ["https://vecina.myshopify.com/products/x", "competitor"], ["https://alta.myshopify.com/", "other"], ["https://myshopify.com/", "other"],
    ["https://www.facebook.com/CasaVerde/", "competitor"], ["https://www.facebook.com/altcineva/", "other"], ["https://facebook.com/", "other"],
    ["/pagina", "other"],
  ])("%s is %s", (url, role) => expect(hostRole(url, seller)).toBe(role));

  it("counts a competitor the customer asked for as any other site", () => {
    expect(hostRole("https://rival.example/", { ...seller, allowedCompetitors: ["Gustări Rapide SRL"] })).toBe("other");
  });
});

describe("sellersNamedIn", () => {
  const names = (text: string, context: Partial<SellerContext> = {}, excluded: ExcludedSeller[] = []) =>
    sellersNamedIn(text, { ...seller, ...context }, excluded).map((found) => found.name);

  it.each<[string, string[]]>([
    ["La GUSTARI RAPIDE găsiți platouri.", ["Gustări Rapide SRL"]],
    ["Oferta Gustări Rapide-ului este mare.", ["Gustări Rapide SRL"]],
    ["Vezi comenzi.rival.example/oferte pentru detalii.", ["Gustări Rapide SRL"]],
    ["Alegeți gustări, rapide sau nu.", []],
    ["Comandați de la Bloom sau din altă parte.", ["Bloom"]],
    ["Florile bloom in aprilie.", []],
    // Only the customer's own trade, and generic words.
    ["Alegeți platouri festive pentru masă.", []], ["The best catering for a party.", []], ["Best Catering in Cluj", []],
    ["Comandați de la Platouri Festive.", ["Platouri Festive"]],
    ["Platouri Demo livrează în Cluj.", []], ["Grupa AB este rară.", []],
  ])("%s", (text, expected) => expect(names(text)).toEqual(expected));

  it("respects the language, the customer's own name and its permission", () => {
    const german = { language: "German", competitors: [{ name: "Blume", host: null }] };
    expect(names("Eine Blume passt immer.", german)).toEqual([]);
    expect(names("Bei Blume finden Sie mehr.", german)).toEqual(["Blume"]);
    expect(names("Bloom Studio vă ajută.", { ownNames: ["Bloom Studio"] })).toEqual([]);
    expect(names("Gustări Rapide are alt meniu.", { allowedCompetitors: ["Gustări Rapide SRL"] })).toEqual([]);
  });

  it("finds a seller research refused, but not the marketplace it was listed on", () => {
    const excluded = [{ host: "casagusturilor.example", name: null }, { host: "etsy.com", name: "Etsy" }];
    const [found, ...rest] = sellersNamedIn("Pe Etsy sunt multe. Casa Gusturilor vinde platouri.", seller, excluded);
    expect(rest).toEqual([]);
    expect(found).toMatchObject({ name: "casagusturilor.example", excerpt: expect.stringContaining("Casa Gusturilor vinde") });
  });
});

describe("researchTally", () => {
  it.each<[string[], number, string]>([
    [["no_market"], 0, "no_market"],
    [["search_failed", "search_failed"], 0, "search_failed"],
    [["search_done", "zero_results"], 0, "zero_results"],
    [["search_done", "refused_seller"], 0, "only_sellers"],
    [["search_done", "candidate", "rank_none"], 0, "nothing_relevant"],
    [["search_done", "candidate", "thin_text", "http_4xx", "http_4xx"], 1, "http_4xx"],
    [["search_done", "candidate", "http_4xx", "read", "read"], 2, "enough_sources"],
  ])("%j with %i read is %s", (outcomes, read, outcome) => {
    const tally = researchTally();
    outcomes.forEach((word) => tally.onSource({ url: "https://secret.example/", outcome: word }));
    expect(tally.result(read).outcome).toBe(outcome);
    expect(JSON.stringify(tally.result(read))).not.toContain("secret");
  });

  it("keeps each refused seller once, with its name when one is known", () => {
    const tally = researchTally();
    tally.onExcluded({ host: "www.rival.example", name: null });
    tally.onExcluded({ host: "rival.example", name: "Rival" });
    tally.onExcluded({ host: "rival.example", name: null });
    expect(tally.excluded()).toEqual([{ host: "rival.example", name: "Rival" }]);
  });
});
