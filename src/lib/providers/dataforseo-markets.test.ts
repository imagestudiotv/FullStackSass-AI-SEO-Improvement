import { describe, expect, it } from "vitest";

import { effectiveMarket, labsMarket } from "./dataforseo-markets";

const site = (country: string | null, language: string | null) => ({ country, language });

describe("effectiveMarket", () => {
  it.each([
    ["its own pair", site("Romania", "Romanian"), { location: "Romania", language: "Romanian" }, null, null],
    ["names in other languages, and codes", site("Deutschland", "Deutsch"), { location: "Germany", language: "German" }, null, null],
    ["a country's short name", site("UK", "English"), { location: "United Kingdom", language: "English" }, null, null],
    ["English in Germany: reported, with another country's data named as such", site("Germany", "English"), null, "United States", "pair_unsupported"],
    ["Romanian in Germany", site("Germany", "Romanian"), null, "Romania", "pair_unsupported"],
    ["all countries", site(null, "Italian"), null, "Italy", "no_country"],
    ["a country without Google data", site("Atlantis", "French"), null, "France", "country_unlisted"],
    ["no language", site("Italy", null), null, undefined, "no_language"],
  ])("%s", (_name, input, pair, substitute, issue) => {
    const market = effectiveMarket(input);
    expect(market.pair).toEqual(pair);
    expect(market.substitute?.location ?? (substitute === undefined ? undefined : null)).toBe(substitute);
    expect(market.issue).toBe(issue);
  });

  it("keeps the owner's settings over what was read on the site, and fills only what is empty", () => {
    const read = { country: "United States", area: "Iasi", language: "English", servesWidely: false };
    expect(effectiveMarket(site("Romania", null), read)).toMatchObject({ country: "Romania", area: "Iasi", language: "English", issue: "pair_unsupported" });
    expect(effectiveMarket(site("Romania", "Romanian"), read)).toMatchObject({ pair: { location: "Romania", language: "Romanian" } });
  });
});

describe("labsMarket", () => {
  it("finds a country by its other names, and Romanian's home market", () => {
    expect(labsMarket("UK", "English")).toEqual({ location: "United Kingdom", language: "English", fallback: null });
    expect(labsMarket("Italia", "Italian").fallback).toBeNull();
    expect(labsMarket("Germany", "Romanian").location).toBe("Romania");
    // As before for a pair nobody offers.
    expect(labsMarket("Italy", "English")).toMatchObject({ location: "United States", language: "English" });
  });
});
