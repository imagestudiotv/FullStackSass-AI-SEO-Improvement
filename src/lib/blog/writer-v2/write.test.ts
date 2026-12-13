import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import type { WriterContext } from "@/lib/blog/autopilot/write";
import { planReply } from "@/test/blog-autopilot";

import { blogWriterV2Instructions } from "./prompt";
import type { QualityCheck } from "./quality-check";
import { fixPlan, readPlanV2, type RewriteOf } from "./write";

/** The new blog writer's plan and its one targeted fix (Daniel, 2026-12-12). */

const CONTEXT: WriterContext = {
  origin: "https://www.repget.com",
  categories: [{ name: "Playbooks", slug: "playbooks", blurb: "" }],
  pages: [],
  posts: [],
} as unknown as WriterContext;

const HEADINGS = Array.from({ length: 7 }, (_, index) => `Heading ${index + 1}`);
const plan = (overrides: Record<string, unknown> = {}) =>
  planReply({ searchIntent: "commercial", format: "comparison", scope: "broad", sections: HEADINGS.map((heading) => ({ heading, covers: "x", subheadings: [], table: "", links: [] })), ...overrides });

const REWRITE: RewriteOf = {
  title: "The post's own title, kept",
  seoTitle: "Its search title",
  primaryKeyword: "its keyword",
  category: "Customer stories",
  slug: "its-address",
  author: "RepGet team",
  headings: ["Old heading"],
  shortAnswer: "Old answer.",
};

describe("the plan", () => {
  it("sets the length from the intent, format and scope, and keeps 0 to 4 FAQ questions", () => {
    const { plan: read } = readPlanV2(plan(), CONTEXT);
    expect(read).toMatchObject({ intent: "commercial", format: "comparison", scope: "broad", length: { words: 1_900, range: { min: 1_520, max: 2_280 } } });
    expect(read.faqQuestions).toHaveLength(4);
    expect(read.slug).toBe("local-seo-for-plumbers");
  });

  it("keeps a rewritten post's title, address, keyword, search title and category whatever the plan says", () => {
    const { plan: read } = readPlanV2(plan(), CONTEXT, { rewrite: REWRITE });
    expect(read).toMatchObject({ title: REWRITE.title, slug: "its-address", primaryKeyword: "its keyword", seoTitle: "Its search title", category: "Customer stories" });
  });

  it("refuses a plan it cannot write from", () => {
    expect(() => readPlanV2(plan({ sections: HEADINGS.slice(0, 3).map((heading) => ({ heading, covers: "x", subheadings: [], table: "", links: [] })) }), CONTEXT)).toThrow("The plan has 3 sections");
    expect(() => readPlanV2(plan({ category: "Unknown" }), CONTEXT)).toThrow("unknown category");
  });
});

describe("the one targeted fix", () => {
  const check = (issues: QualityCheck["issues"]): QualityCheck => ({ version: 1, passed: false, checkedAt: "", issues, metrics: { words: 0, target: 0, h2: 0, faqs: 0, longestParagraph: 0 } });

  it("sends only the blocks and fields the failing rules named", () => {
    expect(
      fixPlan(
        check([
          { rule: "ai_phrases", message: "x", blocks: [3], fields: ["shortAnswer"] },
          { rule: "paragraph_length", message: "y", blocks: [1, 3] },
        ]),
      ),
    ).toEqual({ whole: false, blocks: [1, 3], shortAnswer: true, faqs: false });
  });

  it("sends the whole body when the number of sections is wrong", () => {
    expect(fixPlan(check([{ rule: "headings", message: "x", blocks: [0, 1, 2] }, { rule: "faq_count", message: "y", blocks: [], fields: ["faqs"] }]))).toEqual({
      whole: true,
      blocks: [],
      shortAnswer: false,
      faqs: true,
    });
  });
});

describe("the instructions", () => {
  it("carry the rules, the phrase list and the language, and no long-article examples", () => {
    const english = blogWriterV2Instructions(CONTEXT, {});
    expect(english).toContain('"delve"');
    expect(english).toContain("American");
    expect(english).not.toMatch(/3,400|10 to 13|6 to 8 FAQ/);
    expect(blogWriterV2Instructions(CONTEXT, { locale: "it" })).toContain("Italian");
  });
});
