import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { CASE_STUDY_COPY } from "@/lib/marketing/case-study-image-studio";

import { cleanCopy, COPY_FIELDS, copyValue, listToText, readCopy, textToList, withCopy } from "./image-studio-copy";
import { CaseStudyError } from "./image-studio-fields";

describe("Image Studio page text (Daniel, 2026-12-11: full edit)", () => {
  it("covers every text the page draws from the copy, in every language", () => {
    for (const locale of LOCALES) {
      for (const field of COPY_FIELDS) {
        const value = copyValue(CASE_STUDY_COPY[locale], field.path);
        expect(value, `${locale} ${field.path}`).toBeDefined();
        if (field.kind === "line" || field.kind === "text") expect(typeof value).toBe("string");
        else expect(Array.isArray(value)).toBe(true);
      }
    }
    // Everything but the figures' labels, which the Headline figures editor owns.
    const leaves = (node: unknown, path: string[] = []): string[] =>
      Array.isArray(node) || typeof node === "string"
        ? [path.join(".")]
        : Object.entries(node as Record<string, unknown>).flatMap(([key, child]) => leaves(child, [...path, key]));
    const editable = new Set(COPY_FIELDS.map((field) => field.path));
    expect(leaves(CASE_STUDY_COPY.en).filter((path) => !editable.has(path) && !path.startsWith("figures."))).toEqual([]);
  });

  it("keeps only what differs from the original, and an emptied field goes back to it", () => {
    const sent = {
      en: { title: "  A new   title ", lede: CASE_STUDY_COPY.en.lede, eyebrow: "", client: ["One.", "  ", "Two."] },
      it: { faqTitle: "Le vostre domande" },
    };
    expect(cleanCopy(sent, CASE_STUDY_COPY)).toEqual({ en: { title: "A new title", client: ["One.", "Two."] }, it: { faqTitle: "Le vostre domande" } });
  });

  it("refuses markers the field cannot fill, and unknown fields are ignored", () => {
    expect(() => cleanCopy({ en: { title: "Started {date}" } }, CASE_STUDY_COPY)).toThrow(CaseStudyError);
    expect(cleanCopy({ en: { eyebrow: "Since {date}" } }, CASE_STUDY_COPY)).toEqual({ en: { eyebrow: "Since {date}" } });
    expect(cleanCopy({ en: { "figures.ai": "x", nope: "y" } }, CASE_STUDY_COPY)).toEqual({});
  });

  it("checks questions and lengths", () => {
    expect(() => cleanCopy({ en: { faq: [{ q: "Why?", a: "" }] } }, CASE_STUDY_COPY)).toThrow(/no answer/);
    expect(() => cleanCopy({ en: { title: "x".repeat(3001) } }, CASE_STUDY_COPY)).toThrow(/under 3000/);
    expect(cleanCopy({ en: { faq: [{ q: "Why?", a: "Because." }, { q: "", a: "" }] } }, CASE_STUDY_COPY)).toEqual({
      en: { faq: [{ q: "Why?", a: "Because." }] },
    });
  });

  it("puts the changes over the original for the page, leaving the original untouched", () => {
    const page = withCopy(CASE_STUDY_COPY.fr, { title: "Titre", "steps.plan.title": "Plan", faq: [{ q: "Q", a: "R" }] });
    expect(page.title).toBe("Titre");
    expect(page.steps.plan.title).toBe("Plan");
    expect(page.steps.ai.title).toBe(CASE_STUDY_COPY.fr.steps.ai.title);
    expect(page.faq).toEqual([{ q: "Q", a: "R" }]);
    expect(CASE_STUDY_COPY.fr.title).not.toBe("Titre");
  });

  it("reads only known, well-formed fields back from the database", () => {
    expect(readCopy({ en: { title: "T", client: "not a list", bogus: "x" }, xx: { title: "y" } })).toEqual({ en: { title: "T" } });
    expect(readCopy(null)).toEqual({});
  });

  it("edits a list as paragraphs with a blank line between", () => {
    expect(textToList(listToText(["A b.", "C."]))).toEqual(["A b.", "C."]);
    expect(textToList("One\nline\n\n\nTwo")).toEqual(["One line", "Two"]);
  });
});
