import { describe, expect, it } from "vitest";

import { LOCALES } from "./config";
import { DEC22_NETWORK_COPY } from "./dec22-network";
import { plural } from "./format";

describe("the Network's words of 22 December 2026", () => {
  const flat = (value: object, path = ""): [string, string][] => Object.entries(value).flatMap(([key, item]) => (typeof item === "string" ? [[`${path}${key}`, item] as [string, string]] : flat(item as object, `${path}${key}.`)));

  // Words that are the same in English ("Video" in Italian and German).
  const SAME: Partial<Record<string, string[]>> = { it: ["media.video", "media.videoN"], de: ["media.video", "media.videoN"] };

  it("are written in all six languages", () => {
    const english = new Map(flat(DEC22_NETWORK_COPY.en));
    for (const locale of LOCALES) {
      const words = flat(DEC22_NETWORK_COPY[locale]);
      expect(words.map(([key]) => key)).toEqual([...english.keys()]);
      for (const [key, text] of words) {
        expect(text.trim(), `${locale} ${key}`).not.toBe("");
        if (locale !== "en" && !SAME[locale]?.includes(key)) expect(text, `${locale} ${key}`).not.toBe(english.get(key));
      }
    }
  });

  it("say how long a post can still be edited, and why it cannot any more", () => {
    expect([1, 12].map((n) => plural(DEC22_NETWORK_COPY.en.edit.left, n, { n }))).toEqual(["You can edit it for 1 more minute.", "You can edit it for 12 more minutes."]);
    expect([1, 5, 25].map((n) => plural(DEC22_NETWORK_COPY.ro.edit.left, n, { n }))).toEqual(["O mai puteți modifica încă 1 minut.", "O mai puteți modifica încă 5 minute.", "O mai puteți modifica încă 25 de minute."]);
    for (const locale of LOCALES) {
      for (const n of [1, 2, 30]) expect(plural(DEC22_NETWORK_COPY[locale].edit.left, n, { n })).not.toMatch(/[|{}]/);
      expect(plural(DEC22_NETWORK_COPY[locale].edit.closed, 30, { minutes: 30 })).toContain("30");
    }
  });
});
