import { describe, expect, it } from "vitest";

import { briefContext, parseOutline, structureFor, type ArticleBrief } from "@/lib/articles/generate";
import { INTRO_RULE, LOCAL_AND_ATTRIBUTION_RULE } from "@/lib/articles/structure-rules";
import type { BriefFact } from "@/lib/articles/business-facts";

/**
 * The writer's rules from Daniel's benchmark article (2026-11-30): what the
 * prompt asks for with each setting on and off.
 */

const base: ArticleBrief = {
  title: "Executive travel planning in Toronto",
  targetKeyword: "executive travel planning",
  intent: "informational",
  relatedKeywords: [],
  brandName: "Example Limo",
  industry: "Chauffeur service",
  country: "Canada",
  language: "English",
  description: null,
  targetAudience: null,
  services: ["Airport transfers"],
  customInstructions: null,
  articleInstructions: null,
  tone: null,
  avoid: null,
  vocabulary: null,
  usps: [],
  facts: [],
  socialLinks: [],
  backlink: null,
  articleStyle: null,
  targetWordCount: null,
  internalLinkTarget: 3,
  tableOfContents: true,
  authorPerspective: false,
  mentionSimilarProducts: false,
  comparisonTable: true,
  faqSection: true,
  imageStyle: null,
  imageBrief: null,
  imageInstructions: null,
};

const price: BriefFact = { id: "F1", kind: "price", text: "Airport transfer from 95 CAD", sourceUrl: null, origin: "site" };

describe("every article", () => {
  it("opens with a short intro of 60-100 words that says what the reader gets, whatever the settings", () => {
    for (const brief of [base, { ...base, articleTldr: true, comparisonTable: false, faqSection: false }]) {
      const text = briefContext(brief);
      expect(text).toContain(INTRO_RULE);
      expect(INTRO_RULE).toMatch(/60-100 words/);
      expect(INTRO_RULE).toMatch(/what they will get/);
    }
  });

  it("asks for local detail and claims attributed to their named source, never invented", () => {
    const text = briefContext(base);
    expect(text).toContain(LOCAL_AND_ATTRIBUTION_RULE);
    expect(LOCAL_AND_ATTRIBUTION_RULE).toMatch(/as <publisher> recommends/);
    expect(LOCAL_AND_ATTRIBUTION_RULE).toMatch(/never invent/);
  });
});

describe("the TL;DR setting", () => {
  it("on: 4-5 practical points under the localized heading, right after the intro, not repeating it", () => {
    const text = briefContext({ ...base, articleTldr: true });
    expect(text).toContain('an <h2> with exactly the text "TL;DR"');
    expect(text).toMatch(/4-5 short, practical points/);
    expect(text).toMatch(/must not repeat the introduction/);
    expect(text).toMatch(/do not plan it in the outline/);
    expect(briefContext({ ...base, articleTldr: true, language: "Italian" })).toContain('exactly the text "In breve"');
  });

  it("off (or absent, as before): none, said so", () => {
    for (const brief of [base, { ...base, articleTldr: false }]) {
      const text = briefContext(brief);
      expect(text).toContain("Do not add a TL;DR");
      expect(text).not.toContain("<h2> with exactly the text");
    }
  });

  it("is the first heading of the structure the body writer follows, never a planned section", () => {
    const outline = parseOutline(
      JSON.stringify({
        metaDescription: "m",
        sections: [
          { heading: "TL;DR", subheadings: [], points: ["x"] },
          { heading: "Start with a plan", subheadings: [], points: ["a"] },
        ],
        faq: [],
      }),
      { faq: false },
    );
    expect(outline.sections.map((s) => s.heading)).toEqual(["Start with a plan"]);
    expect(structureFor(outline, { tldr: "TL;DR" })).toMatch(/^## TL;DR\n- Right after the introduction[^\n]*\n\n## Start with a plan/);
    expect(structureFor(outline)).toMatch(/^## Start with a plan/);
  });
});

describe("the checklist table", () => {
  it("may replace a comparison in a process or planning guide, as one of the 1-3 tables", () => {
    for (const tableCount of [1, 2, 3]) {
      const text = briefContext({ ...base, tableCount });
      expect(text).toContain("<thead><tr><th>Item</th><th>What to include</th></tr></thead>");
      expect(text).toMatch(/process or planning guide/);
      expect(text).toMatch(/counts as one of the tables/);
    }
    const researched = briefContext({ ...base, research: { status: "ready", claims: [], sources: [], warnings: [] } as never });
    expect(researched).toContain("What to include");
  });

  it("is never asked for when tables are off", () => {
    const text = briefContext({ ...base, comparisonTable: false });
    expect(text).toContain("Do not use tables.");
    expect(text).not.toContain("What to include");
  });
});

describe("the business's own facts", () => {
  it("with facts: used in the body and the FAQ answers, prices too, exactly as given", () => {
    const text = briefContext({ ...base, qualityV2: true, siteFacts: [price] });
    expect(text).toMatch(/in the body and in the FAQ answers/);
    expect(text).toMatch(/answer a question about cost with the business's own price/);
  });

  it("without facts: no such line, and no 'Our perspective' even with the author perspective on", () => {
    const text = briefContext({ ...base, authorPerspective: true });
    expect(text).not.toMatch(/in the body and in the FAQ answers/);
    expect(text).not.toContain("Our perspective");
  });

  it("'Our perspective' as the business, only with the author perspective on AND the business's facts", () => {
    const on = briefContext({ ...base, authorPerspective: true, qualityV2: true, siteFacts: [price] });
    expect(on).toContain('"Our perspective"');
    expect(on).toMatch(/first person plural \("we"\)/);
    expect(on).toMatch(/grounded only in the business's facts/);
    expect(on).toMatch(/No invented experiences/);
    expect(on).toMatch(/last section before the frequently asked questions/);
    // Owner-confirmed facts count as the business's own facts too.
    expect(briefContext({ ...base, authorPerspective: true, facts: ["Founded in 2015"] })).toContain('"Our perspective"');
    // Facts but no author perspective: none.
    expect(briefContext({ ...base, qualityV2: true, siteFacts: [price] })).not.toContain("Our perspective");
  });
});
