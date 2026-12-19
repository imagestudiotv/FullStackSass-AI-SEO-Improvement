import { describe, expect, it } from "vitest";

import { articlesOf, barWidth, countsForRate, engagementRate, exclusion, externalOf, interactions, networkOf, networkShare, profilesOf, ranked, socialOf, summary, total, type Counts, type ReportRow } from "./calc";
import { axisStep, chartOf, trendOf } from "./chart";
import { csvText } from "./csv";
import { HORA_HISTORY, HORA_ROWS } from "./hora-sample";
import { coverOf, impactListPath, impactPath, isImpactSlug, networkPostIdOf, publicUrl, referenceBase, slugBase, slugFrom, urlKey } from "./links";

/** The report's arithmetic against the design's own sample (RepGet-Impact-v11: every number it shows), and its rules one by one. */

const row = (counts: Counts, more: Partial<ReportRow> = {}): ReportRow => ({
  id: "r",
  channel: "instagram",
  relationship: "owned",
  publisher: "Alpine Bakery",
  handle: null,
  title: "A post",
  url: null,
  evidenceUrl: null,
  recordedOn: "2026-12-18",
  counts,
  source: "manual",
  backlink: false,
  credit: false,
  summary: null,
  original: null,
  ...more,
});

const hora = HORA_ROWS.map((item, index) => row(item.counts, { ...item, id: String(index), original: item.original ?? null }));
const social = socialOf(hora);

describe("the design's sample", () => {
  it("gives the design's head numbers", () => {
    const numbers = summary(hora);
    expect(numbers).toMatchObject({
      publications: 26,
      mentions: 8,
      shares: 1690,
      reposts: 3,
      contributors: 1,
      posts: 20,
      views: 228_050,
      postsWithViews: 17,
      interactions: 16_124,
      externalPosts: 6,
      externalInteractions: 3554,
      articles: 6,
      externalArticles: 6,
    });
    expect(numbers.rate?.percent.toFixed(2)).toBe("6.81");
    expect(numbers.rate?.posts).toBe(13);
  });

  it("gives the design's Network box", () => {
    const network = networkOf(hora);
    expect(interactions(network)).toBe(1919);
    expect(networkShare(hora)?.toFixed(1)).toBe("11.9");
    expect(total(network, 0)).toBe(26_130);
    expect([network.length, profilesOf(network)]).toEqual([4, 4]);
    expect(interactions(externalOf(network))).toBe(395);
  });

  it("ranks channels and publishers as the design shows them", () => {
    expect(ranked(social, (item) => item.channel, 0).slice(0, 5)).toEqual([
      { key: "instagram", value: 85_170 },
      { key: "tiktok", value: 36_580 },
      { key: "youtube", value: 35_200 },
      { key: "facebook", value: 31_140 },
      { key: "network", value: 26_130 },
    ]);
    expect(total(social.filter((item) => item.publisher === "Dumitru Culiuc"), 0)).toBe(122_350);
    expect(profilesOf(social)).toBe(20);
  });

  it("ends its curve on the total it shows", () => {
    expect(HORA_HISTORY.at(-1)?.[1]).toBe(total(social, 0));
  });
});

