import { describe, expect, it } from "vitest";

import { LOCALES } from "./config";
import { NETWORK_JOIN_COPY } from "./network-join";
import { POINTS_COPY } from "./network-points";
import { BENEFIT_KEYS, PRO_BENEFITS_COPY } from "./pro-benefits";

/** Every sentence of the points, the popup, the Network's sign-up and the locked dashboard exists in all six languages, with the same gaps to fill. */
type Tree = { [key: string]: unknown };
function leaves(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  return Object.entries(value as Tree).flatMap(([key, child]) => leaves(child, `${path}.${key}`));
}
const gaps = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

describe.each([
  ["points", POINTS_COPY],
  ["benefits", PRO_BENEFITS_COPY],
  ["join", NETWORK_JOIN_COPY],
])("%s copy", (_name, copy) => {
  const en = new Map(leaves(copy.en));
  it.each(LOCALES.filter((locale) => locale !== "en"))("is complete in %s", (locale) => {
    const other = new Map(leaves(copy[locale]));
    expect([...other.keys()]).toEqual([...en.keys()]);
    for (const [key, text] of other) {
      expect(text.trim(), key).not.toBe("");
      expect(gaps(text), key).toEqual(gaps(en.get(key)!));
    }
  });

  it("never uses an informal address or a long dash", () => {
    const word = (list: string) => new RegExp(`(?<!\\p{L})(${list})(?!\\p{L})`, "iu");
    const informal: Record<string, RegExp> = { es: word("tu|tus|tú|puedes|tienes"), fr: word("tu|ton|tes|ta"), it: word("tuo|tua|tuoi|puoi|hai"), de: word("du|dein|deine|deinen|dir|dich"), ro: word("tău|tale|poți") };
    for (const [locale, rule] of Object.entries(informal)) for (const [key, text] of leaves(copy[locale as "es"])) expect(text, `${locale}${key}`).not.toMatch(rule);
    for (const locale of LOCALES) for (const [key, text] of leaves(copy[locale])) expect(text, `${locale}${key}`).not.toMatch(/—/);
  });
});

describe("what the popup may claim", () => {
  it("writes no price or amount of its own", () => {
    for (const locale of LOCALES) {
      for (const [key, text] of leaves(PRO_BENEFITS_COPY[locale])) expect(text.replace(/\b1\b/g, ""), `${locale}${key}`).not.toMatch(/\d|€|EUR/);
      expect(Object.keys(PRO_BENEFITS_COPY[locale].lines)).toEqual([...BENEFIT_KEYS]);
    }
  });
});
