import { describe, expect, it } from "vitest";

import { LOCALES } from "./config";
import { SUGGEST_COPY, SUGGEST_ERRORS } from "./impact-suggest";

/** "Suggest a publication" and "Send feedback" say the same things in every language, with the same blanks. */
type Leaf = [path: string, text: string];
const leaves = (value: unknown, path = ""): Leaf[] =>
  typeof value === "string" ? [[path, value]] : Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
const blanks = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
const forms = (text: string) => text.split("|").length;

describe("the words of a report's asks", () => {
  const english = leaves(SUGGEST_COPY.en);
  it.each([...LOCALES])("are complete in %s", (locale) => {
    const words = new Map(leaves(SUGGEST_COPY[locale]));
    expect([...words.keys()]).toEqual(english.map(([path]) => path));
    for (const [path, text] of english) {
      const own = words.get(path)!;
      expect(own.trim(), path).not.toBe("");
      expect(blanks(own), `${path}: ${own}`).toEqual(blanks(text));
      expect(own, path).not.toMatch(/[—–]/);
      // Plurals: one|many, and Romanian one|few|other.
      if (forms(text) > 1) expect(forms(own), path).toBe(locale === "ro" ? 3 : 2);
      else expect(forms(own), path).toBe(1);
    }
  });

  it.each([...LOCALES])("explain every refusal in %s", (locale) => {
    expect(Object.keys(SUGGEST_COPY[locale].report.errors).sort()).toEqual([...SUGGEST_ERRORS].sort());
  });
});
