import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import type { ReceivingSite } from "./data";
import type { SiteProfile } from "./profiles";
import { readQuality, type SiteQuality } from "./quality";
import { rankForArticle, rankHostsForTarget, type CandidateFacts } from "./rank";

/** Backlink matching v2: ranking replaces the alphabetical list, blocked candidates last, with reasons. */

const NOW = new Date("2026-12-12T12:00:00Z");
const recent = new Date(NOW.getTime() - 2 * 86_400_000).toISOString();

const quality = (patch: Partial<SiteQuality> = {}): SiteQuality => ({
  ...readQuality({}),
  pages: 30,
  liveArticles: 2,
  connection: "plugin",
  connectionSeenAt: recent,
  lastActivityAt: recent,
  authority: 30,
  ...patch,
});

const profile = (websiteId: string, terms: string[], patch: Partial<SiteProfile> = {}): SiteProfile => ({
  websiteId,
  topics: terms.map((term) => ({ term, weight: 1 / terms.length })),
  embedding: null,
  quality: quality(),
  eligible: true,
  reasons: [],
  computedAt: NOW,
  ...patch,
});

const html =
  "<p>Our wedding photography guide covers lighting.</p><p>Many couples book professional teeth whitening before the wedding day, as a safe enamel treatment.</p>";

const receiving = (id: string, domain: string, title: string, path: string): ReceivingSite => ({
  websiteId: id,
  url: `https://${domain}/`,
  domain,
  brandName: null,
  targets: [{ url: `https://${domain}/${path}/`, priority: "high", note: null, title, h1: title, headings: [], crawled: true, meta: "A page", words: 900 }],
});

const candidate = (websiteId: string, domain: string, patch: Partial<CandidateFacts> = {}): CandidateFacts => ({
  websiteId,
  domain,
  language: "en",
  niche: null,
  relevant: true,
  reciprocal: false,
  linkedHere: false,
  meetsMinimum: null,
  available: 100,
  ...patch,
});

const base = () => ({
  html,
  host: { websiteId: "host", language: "en", niche: null, profile: profile("host", ["wedding photography", "teeth whitening"]), hostedThisMonth: 0 },
  cap: 4,
  partnerLinks: 0,
  credits: 10,
  candidates: [
    candidate("a", "aaa-garden.test"),
    candidate("b", "bright-smile.test"),
    candidate("c", "crypto.test", { relevant: false }),
  ],
  profiles: new Map([
    ["host", profile("host", ["wedding photography", "teeth whitening"])],
    ["a", profile("a", ["lawn care"])],
    ["b", profile("b", ["teeth whitening", "dental implants"])],
    ["c", profile("c", ["crypto trading"])],
  ]),
  receiving: new Map([
    ["a", receiving("a", "aaa-garden.test", "Lawn care", "lawns")],
    ["b", receiving("b", "bright-smile.test", "Teeth whitening", "teeth-whitening")],
    ["c", receiving("c", "crypto.test", "Crypto trading", "trading")],
  ]),
  edges: [],
  anchors: new Map(),
});

describe("rankForArticle", () => {
  it("ranks the best topical match first (not alphabetically), with a suggestion", () => {
    const ranked = rankForArticle(base(), NOW);
    expect(ranked[0].websiteId).toBe("b");
    expect(ranked[0].blocks).toEqual([]);
    expect(ranked[0].suggestion?.paragraphIndex).toBe(1);
    expect(ranked[0].why.some((w) => w.startsWith("Topics: teeth whitening"))).toBe(true);
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
  });

  it("lists blocked candidates after the rest, with why", () => {
    const ranked = rankForArticle(base(), NOW);
    const crypto = ranked.find((r) => r.websiteId === "c")!;
    expect(ranked.at(-1)!.blocks.length).toBeGreaterThan(0);
    expect(crypto.blocks).toContain("not_related");
    // A garden site has no natural place in this article.
    expect(ranked.find((r) => r.websiteId === "a")!.blocks).toContain("no_anchor");
  });

  it("blocks swaps, loops, caps, full articles and ineligible sites", () => {
    const input = base();
    const swapped = rankForArticle({ ...input, edges: [{ host: "b", target: "host", at: NOW }] }, NOW).find((r) => r.websiteId === "b")!;
    expect(swapped.blocks).toContain("swap");
    const looped = rankForArticle(
      { ...input, edges: [{ host: "b", target: "x", at: NOW }, { host: "x", target: "host", at: NOW }] },
      NOW,
    ).find((r) => r.websiteId === "b")!;
    expect(looped.blocks).toContain("loop");
    const capped = rankForArticle({ ...input, host: { ...input.host, hostedThisMonth: 4 } }, NOW);
    expect(capped.every((r) => r.blocks.includes("cap"))).toBe(true);
    const full = rankForArticle({ ...input, partnerLinks: 2 }, NOW);
    expect(full.every((r) => r.blocks.includes("article_full"))).toBe(true);
    const profiles = new Map(input.profiles);
    profiles.set("b", profile("b", ["teeth whitening"], { eligible: false, reasons: ["no_live_articles"] }));
    const ineligible = rankForArticle({ ...input, profiles }, NOW).find((r) => r.websiteId === "b")!;
    expect(ineligible.blocks).toContain("target_ineligible");
    expect(ineligible.eligibilityReasons).toEqual(["no_live_articles"]);
    const noHost = rankForArticle({ ...input, host: { ...input.host, profile: null } }, NOW);
    expect(noHost.every((r) => r.blocks.includes("no_profile"))).toBe(true);
  });
});

describe("rankHostsForTarget", () => {
  it("ranks hosts for a removed link: topic first, spread across hosts, never the old host", () => {
    const profiles = new Map([
      ["t", profile("t", ["teeth whitening"])],
      ["h1", profile("h1", ["teeth whitening", "dentist"])],
      ["h2", profile("h2", ["teeth whitening", "dentist"])],
      ["old", profile("old", ["teeth whitening"])],
    ]);
    const hosts = rankHostsForTarget(
      {
        target: { websiteId: "t", language: "en", niche: null, profile: profiles.get("t")! },
        excludeHost: "old",
        hosts: [
          { websiteId: "h1", domain: "one.test", language: "en", niche: null, waitingArticles: 1, hostedThisMonth: 3 },
          { websiteId: "h2", domain: "two.test", language: "en", niche: null, waitingArticles: 1, hostedThisMonth: 0 },
          { websiteId: "old", domain: "old.test", language: "en", niche: null, waitingArticles: 1, hostedThisMonth: 0 },
        ],
        profiles,
        edges: [],
        cap: 4,
        relevant: () => true,
      },
      NOW,
    );
    expect(hosts.map((h) => h.websiteId)).toEqual(["h2", "h1"]);
    expect(hosts[0].score).toBeGreaterThan(hosts[1].score);
  });
});
