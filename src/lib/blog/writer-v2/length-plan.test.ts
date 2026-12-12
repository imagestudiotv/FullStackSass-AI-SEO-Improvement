import { describe, expect, it } from "vitest";

import { ARTICLE_FORMATS, LENGTH_LIMITS, readLengthInputs, SEARCH_INTENTS, targetLength, TOPIC_SCOPES } from "./length-plan";
import { replaceBlocks, splitBlocks, joinBlocks } from "./blocks";

/** The target-length planner (Daniel, 2026-12-12: "length fits the topic, about 1,200 to 2,200 words"). */

describe("the target length", () => {
  it("fits the topic: a narrow how-to is short, a broad guide long", () => {
    expect(targetLength("informational", "how_to", "narrow")).toEqual({ words: 1_300, range: { min: 1_040, max: 1_560 } });
    expect(targetLength("informational", "guide", "broad")).toEqual({ words: 2_200, range: { min: 1_760, max: 2_640 } });
    expect(targetLength("informational", "explainer", "standard").words).toBe(1_400);
  });

  it("is shorter for a searcher who is choosing or buying", () => {
    expect(targetLength("commercial", "comparison", "standard").words).toBeLessThan(targetLength("informational", "comparison", "standard").words);
    expect(targetLength("transactional", "local_service", "narrow").words).toBe(LENGTH_LIMITS.min);
  });

  it("stays within 1,200 to 2,200 words, rounded to 50, for every choice", () => {
    for (const intent of SEARCH_INTENTS)
      for (const format of ARTICLE_FORMATS)
        for (const scope of TOPIC_SCOPES) {
          const { words, range } = targetLength(intent, format, scope);
          expect(words).toBeGreaterThanOrEqual(LENGTH_LIMITS.min);
          expect(words).toBeLessThanOrEqual(LENGTH_LIMITS.max);
          expect(words % 50).toBe(0);
          expect(range).toEqual({ min: Math.round(words * 0.8), max: Math.round(words * 1.2) });
        }
  });

  it("reads the planner's answer defensively: anything unknown is the middle case", () => {
    expect(readLengthInputs({ intent: "commercial", format: "review", scope: "broad" })).toEqual({ intent: "commercial", format: "review", scope: "broad" });
    expect(readLengthInputs({ intent: "huge", format: 3, scope: undefined })).toEqual({ intent: "informational", format: "guide", scope: "standard" });
  });
});

describe("the body's blocks", () => {
  const html = "<p>Answer.</p><h2>One</h2><p>a</p><h2>Two <em>b</em></h2><p>b</p><ul><li>c</li></ul>";

  it("are the opening, then one per H2, and join back to the body", () => {
    const blocks = splitBlocks(html);
    expect(blocks.map((block) => [block.index, block.heading])).toEqual([
      [0, null],
      [1, "One"],
      [2, "Two b"],
    ]);
    expect(joinBlocks(blocks)).toBe(html);
    expect(splitBlocks("<h2>Only</h2><p>x</p>")[0].html).toBe("");
  });

  it("replace only the blocks named, keeping a section's heading and the opening's lack of one", () => {
    expect(replaceBlocks(html, [{ index: 1, html: "<h2>One</h2><p>new</p>" }])).toBe("<p>Answer.</p><h2>One</h2><p>new</p><h2>Two <em>b</em></h2><p>b</p><ul><li>c</li></ul>");
    // A section's text that came back without its heading keeps the old one.
    expect(replaceBlocks(html, [{ index: 2, html: "<p>fresh</p>" }])).toBe("<p>Answer.</p><h2>One</h2><p>a</p><h2>Two <em>b</em></h2><p>fresh</p>");
    // An opening that came back with a heading is cut there; a block that does not exist is ignored.
    expect(replaceBlocks(html, [{ index: 0, html: "<p>New answer.</p><h2>Stray</h2><p>z</p>" }, { index: 9, html: "<p>x</p>" }])).toBe(
      "<p>New answer.</p><h2>One</h2><p>a</p><h2>Two <em>b</em></h2><p>b</p><ul><li>c</li></ul>",
    );
  });
});
