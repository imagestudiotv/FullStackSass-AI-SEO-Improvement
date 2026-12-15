import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { pluralForm } from "@/lib/i18n/format";
import { STEP2_COPY } from "@/lib/i18n/improvement-checks/step2";

import { STEP2_KINDS } from "./kinds";

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

describe("the words of step 2", () => {
  it("has the same notes with the same places to fill in every language", () => {
    const keys = Object.keys(STEP2_COPY.en.notes).sort();
    for (const locale of LOCALES) {
      const copy = STEP2_COPY[locale];
      expect(Object.keys(copy.notes).sort()).toEqual(keys);
      expect(Object.keys(copy.kinds)).toEqual([...STEP2_KINDS]);
      expect(Object.keys(copy.titles)).toEqual([...STEP2_KINDS]);
      for (const key of keys) {
        expect([locale, key, placeholders(copy.notes[key])]).toEqual([locale, key, placeholders(STEP2_COPY.en.notes[key])]);
        const forms = copy.notes[key].split("|").length;
        expect([locale, key, forms]).toEqual([locale, key, STEP2_COPY.en.notes[key].includes("|") ? (locale === "ro" ? 3 : 2) : 1]);
      }
    }
    expect(pluralForm(STEP2_COPY.ro.notes.thin_words, 86)).toContain("de cuvinte");
    expect(pluralForm(STEP2_COPY.ro.notes.thin_words, 115)).toContain("{count} cuvinte");
  });
  it("has every note the rules write", () => {
    const rules = readFileSync(new URL("./rules.ts", import.meta.url), "utf8");
    const written = [...rules.matchAll(/note: "(\w+)"/g)].map((match) => match[1]);
    expect(written.length).toBeGreaterThanOrEqual(5);
    for (const note of [...written, "gap_contact", "gap_contact_reviews", "gap_contact_questions", "gap_contact_reviews_questions", "gap_reviews_questions"]) expect(STEP2_COPY.en.notes).toHaveProperty(note);
  });
  it("uses plain words, no em dash, and Romanian letters with a comma", () => {
    const all = LOCALES.map((locale) => JSON.stringify(STEP2_COPY[locale])).join(" ");
    expect(all).not.toMatch(/—|\b(audit|score|seo|h1|hreflang|ctr|crawl)\b/i);
    expect(JSON.stringify(STEP2_COPY.ro)).not.toMatch(/[şţŞŢ]/);
  });
});
