import { describe, expect, it } from "vitest";

import { acceptable, bannerWords, clean, homepageHeadline, LIMITS, oneLine, readHomepage, type WordsInput } from "./words";

/**
 * The monthly banner's words (docs/monthly-banner.md): only the business's own words or its analysis, never a figure
 * or a claim RepGet did not check, and no banner without a name or a headline.
 */

const base: WordsInput = {
  brandName: "Brightframe Studio",
  custom: { headline: null, line: null },
  homepage: null,
  analysis: { description: null, language: "English" },
};

describe("monthly banner words", () => {
  it("uses the customer's own banner words first, as written", () => {
    const words = bannerWords({
      ...base,
      custom: { headline: "Pictures that sell your product", line: "Studio days in Lyon, 2 a week" },
      homepage: { h1: "Product photography", title: null, description: "Short films for small brands." },
    });
    expect(words).toEqual({ ok: true, brandName: "Brightframe Studio", headline: "Pictures that sell your product", line: "Studio days in Lyon, 2 a week", from: "settings" });
  });

  it("takes the homepage's main heading and its description's first sentence", () => {
    const words = bannerWords({
      ...base,
      homepage: { h1: "Product photography for small brands", title: "Brightframe Studio | Home", description: "Pictures and short films that show what you make. Book a studio day." },
    });
    expect(words).toMatchObject({ ok: true, headline: "Product photography for small brands", line: "Pictures and short films that show what you make", from: "homepage" });
  });

  it("falls back to the part of the title that is not the name", () => {
    expect(homepageHeadline({ h1: "Brightframe Studio", title: "Home - Brightframe Studio - Product photography in Lyon", description: null }, "Brightframe Studio")).toBe(
      "Product photography in Lyon",
    );
    expect(homepageHeadline({ h1: null, title: "Brightframe Studio", description: null }, "Brightframe Studio")).toBeNull();
  });

  it("never repeats a figure, a price or a claim RepGet did not check", () => {
    for (const text of ["Up to 50% off all portraits", "Free delivery on every order", "The best photographers in Lyon", "Since 1998", "Photos from 99 EUR", "Book today only, last places"]) {
      expect(acceptable(text, LIMITS.headline), text).toBe(false);
    }
    const words = bannerWords({ ...base, homepage: { h1: "Black Friday: 40% off", title: "Brightframe Studio | Spring sale -20%", description: "Free shipping on all prints." } });
    expect(words).toEqual({ ok: false, reason: "no_words" });
  });

  it("checks claims in the website's language too", () => {
    expect(acceptable("Livrare gratuită în toată țara", LIMITS.headline)).toBe(false);
    expect(acceptable("Mobilier din lemn masiv, făcut în atelier", LIMITS.headline)).toBe(true);
    expect(acceptable("Kostenloser Versand", LIMITS.headline)).toBe(false);
  });

  it("leaves generic page names out", () => {
    expect(bannerWords({ ...base, homepage: { h1: "Welcome", title: "Home", description: null } })).toEqual({ ok: false, reason: "no_words" });
  });

  it("uses the analysis only for an English website, as the headline with no line", () => {
    const analysis = { description: "Brightframe Studio makes product photographs for small brands. It works from Lyon.", language: "English" };
    expect(bannerWords({ ...base, analysis })).toMatchObject({ ok: true, headline: "Brightframe Studio makes product photographs for small brands", line: null, from: "analysis" });
    // The analysis writes in English: never on an Italian website's banner.
    expect(bannerWords({ ...base, analysis: { ...analysis, language: "Italian" } })).toEqual({ ok: false, reason: "no_words" });
  });

  it("gives no banner without a name", () => {
    expect(bannerWords({ ...base, brandName: "  ", custom: { headline: "Anything", line: null } })).toEqual({ ok: false, reason: "no_name" });
    expect(bannerWords({ ...base, brandName: null, custom: { headline: "Anything", line: null } })).toEqual({ ok: false, reason: "no_name" });
  });

  it("drops pictograms and shortens the customer's long words at a word", () => {
    expect(clean("  Fresh bread 🍞 every morning ✨ ")).toBe("Fresh bread every morning");
    const words = bannerWords({ ...base, custom: { headline: "A very long headline that the customer typed in the settings and never meant for a picture", line: null } });
    expect(words.ok && words.headline.length).toBeLessThanOrEqual(LIMITS.headline.max + 1);
    expect(words.ok && words.headline.endsWith("…")).toBe(true);
  });

  it("reads a homepage's heading, title and description", () => {
    const html = `<html><head><title>Casa Lumen | Lámparas</title><meta name="description" content="Hechas a mano en el taller."></head><body><h1> Lámparas <b>sopladas</b> a mano </h1><h1>Otra</h1></body></html>`;
    expect(readHomepage(html)).toEqual({ h1: "Lámparas sopladas a mano", title: "Casa Lumen | Lámparas", description: "Hechas a mano en el taller." });
    expect(readHomepage(`<meta property="og:description" content="Only og">`).description).toBe("Only og");
  });
});

describe("even gaps between words", () => {
  it("puts every kind of space and line break as one plain space, letters composed", () => {
    expect(oneLine("Fournitures  de\u00a0bateau\u2009choisies\nau\tport\u3000ici")).toBe("Fournitures de bateau choisies au port ici");
    expect(oneLine("Pa\u0306durea\u200bVerde \u200e Atelier")).toBe("Pădurea Verde Atelier");
    expect(oneLine("Bra\u0219ov")).toBe("Brașov");
    expect(clean(" Roggenbrot  und\r\nHochzeitstorten ")).toBe("Roggenbrot und Hochzeitstorten");
    expect(oneLine(null)).toBe("");
  });
});
