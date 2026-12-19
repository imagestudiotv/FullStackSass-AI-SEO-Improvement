import { describe, expect, it } from "vitest";

import { NETWORK_SEARCH_COPY, counted } from "@/lib/i18n/dec17-network-search";
import { LOCALES } from "@/lib/i18n/config";

import { clip, fold, FOLD_FROM, FOLD_TO, foldedWords, matchParts, readSearch, searchHref, SEARCH_MAX } from "./network-search-rules";
import { SEARCHES_PER_MINUTE, takeSearch } from "./search-limit";

/** Search Network's pure rules (16 Dec 2026 ticket). */

describe("a search's address", () => {
  it("holds the words, the tab and that tab's filters, and reads back the same", () => {
    const state = readSearch({ q: "  studio   photo ", type: "businesses", country: "Italy", author: "someone", limit: "40" });
    // "author" is not a filter of the Businesses tab.
    expect(state).toEqual({ q: "studio photo", scope: "businesses", filters: { country: "Italy" }, limit: 40 });
    const href = searchHref("it", state);
    expect(href).toBe("/it/network/search?q=studio+photo&type=businesses&country=Italy&limit=40");
    expect(readSearch(Object.fromEntries(new URLSearchParams(href.split("?")[1])))).toEqual(state);
    expect(searchHref("en", {})).toBe("/network/search");
  });

  it("falls back to All and keeps the limits", () => {
    expect(readSearch({ type: "nothing", limit: "99999" })).toMatchObject({ scope: "all", limit: SEARCH_MAX, q: "" });
    expect(readSearch({ q: "x".repeat(500), limit: "-5" })).toMatchObject({ q: "x".repeat(80), limit: 20 });
    expect(readSearch({ q: ["a", "b"] as unknown as string }).q).toBe("a");
  });
});

describe("how words are compared", () => {
  it("leaves accents and capitals out, letter for letter", () => {
    expect([...FOLD_FROM].length).toBe([...FOLD_TO].length);
    expect(FOLD_FROM).not.toMatch(/['\\]/);
    expect(fold("ȘTIRI Café Öl")).toBe("stiri cafe ol");
    expect(fold("Straße").length).toBe("Straße".length);
    expect(foldedWords("Café CAFE  #seo")).toEqual(["cafe", "seo"]);
  });

  it("marks what matches and keeps the text whole", () => {
    const parts = matchParts("Café Studio, cafes", ["cafe"]);
    expect(parts).toEqual([
      { text: "Café", match: true },
      { text: " Studio, ", match: false },
      { text: "cafe", match: true },
      { text: "s", match: false },
    ]);
    expect(matchParts("<b>x</b>", ["b"]).map((part) => part.text).join("")).toBe("<b>x</b>");
    expect(clip("one two three", 9)).toBe("one two…");
  });
});

describe("the brake on searching", () => {
  it("stops one visitor after the minute's number, not another, and lets them back in", () => {
    const now = 1_000_000;
    for (let i = 0; i < SEARCHES_PER_MINUTE; i += 1) expect(takeSearch("one", now)).toBe(true);
    expect(takeSearch("one", now + 1000)).toBe(false);
    expect(takeSearch("two", now + 1000)).toBe(true);
    expect(takeSearch("one", now + 61_000)).toBe(true);
  });
});

describe("counted phrases", () => {
  it("take each language's form", () => {
    const { results } = NETWORK_SEARCH_COPY.ro;
    expect([1, 3, 25].map((n) => counted(results, n, "ro"))).toEqual([results.one, results.few, results.other]);
    for (const locale of LOCALES) expect(counted(NETWORK_SEARCH_COPY[locale].results, 1, locale)).toBe(NETWORK_SEARCH_COPY[locale].results.one);
  });
});