describe("the rules", () => {
  it("never turns not known into 0", () => {
    expect(total([row([null, null, null, null, null])], 0)).toBeNull();
    expect(total([], 0)).toBeNull();
    expect(interactions([row([100, null, null, null, null])])).toBeNull();
    expect(total([row([null, 1, null, null, null]), row([5, 1, null, null, null])], 0)).toBe(5);
    // A real 0 stays 0.
    expect(total([row([0, 0, 0, 0, 0])], 0)).toBe(0);
    expect(interactions([row([0, 0, 0, 0, 0])])).toBe(0);
  });

  it("shows a repost but never adds the shares on it", () => {
    const original = row([100, 10, 1, 5, 2]);
    const repost = row([50, 4, 1, 99, 1], { relationship: "repost" });
    expect(total([original, repost], 3)).toBe(5);
    expect(interactions([original, repost])).toBe(10 + 1 + 5 + 2 + 4 + 1 + 1);
    expect(total([original, repost], 0)).toBe(150);
    expect(total([repost], 3)).toBeNull();
  });

  it("works the rate out over original posts that report all four, with views", () => {
    const good = row([200, 10, 5, 5, 1000]);
    expect(countsForRate(good)).toBe(true);
    const out = [row([200, 10, 5, null, 1]), row([0, 1, 1, 1, 1]), row([null, 1, 1, 1, 1]), row([100, 1, 1, 1, 1], { relationship: "repost" })];
    expect(out.map(countsForRate)).toEqual([false, false, false, false]);
    // Saves are not part of it.
    expect(engagementRate([good, ...out])).toEqual({ percent: 10, actions: 20, views: 200, posts: 1 });
    expect(engagementRate(out)).toBeNull();
    // A missing number of saves does not exclude a post.
    expect(countsForRate(row([10, 1, 1, 1, null]))).toBe(true);
  });

  it("says why a post is left out", () => {
    expect(exclusion(row([null, 1, 1, 1, 1]), "views")).toEqual({ why: "views" });
    expect(exclusion(row([0, null, null, null, null]), "views")).toBeNull();
    expect(exclusion(row([9, null, null, null, null]), "interactions")).toEqual({ why: "interactions" });
    expect(exclusion(row([9, 1, 1, 1, 1], { relationship: "repost" }), "rate")).toEqual({ why: "repost" });
    expect(exclusion(row([0, 1, 1, 1, 1]), "rate")).toEqual({ why: "zero" });
    expect(exclusion(row([9, null, 1, null, 1]), "rate")).toEqual({ why: "missing", metrics: ["likes", "shares"] });
    expect(exclusion(row([9, 1, 1, 1, null]), "rate")).toBeNull();
    // Whatever the rate counts has no reason, and the other way round.
    for (const item of hora) expect(exclusion(item, "rate") === null).toBe(countsForRate(item));
  });

  it("keeps article views out of the social totals", () => {
    const rows = [row([100, 1, 1, 1, 1]), row([9999, 5, 5, 5, 5], { channel: "article", relationship: "mention" })];
    const numbers = summary(rows);
    expect(numbers.views).toBe(100);
    expect(numbers.interactions).toBe(4);
    expect(numbers.articles).toBe(1);
    expect(articlesOf(rows)).toHaveLength(1);
    // An article is nobody's "external post".
    expect(externalOf(rows)).toHaveLength(0);
  });

  it("leaves partner placements out of external engagement", () => {
    expect(externalOf([row([1, 1, 1, 1, 1], { relationship: "placement" }), row([1, 1, 1, 1, 1], { relationship: "unclassified" })])).toHaveLength(0);
  });

  it("draws no bar for what is not known", () => {
    expect([barWidth(null, 10), barWidth(5, 10), barWidth(0, 0), barWidth(5, null)]).toEqual([0, 50, 0, 0]);
    expect(ranked([row([null, 1, 1, 1, 1], { channel: "bluesky" }), row([0, 1, 1, 1, 1])], (item) => item.channel, 0).map((item) => item.key)).toEqual(["instagram", "bluesky"]);
  });
});

describe("the chart", () => {
  it("draws the design's curve", () => {
    const chart = chartOf(HORA_HISTORY.map(([day, views]) => ({ day, views })))!;
    expect(chart.lines.map((line) => line.value)).toEqual([0, 60_000, 120_000, 180_000, 240_000]);
    expect(chart.lines.map((line) => line.y)).toEqual([202, 158.5, 115, 71.5, 28]);
    expect(chart.dots[0]).toMatchObject({ x: 52, y: 200.55 });
    expect(chart.dots.at(-1)).toMatchObject({ x: 570, y: 36.66, last: true });
    expect(chart.dots.filter((dot) => dot.labelled).map((dot) => dot.day.slice(8))).toEqual(["05", "07", "09", "11", "13", "15", "18"]);
  });

  it("starts on its first day and invents nothing before or between", () => {
    expect(chartOf([])).toBeNull();
    const one = chartOf(trendOf([], { day: "2026-12-19", views: 40 }))!;
    expect(one.dots).toHaveLength(1);
    expect(one.dots[0]).toMatchObject({ x: 52, day: "2026-12-19", labelled: true });
    // The 11th and 12th were not measured: the next dot stands at its own date.
    const gap = chartOf([{ day: "2026-12-10", views: 1 }, { day: "2026-12-13", views: 2 }, { day: "2026-12-14", views: 3 }])!;
    expect(gap.dots.map((dot) => dot.x)).toEqual([52, 440.5, 570]);
  });

  it("puts today's number in place of today's stored one, and skips days without one", () => {
    const stored = [{ day: "2026-12-17", views: 5 }, { day: "2026-12-18", views: null }, { day: "2026-12-19", views: 8 }];
    expect(trendOf(stored, { day: "2026-12-19", views: 9 })).toEqual([{ day: "2026-12-17", views: 5 }, { day: "2026-12-19", views: 9 }]);
    expect(trendOf(stored, null)).toEqual([{ day: "2026-12-17", views: 5 }, { day: "2026-12-19", views: 8 }]);
  });

  it("has a scale for small numbers and for none", () => {
    expect([axisStep(0), axisStep(3), axisStep(40), axisStep(228_050)]).toEqual([1, 1, 10, 60_000]);
  });
});

