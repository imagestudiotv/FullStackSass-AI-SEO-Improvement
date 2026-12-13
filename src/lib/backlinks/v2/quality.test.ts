import { describe, expect, it } from "vitest";

import { eligibility, MIN_INDEXED_PAGES, readQuality, spamWords, type SiteQuality } from "./quality";
import { averageEmbedding, cosine, extractTopics, readVector, sharedTopics, topicOverlap } from "./topics";

/** Backlink matching v2: eligibility, spam words and fine-grained topics. */

const NOW = new Date("2026-12-12T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

const good = (patch: Partial<SiteQuality> = {}): SiteQuality => ({
  ...readQuality({}),
  pages: 40,
  liveArticles: 3,
  connection: "plugin",
  connectionSeenAt: daysAgo(2),
  thinShare: 0.2,
  ...patch,
});

describe("eligibility", () => {
  it("is eligible when connected recently, with enough pages, a live article and no spam", () => {
    expect(eligibility(good(), NOW)).toEqual({ eligible: true, reasons: [] });
  });

  it("gives every reason it is not", () => {
    expect(eligibility(good({ connection: "none", connectionSeenAt: null }), NOW).reasons).toEqual(["not_connected"]);
    expect(eligibility(good({ connectionSeenAt: daysAgo(45) }), NOW).reasons).toEqual(["connection_stale"]);
    expect(eligibility(good({ pages: MIN_INDEXED_PAGES - 1, inventoryPosts: 3 }), NOW).reasons).toEqual(["too_few_pages"]);
    expect(eligibility(good({ liveArticles: 0 }), NOW).reasons).toEqual(["no_live_articles"]);
    expect(eligibility(good({ spamHits: 3 }), NOW).reasons).toEqual(["spam_words"]);
    expect(eligibility(good({ thinShare: 0.9 }), NOW).reasons).toEqual(["thin_content"]);
    expect(eligibility(good({ outboundPerArticle: 4 }), NOW).reasons).toEqual(["link_farm"]);
    expect(eligibility(readQuality({}), NOW)).toEqual({ eligible: false, reasons: ["not_connected", "too_few_pages", "no_live_articles"] });
  });

  it("counts WordPress inventory posts as indexed pages too", () => {
    expect(eligibility(good({ pages: 2, inventoryPosts: 25 }), NOW).eligible).toBe(true);
  });
});

describe("spamWords", () => {
  it("counts whole-word hits in any case and lists the words", () => {
    expect(spamWords(["Best CASINO bonus", "online casino", "Casinos & poker", null])).toEqual({ hits: 4, terms: ["casino", "casinos", "poker"] });
    expect(spamWords(["Occasional pokers", "Bet on quality dentistry"])).toEqual({ hits: 0, terms: [] });
  });
});

describe("topics", () => {
  const pages = [
    { title: "Teeth whitening in Leeds | Bright Smile", h1: "Teeth whitening", headings: ["How teeth whitening works", { text: "Whitening prices" }] },
    { title: "Dental implants | Bright Smile", h1: "Dental implants", headings: ["Implant aftercare"] },
    { title: "Emergency dentist | Bright Smile", h1: "Emergency dentist", headings: [] },
    { title: "Invisalign braces | Bright Smile", h1: "Invisalign", headings: ["Teeth whitening after braces"] },
    { title: "Contact | Bright Smile", h1: "Contact us", headings: [] },
  ];
  const topics = extractTopics(pages);

  it("keeps the site's subjects, best first, weights summing to 1", () => {
    expect(topics[0].term).toBe("teeth whitening");
    expect(topics.map((t) => t.term)).toEqual(expect.arrayContaining(["teeth", "whitening", "dental implants"]));
    expect(topics.reduce((sum, t) => sum + t.weight, 0)).toBeCloseTo(1, 2);
  });

  it("drops boilerplate words in most titles (the brand)", () => {
    expect(topics.map((t) => t.term)).not.toContain("bright");
    expect(topics.map((t) => t.term)).not.toContain("bright smile");
  });

  it("is deterministic", () => {
    expect(extractTopics(pages)).toEqual(topics);
  });

  it("topicOverlap is 1 for the same topics, 0 for unrelated, partial for a shared word", () => {
    expect(topicOverlap(topics, topics)).toBeCloseTo(1, 5);
    expect(topicOverlap(topics, [{ term: "crypto trading", weight: 1 }])).toBe(0);
    const partial = topicOverlap([{ term: "teeth whitening", weight: 1 }], [{ term: "whitening", weight: 1 }]);
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(1);
    expect(sharedTopics(topics, [{ term: "dental implants", weight: 1 }])).toEqual(["dental implants"]);
  });

  it("averages and compares embeddings, reading pgvector text too", () => {
    expect(averageEmbedding([[1, 0], [0, 1]])).toEqual([0.5, 0.5]);
    expect(averageEmbedding([])).toBeNull();
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1, 10);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0, 10);
    expect(cosine([1], [1, 2])).toBeNull();
    expect(readVector("[0.5,1]")).toEqual([0.5, 1]);
    expect(readVector([1, 2])).toEqual([1, 2]);
    expect(readVector(null)).toBeNull();
  });
});
