import { describe, expect, it } from "vitest";

import { LOCALES } from "./config";
import { DEC19_NETWORK_COPY } from "./dec19-network";
import { plural } from "./format";

describe("the Network's words of 19 December 2026", () => {
  const flat = (value: object, path = ""): [string, string][] => Object.entries(value).flatMap(([key, item]) => (typeof item === "string" ? [[`${path}${key}`, item] as [string, string]] : flat(item as object, `${path}${key}.`)));

  it("are written in all six languages", () => {
    const english = new Map(flat(DEC19_NETWORK_COPY.en));
    for (const locale of LOCALES) {
      const words = flat(DEC19_NETWORK_COPY[locale]);
      expect(words.map(([key]) => key)).toEqual([...english.keys()]);
      for (const [key, text] of words) {
        expect(text.trim(), `${locale} ${key}`).not.toBe("");
        if (locale !== "en") expect(text, `${locale} ${key}`).not.toBe(english.get(key));
      }
    }
  });

  it("count the photos that were left out", () => {
    const left = (locale: (typeof LOCALES)[number], n: number) => plural(DEC19_NETWORK_COPY[locale].photos.leftOut, n, { n });
    expect([left("en", 1), left("en", 3)]).toEqual(["1 photo was not added.", "3 photos were not added."]);
    expect([left("ro", 1), left("ro", 3), left("ro", 25)]).toEqual(["O fotografie nu a fost adăugată.", "3 fotografii nu au fost adăugate.", "25 de fotografii nu au fost adăugate."]);
    for (const locale of LOCALES) for (const n of [1, 2, 30]) expect(left(locale, n)).not.toMatch(/[|{}]/);
  });
});
