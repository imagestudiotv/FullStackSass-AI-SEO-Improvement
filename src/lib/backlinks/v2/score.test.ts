import { describe, expect, it } from "vitest";

import { readQuality, type SiteQuality } from "./quality";
import {
  editorialScore,
  languageScore,
  placementFitScore,
  reliabilityScore,
  siteQualityScore,
  spreadFactor,
  topicScore,
  totalScore,
  WEIGHTS,
} from "./score";

/** Backlink matching v2: the six documented score formulas and their weights. */

const NOW = new Date("2026-12-12T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
const quality = (patch: Partial<SiteQuality> = {}): SiteQuality => ({ ...readQuality({}), ...patch });

describe("weights", () => {
  it("are the ticket's 35/25/15/10/10/5 and sum to 1", () => {
    expect(WEIGHTS).toEqual({ topic: 0.35, editorial: 0.25, siteQuality: 0.15, language: 0.1, placementFit: 0.1, reliability: 0.05 });
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });

  it("totalScore is the weighted sum, each part held to 0-1", () => {
    expect(totalScore({ topic: 1, editorial: 1, siteQuality: 1, language: 1, placementFit: 1, reliability: 1 })).toBe(1);
    expect(totalScore({ topic: 1, editorial: 0, siteQuality: 0, language: 0, placementFit: 0, reliability: 0 })).toBe(0.35);
    expect(totalScore({ topic: 2, editorial: -1, siteQuality: 0, language: 0, placementFit: 0, reliability: 1 })).toBe(0.4);
  });
});

describe("topicScore", () => {
  const dental = [
    { term: "teeth whitening", weight: 0.5 },
    { term: "dental implants", weight: 0.5 },
  ];
  it("uses the keyword overlap when there are no embeddings", () => {
    const same = topicScore({ topics: dental, embedding: null, niche: null }, { topics: dental, embedding: null, niche: null });
    expect(same).toBe(1);
    const other = topicScore(
      { topics: dental, embedding: null, niche: null },
      { topics: [{ term: "crypto trading", weight: 1 }], embedding: null, niche: "crypto" },
    );
    expect(other).toBe(0);
  });

  it("mixes 60% embedding (0.2 -> 0, 0.75 -> 1) with 40% keywords", () => {
    const a = { topics: dental, embedding: [1, 0], niche: null };
    const b = { topics: [{ term: "garden design", weight: 1 }], embedding: [1, 0], niche: null };
    // cosine 1 -> embedding part 1; keywords 0 -> 0.6.
    expect(topicScore(a, b)).toBe(0.6);
  });

  it("is floored by the coarse niche groups: same group 0.4, both unknown 0.2", () => {
    const a = { topics: [], embedding: null, niche: "dental clinic" };
    expect(topicScore(a, { topics: [], embedding: null, niche: "dentist" })).toBe(0.4);
    expect(topicScore({ topics: [], embedding: null, niche: null }, { topics: [], embedding: null, niche: null })).toBe(0.2);
    expect(topicScore(a, { topics: [], embedding: null, niche: "car garage" })).toBe(0);
  });
});

describe("editorialScore", () => {
  it("is 0.5 length + 0.25 structure + 0.25 depth", () => {
    expect(editorialScore({ words: 1200, hasTitle: true, hasMeta: true, hasH1: true, headings: 4 })).toBe(1);
    expect(editorialScore({ words: 600, hasTitle: true, hasMeta: false, hasH1: true, headings: 2 })).toBeCloseTo(0.25 + 0.25 * (2 / 3) + 0.125, 3);
    // Unknown length and depth count half.
    expect(editorialScore({ words: null, hasTitle: false, hasMeta: false, hasH1: false, headings: null })).toBe(0.375);
  });
});

describe("siteQualityScore", () => {
  it("scores a strong, active, clean site at 1", () => {
    const q = quality({ authority: 60, traffic28d: 2000, thinShare: 0, spamHits: 0, outboundPerArticle: 0.2, lastActivityAt: daysAgo(3) });
    expect(siteQualityScore(q, NOW)).toBe(1);
  });

  it("treats unknowns neutrally and inactivity as 0", () => {
    // authority 0.4, traffic 0.5, thin 0.5, spam 1, outbound 1, activity 0 (never).
    expect(siteQualityScore(quality(), NOW)).toBeCloseTo(0.35 * 0.4 + 0.2 * 0.5 + 0.15 * 0.5 + 0.15 + 0.05, 3);
  });

  it("loses 0.25 of the spam part per hit and the activity part after 30 days", () => {
    const clean = quality({ authority: 30, lastActivityAt: daysAgo(10) });
    const spam = quality({ authority: 30, lastActivityAt: daysAgo(10), spamHits: 2 });
    expect(siteQualityScore(clean, NOW) - siteQualityScore(spam, NOW)).toBeCloseTo(0.15 * 0.5, 3);
    const idle = quality({ authority: 30, lastActivityAt: daysAgo(105) });
    expect(siteQualityScore(clean, NOW) - siteQualityScore(idle, NOW)).toBeCloseTo(0.1 * 0.5, 3);
  });
});

describe("languageScore", () => {
  it("1 same (primary subtag), 0.5 unknown, 0 different", () => {
    expect(languageScore("en-GB", "en")).toBe(1);
    expect(languageScore(null, "it")).toBe(0.5);
    expect(languageScore("it", "de")).toBe(0);
  });
});

describe("placementFitScore", () => {
  it("is 0 without an anchor, 0.3 + 0.7 x relevance with one", () => {
    expect(placementFitScore({ anchorFound: false, paragraphRelevance: 1 })).toBe(0);
    expect(placementFitScore({ anchorFound: true, paragraphRelevance: 0 })).toBe(0.3);
    expect(placementFitScore({ anchorFound: true, paragraphRelevance: 1 })).toBe(1);
  });
  it("for a host: 1 with a waiting article, else 0.3", () => {
    expect(placementFitScore({ waitingArticles: 2 })).toBe(1);
    expect(placementFitScore({ waitingArticles: 0 })).toBe(0.3);
  });
});

describe("reliabilityScore", () => {
  it("0.6 connection freshness + 0.4 kept ratio (0.8 with no history)", () => {
    expect(reliabilityScore(quality({ connectionSeenAt: daysAgo(1), keptRatio: 1 }), NOW)).toBe(1);
    expect(reliabilityScore(quality({ connectionSeenAt: daysAgo(1) }), NOW)).toBe(0.92);
    expect(reliabilityScore(quality({ connectionSeenAt: daysAgo(60), keptRatio: 0.5 }), NOW)).toBe(0.2);
    expect(reliabilityScore(quality({ connectionSeenAt: null, keptRatio: 0 }), NOW)).toBe(0);
  });
});

describe("spreadFactor", () => {
  it("takes 5% per link given this month, at most 20%", () => {
    expect(spreadFactor(0)).toBe(1);
    expect(spreadFactor(2)).toBeCloseTo(0.9, 10);
    expect(spreadFactor(10)).toBeCloseTo(0.8, 10);
  });
});
