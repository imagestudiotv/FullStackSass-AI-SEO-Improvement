import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { formatCheckRecord } from "@/lib/articles/format-record";

import { FormatCheckSection } from "./format-check";

/* The admin article view's format check (migration 0101): what it says for each kind of record. */
const plan = { format: "examples" as const, minItems: 20, basis: "serp" as const, results: 10 };
const render = (record: Parameters<typeof FormatCheckSection>[0]["record"]) => renderToStaticMarkup(createElement(FormatCheckSection, { record }));

describe("the format check in Admin", () => {
  it("says when nothing was recorded", () => {
    expect(render(null)).toContain("Not recorded");
  });

  it("says when the format was chosen without Google's results", () => {
    const guess = { format: "examples" as const, minItems: 20, basis: "keyword" as const, results: 0, fallback: true as const };
    const html = render(formatCheckRecord({ plan: guess, firstCheck: null, corrected: false, recheck: null }));
    expect(html).toContain("chosen without Google&#x27;s results");
    expect(html).not.toContain("from the keyword alone");
  });

  it("shows the plan, why it is held, and the correction's re-check", () => {
    const html = render(formatCheckRecord({
      plan,
      firstCheck: { delivers: false, items: 4, problems: ["Only advice, no wishes"] },
      corrected: true,
      recheck: { delivers: false, items: 12, problems: ["Only 12 complete examples"] },
      now: new Date("2026-11-30T10:00:00Z"),
    }));
    expect(html).toContain("Held: format not delivered");
    expect(html).toContain("Examples, at least 20 examples");
    expect(html).toContain("from 10 search results");
    expect(html).toContain("Only advice, no wishes");
    expect(html).toContain("Re-check: not delivered");
    expect(html).toContain("Only 12 complete examples");
    expect(html).not.toContain("Business facts");
  });

  it("shows the facts given and stated, and the writer, on the quality switch", () => {
    const html = render(formatCheckRecord({
      plan, firstCheck: { delivers: true, items: 22, problems: [] }, corrected: false, recheck: null,
      businessFacts: {
        given: [
          { id: "F1", kind: "years_in_business", text: "Filming weddings since 2009", sourceUrl: "https://studio.example/about", origin: "site" },
          { id: "F2", kind: "location", text: "Studio in Sorrento", sourceUrl: null, origin: "customer" },
        ],
        mentioned: ["F1"],
      },
      writer: { qualityV2: true, outlineModel: "claude-opus-5-5", bodyModel: "claude-opus-5-5", styleExamples: ["https://studio.example/blog/a"] },
    }));
    expect(html).toContain("Delivers its format");
    expect(html).toContain("1 of 2 stated");
    expect(html).toContain("Filming weddings since 2009");
    expect(html).toContain("Not used");
    expect(html).toContain("Outline claude-opus-5-5, body claude-opus-5-5.");
    expect(html).toContain("https://studio.example/blog/a");
  });
});
