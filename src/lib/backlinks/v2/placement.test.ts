import { describe, expect, it } from "vitest";

import { linkPhrase } from "@/lib/articles/link-guard";

import type { AnchorUse } from "./anchors";
import { articleParagraphs, paragraphOfLink, paragraphRelevance, suggestPlacement, targetKeywords, type TargetPage } from "./placement";

/** Backlink matching v2: the link goes only into the most relevant paragraph. */

const NOW = new Date("2026-12-12T12:00:00Z");

const html = [
  "<h2>Teeth whitening explained</h2>",
  "<p>Planning a wedding takes months, and the photos last for ever.</p>",
  "<p>Many couples book professional teeth whitening a few weeks before the day, because a safe enamel treatment needs time.</p>",
  "<ul><li>Choose the venue early.</li><li>Order the flowers.</li></ul>",
  "<p>Ask your dentist which whitening option suits sensitive teeth.</p>",
].join("");

const whitening: TargetPage = {
  url: "https://bright-smile.test/teeth-whitening/",
  priority: "high",
  note: null,
  title: "Teeth whitening",
  h1: "Professional teeth whitening",
  headings: ["Is whitening safe for enamel?"],
};

const input = (targets: TargetPage[] = [whitening], history: () => AnchorUse[] = () => []) => ({
  brandName: "Bright Smile",
  domain: "bright-smile.test",
  topics: [{ term: "dental", weight: 0.5 }, { term: "dentist", weight: 0.5 }],
  targets,
  anchorHistory: history,
});

describe("paragraphs", () => {
  it("lists p and li in document order with their linkable text, headings excluded", () => {
    const paragraphs = articleParagraphs(html);
    expect(paragraphs).toHaveLength(5);
    expect(paragraphs[1].text).toMatch(/^Many couples/);
    expect(paragraphs.every((p) => !p.text.includes("explained"))).toBe(true);
  });

  it("scores relevance by the target's keyword weight present", () => {
    const keywords = targetKeywords(whitening);
    const paragraphs = articleParagraphs(html);
    const scores = paragraphs.map((p) => paragraphRelevance(p.text, keywords));
    expect(Math.max(...scores)).toBe(scores[1]);
    expect(scores[0]).toBe(0);
  });
});

describe("suggestPlacement", () => {
  it("places in the most relevant paragraph, on words whose first occurrence is there", () => {
    const suggestion = suggestPlacement(html, input(), NOW);
    expect(suggestion).not.toBeNull();
    expect(suggestion!.paragraphIndex).toBe(1);
    expect(suggestion!.targetUrl).toBe(whitening.url);
    // Really lands there when placed the normal way.
    const placed = linkPhrase(html, suggestion!.anchor, whitening.url);
    expect(placed.linked).toBe(true);
    expect(paragraphOfLink(placed.html, whitening.url)).toBe(1);
  });

  it("varies the anchor away from words already used for that page", () => {
    const first = suggestPlacement(html, input(), NOW)!;
    const second = suggestPlacement(html, input([whitening], () => [{ anchor: first.anchor, kind: first.anchorKind, at: NOW }]), NOW)!;
    expect(second).not.toBeNull();
    expect(second.anchor.toLowerCase()).not.toBe(first.anchor.toLowerCase());
  });

  it("returns null when no paragraph relates to any target", () => {
    const garden: TargetPage = { url: "https://g.test/lawns/", priority: "high", note: null, title: "Lawn care", h1: null, headings: [] };
    expect(suggestPlacement(html, { ...input([garden]), topics: [] }, NOW)).toBeNull();
    expect(suggestPlacement("", input(), NOW)).toBeNull();
  });

  it("never places inside a designed block", () => {
    const blocked = `<div data-repget-block="tldr"><p>Professional teeth whitening is safe for enamel.</p></div><p>Our dentist explains whitening for sensitive teeth.</p>`;
    const suggestion = suggestPlacement(blocked, input(), NOW);
    expect(suggestion?.paragraphIndex).toBe(1);
  });

  it("prefers the higher-priority target when relevance is equal", () => {
    const low = { ...whitening, url: "https://bright-smile.test/whitening-low/", priority: "low" };
    const high = { ...whitening, url: "https://bright-smile.test/whitening-high/", priority: "high" };
    expect(suggestPlacement(html, input([low, high]), NOW)!.targetUrl).toBe(high.url);
  });
});
