import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { MANAGE_ERRORS } from "@/lib/impact/manage-types";

import { MANAGE_COPY } from "./index";

/** The Impact dashboard says the same in every language, with the same blanks and the right number of plural forms. */
type Leaf = [path: string, text: string];
const leaves = (value: unknown, path = ""): Leaf[] =>
  typeof value === "string" ? [[path, value]] : Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
const blanks = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

describe("the Impact dashboard's words", () => {
  const english = leaves(MANAGE_COPY.en);

  it("has words for everything the server can refuse", () => {
    expect(Object.keys(MANAGE_COPY.en.errors).sort()).toEqual([...MANAGE_ERRORS].sort());
  });

  for (const locale of LOCALES) {
    it(`are complete in ${locale}`, () => {
      const words = new Map(leaves(MANAGE_COPY[locale]));
      expect([...words.keys()]).toEqual(english.map(([path]) => path));
      for (const [path, text] of english) {
        const own = words.get(path)!;
        expect(own.trim(), path).not.toBe("");
        const forms = own.split("|");
        expect(forms.length, path).toBe(text.includes("|") ? (locale === "ro" ? 3 : 2) : 1);
        for (const form of forms) expect(blanks(form), `${path}: ${form}`).toEqual(blanks(text));
        // No dashes as punctuation.
        expect(own, path).not.toMatch(/[—–]/);
      }
    });
  }
});
