import { describe, expect, it } from "vitest";

import { countryCode, placeOutsideMarket, placesIn } from "./places";

const italy = { country: "Italy" };

describe("countryCode", () => {
  it.each([
    ["Italy", "IT"],
    ["Italia", "IT"],
    ["it", "IT"],
    ["United States", "US"],
    ["USA", "US"],
    ["UK", "GB"],
    ["España", "ES"],
    ["Deutschland", "DE"],
    ["România", "RO"],
  ])("%s -> %s", (value, code) => {
    expect(countryCode(value)).toBe(code);
  });

  it("knows nothing of what it cannot read", () => {
    expect(countryCode(null)).toBeNull();
    expect(countryCode("")).toBeNull();
    expect(countryCode("Atlantis")).toBeNull();
  });
});

describe("placeOutsideMarket", () => {
  // The live test of 2026-11-29: an Italian studio's keywords and plan.
  it.each([
    "rent photo studio new york",
    "noleggio studio fotografico new york",
    "photo studio los angeles",
    "wedding photographer texas",
    "studio fotografico londra",
    "fotografo matrimonio dubai",
    "best photographers in new mexico",
  ])("an Italian studio: %s is outside its market", (term) => {
    expect(placeOutsideMarket(term, italy)).not.toBeNull();
  });

  it.each([
    "studio fotografico milano",
    "fotografo matrimonio firenze",
    // A name the US shares with Italy is the Italian place for an Italian business.
    "wedding photographer venice",
    "photo studio rome",
    // A neighbouring country is the model's to judge.
    "fotografo lugano",
    "fotografo nizza",
    // No place at all.
    "servizio fotografico prodotti",
    // A style, not a place.
    "new york cheesecake ricetta",
    "pizza chicago style",
  ])("an Italian studio: %s is not decided here", (term) => {
    expect(placeOutsideMarket(term, italy)).toBeNull();
  });

  it("finds the longest name first", () => {
    expect(placesIn("photographer new mexico").map((place) => place.name)).toEqual(["new mexico"]);
    expect(placesIn("Fotógrafo São Paulo").map((place) => place.countries)).toEqual([["BR"]]);
  });

  it("decides nothing without a known country, or for a business that serves widely", () => {
    expect(placeOutsideMarket("photo studio new york", null)).toBeNull();
    expect(placeOutsideMarket("photo studio new york", { country: null })).toBeNull();
    expect(placeOutsideMarket("photo studio new york", { country: "Italy", servesWidely: true })).toBeNull();
    expect(placeOutsideMarket("photo studio new york", { country: "United States" })).toBeNull();
  });

  it("keeps words that only look like places", () => {
    // "como" is "how" in Spanish, "porto" a port in Italian, "nice" an English word.
    expect(placeOutsideMarket("como hacer fotos", { country: "Spain" })).toBeNull();
    expect(placeOutsideMarket("porto turistico foto", italy)).toBeNull();
    expect(placeOutsideMarket("nice wedding photos", { country: "United Kingdom" })).toBeNull();
  });
});
