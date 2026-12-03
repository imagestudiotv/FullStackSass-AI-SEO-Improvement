import { describe, expect, it } from "vitest";

import { hasLinkablePhrase, linkPhrase } from "./link-guard";

/**
 * "Place link" on the admin review links words already in the article
 * (linkPhrase); the page asks hasLinkablePhrase while the words are typed, so
 * the two must agree on where words count.
 */
const html = [
  "<h2>Image Studio reviews</h2>",
  "<p>Our wedding videography team films every speech.</p>",
  "<ul><li>Ask about drone footage first.</li></ul>",
  '<p>Read the <a href="https://example.com/guide">full guide</a> before you book.</p>',
].join("");

describe("hasLinkablePhrase", () => {
  it("finds words in a paragraph or list item, any case, across spacing", () => {
    expect(hasLinkablePhrase(html, "wedding videography")).toBe(true);
    expect(hasLinkablePhrase(html, "Wedding   Videography")).toBe(true);
    expect(hasLinkablePhrase(html, "drone footage")).toBe(true);
  });

  it("does not count headings, existing links, parts of words or missing words", () => {
    expect(hasLinkablePhrase(html, "Image Studio")).toBe(false);
    expect(hasLinkablePhrase(html, "full guide")).toBe(false);
    expect(hasLinkablePhrase(html, "wedding video")).toBe(false);
    expect(hasLinkablePhrase(html, "America250 shirts")).toBe(false);
    expect(hasLinkablePhrase(html, "  ")).toBe(false);
  });

  it("agrees with linkPhrase, which places the link", () => {
    for (const words of ["wedding videography", "drone footage", "Image Studio", "full guide", "speech"]) {
      expect(linkPhrase(html, words, "https://imagestudio.com/").linked).toBe(hasLinkablePhrase(html, words));
    }
    const placed = linkPhrase(html, "Wedding Videography", "https://imagestudio.com/");
    expect(placed.html).toContain('<a href="https://imagestudio.com/"');
    expect(placed.html).toContain(">wedding videography</a>");
  });
});
