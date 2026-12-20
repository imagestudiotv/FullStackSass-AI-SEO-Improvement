import { describe, expect, it } from "vitest";

import { LOCALES } from "./config";
import { IMPACT_COPY } from "./impact";

/** Every language says the same things, with the same blanks and the right number of plural forms. */
type Leaf = [path: string, text: string];
const leaves = (value: unknown, path = ""): Leaf[] =>
  typeof value === "string" ? [[path, value]] : Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
const blanks = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
/** The browser titles have a "|" of their own. */
const isTitle = (path: string) => path === "meta.title" || path === "index.metaTitle";

describe("RepGet Impact's words", () => {
  const english = leaves(IMPACT_COPY.en);
  for (const locale of LOCALES) {
    it(`are complete in ${locale}`, () => {
      const words = new Map(leaves(IMPACT_COPY[locale]));
      expect([...words.keys()]).toEqual(english.map(([path]) => path));
      for (const [path, text] of english) {
        const own = words.get(path)!;
        expect(own.trim(), path).not.toBe("");
        const forms = isTitle(path) ? [own] : own.split("|");
        // One wording for every number, or a form for each the language has.
        if (!isTitle(path)) expect(text.includes("|") ? [1, locale === "ro" ? 3 : 2] : [1], path).toContain(forms.length);
        for (const form of forms) expect(blanks(form), `${path}: ${form}`).toEqual(blanks(text));
        // No dashes as punctuation.
        expect(own, path).not.toMatch(/[—–]/);
      }
    });
  }
});
