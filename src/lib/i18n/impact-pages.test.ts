import { describe, expect, it } from "vitest";

import { LOCALES } from "./config";
import { IMPACT_COPY } from "./impact";
import { IMPACT_PAGES_COPY } from "./impact-pages";

/** Every language says the same things with the same blanks, and names a section, a button and "N/A" as the report itself does. */
type Leaf = [path: string, text: string];
const leaves = (value: unknown, path = ""): Leaf[] =>
  typeof value === "string" ? [[path, value]] : Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
const blanks = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe("the words of RepGet Impact's pages", () => {
  const english = leaves(IMPACT_PAGES_COPY.en);
  it.each([...LOCALES])("are complete in %s", (locale) => {
    const words = new Map(leaves(IMPACT_PAGES_COPY[locale]));
    expect([...words.keys()]).toEqual(english.map(([path]) => path));
    for (const [path, text] of english) {
      const own = words.get(path)!;
      expect(own.trim(), path).not.toBe("");
      expect(blanks(own), `${path}: ${own}`).toEqual(blanks(text));
      // No dashes as punctuation.
      expect(own, path).not.toMatch(/[—–]/);
    }
  });

  it.each([...LOCALES])("use the report's own names in %s", (locale) => {
    const { landing, bar, pdfNote } = IMPACT_PAGES_COPY[locale];
    const [, numbers, articles, pdf, plans] = landing.faq.items.map((item) => item.a);
    expect(articles).toContain(IMPACT_COPY[locale].sections.press);
    expect(articles).toContain(landing.metrics.articles);
    expect(numbers).toContain(IMPACT_COPY[locale].na);
    expect(pdf).toContain(bar.pdf);
    expect(pdfNote).toContain(bar.pdf);
    expect(plans).toContain("{days}");
  });

  it("say on the landing page that the numbers are a sample, and promise no confirmation of other platforms' numbers", () => {
    for (const locale of LOCALES) {
      const { landing, verify } = IMPACT_PAGES_COPY[locale];
      expect(landing.sampleData.length).toBeGreaterThan(5);
      expect(landing.faq.items[1].a).toContain("HORA");
      expect(verify.limits).toContain("PDF");
      expect(verify.unverified.length).toBeGreaterThan(5);
    }
  });
});
