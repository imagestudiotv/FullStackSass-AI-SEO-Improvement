import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { pluralForm } from "@/lib/i18n/format";
import { improvementProofCopy } from "@/lib/i18n/improvement-proof";
import { STEP2_COPY } from "@/lib/i18n/improvement-checks/step2";

import { proofOf, proofText, proofTitle, type Proof } from "../../proof";
import { STEP2_KINDS, type Step2Kind } from "./kinds";

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

/** A row per note, as the rules write them. */
const ROWS: Record<Step2Kind, object[]> = {
  thin_pages: [{ text: "/drone", note: "thin_words", values: { count: 1, usual: 800, opening: "x" } }, { text: "/films", note: "thin_words", values: { count: 86, usual: 1250, opening: "x" } }],
  unfinished_translation: [{ text: "/drone", note: "translation_missing", values: { languages: "Español, Italiano", pagesWithoutPartner: "" } }, { text: "/es/bodas", detail: "Dron → /drone", note: "translation_link", values: { language: "Español", page: "/es/dron" } }],
  slow_pages: [{ text: "/drone", note: "page_seconds", values: { seconds: 5.2 } }],
  service_page_gaps: ["gap_contact", "gap_contact_reviews", "gap_contact_questions", "gap_contact_reviews_questions", "gap_reviews_questions"].map((note) => ({ text: "/services/x", note, values: { opening: "x" } })),
  unclear_first_screen: [{ text: "Because you deserve it", note: "first_screen", values: { title: "" } }],
};

describe("the words of step 2", () => {
  it("says every proof in plain sentences in every language", () => {
    for (const kind of STEP2_KINDS) {
      const proof = proofOf(kind, { rows: ROWS[kind], total: ROWS[kind].length }) as Proof;
      for (const locale of LOCALES) {
        const copy = improvementProofCopy(locale);
        expect(proofTitle(proof, copy)).toBe(STEP2_COPY[locale].titles[kind]);
        const lines = proofText(proof, copy, locale);
        expect(lines).toHaveLength(ROWS[kind].length);
        for (const line of lines) expect([locale, line]).toEqual([locale, expect.stringMatching(/^[^{}|]+: [^{}|]+$/)]);
      }
    }
    expect(proofText(proofOf("slow_pages", { rows: ROWS.slow_pages }) as Proof, improvementProofCopy("de"), "de")[0]).toBe("/drone: 5,2 Sekunden, bis der Hauptinhalt erscheint");
  });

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