describe("addresses", () => {
  it("makes a slug and a reference from a name", () => {
    expect(slugFrom("HORA • Arta care ne unește")).toBe("hora-arta-care-ne-uneste");
    expect([slugBase("Portfolio"), slugBase("♥"), slugBase("Lake Como wedding")]).toEqual(["portfolio-project", "project", "lake-como-wedding"]);
    expect(isImpactSlug("hora")).toBe(true);
    expect([isImpactSlug("portfolio"), isImpactSlug("Hora"), isImpactSlug("-a"), isImpactSlug("a/b")]).toEqual([false, false, false, false]);
    expect(isImpactSlug(slugFrom("word ".repeat(60)))).toBe(true);
    expect(referenceBase("HORA", 2026)).toBe("RGI-HORA-2026");
    expect([impactPath("en", "hora"), impactPath("it", "hora", "press"), impactPath("en", "hora", "overview"), impactListPath("de", 2)]).toEqual(["/impact/hora", "/it/impact/hora?section=press", "/impact/hora", "/de/network/impact?page=2"]);
  });

  it("keeps only public web addresses", () => {
    expect(publicUrl("https://example.com/a?utm_source=x&b=1&fbclid=2")).toBe("https://example.com/a?b=1");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "https://user:pass@example.com/", "mailto:a@example.com", "example", "", null]) expect(publicUrl(bad)).toBeNull();
    expect(urlKey("https://www.example.com/post/?b=2&a=1#top")).toBe(urlKey("http://example.com/post?a=1&b=2"));
    expect(urlKey("https://example.com/Post")).not.toBe(urlKey("https://example.com/post"));
  });

  it("knows a Network post's address", () => {
    const id = "4104ef2b-6396-4f47-a69a-de9e3aabc128";
    expect(networkPostIdOf(`https://www.repget.com/post/${id}`)).toBe(id);
    expect(networkPostIdOf(`https://repget.com/it/post/${id}/?utm_source=x`)).toBe(id);
    expect(networkPostIdOf(`https://example.com/post/${id}`)).toBeNull();
    expect(networkPostIdOf("https://www.repget.com/post/abc")).toBeNull();
  });

  it("takes a cover from this site or over https, and nothing that could leave the style it goes into", () => {
    expect(coverOf("/images/impact/hora-mural.webp")).toBe("/images/impact/hora-mural.webp");
    expect(coverOf("https://example.com/a.webp")).toBe("https://example.com/a.webp");
    for (const bad of ["//example.com/a.webp", "http://example.com/a.webp", "/a.webp) url(x", "/a\".webp", "", null]) expect(coverOf(bad)).toBeNull();
    expect(coverOf("https://example.com/a(1)'.webp")).not.toMatch(/[()'"]/);
  });
});

describe("the CSV", () => {
  it("quotes every cell and defuses formulas", () => {
    expect(csvText([["a", 1, null], ['=HYPERLINK("x")', -5, "@handle"]])).toBe('\ufeff"a","1",""\r\n"\'=HYPERLINK(""x"")","-5","\'@handle"');
  });
});
