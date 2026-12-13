import { describe, expect, it } from "vitest";

import { ISSUE_LABELS, type Issue } from "@/lib/audit/rules";

import { buildReport } from "./build";
import { CATEGORY_OF, categoryOf, freeFindingIndexes, groupFindings, overallScore, scoreCategories } from "./categories";
import { page, ROBOTS_OK } from "./pages.fixture";
import { AUDIT_CATEGORIES, type ReportFinding } from "./types";

/**
 * The interactive audit's areas, scores and free/locked split (Dec 12 ticket).
 */

const issue = (type: string, severity: Issue["severity"], url = "https://example.com/"): Issue => ({ type, severity, url, detail: "d" });

const finding = (type: string, severity: ReportFinding["severity"], extra: Partial<ReportFinding> = {}): ReportFinding => ({
  type,
  category: categoryOf(type),
  severity,
  scope: "page",
  detail: "d",
  urls: [],
  pageCount: 1,
  ...extra,
});

describe("category mapping", () => {
  it("puts every classic rule in an area", () => {
    for (const type of Object.keys(ISSUE_LABELS)) expect(CATEGORY_OF[type], type).toBeDefined();
  });

  it("maps the rules where a site owner would look for them", () => {
    expect(categoryOf("noindex")).toBe("technical");
    expect(categoryOf("missing_title")).toBe("onpage");
    expect(categoryOf("duplicate_meta_description")).toBe("onpage");
    expect(categoryOf("thin_content")).toBe("content");
    expect(categoryOf("large_page")).toBe("speed");
    expect(categoryOf("ai_crawlers_blocked")).toBe("ai");
    expect(categoryOf("no_llms_txt")).toBe("ai");
    expect(categoryOf("local_nap_mismatch")).toBe("local");
    // An unknown type is still shown, as technical.
    expect(categoryOf("something_new")).toBe("technical");
  });
});

describe("grouping", () => {
  it("groups per-page issues by type, most serious first, with up to three pages", () => {
    const grouped = groupFindings(
      [
        issue("missing_meta_description", "warning", "https://example.com/a"),
        issue("missing_meta_description", "warning", "https://example.com/b"),
        issue("missing_meta_description", "warning", "https://example.com/c"),
        issue("missing_meta_description", "warning", "https://example.com/d"),
        issue("noindex", "critical"),
      ],
      [{ type: "no_llms_txt", severity: "info", scope: "site", url: null, detail: "d" }],
    );
    expect(grouped.map((f) => f.type)).toEqual(["noindex", "missing_meta_description", "no_llms_txt"]);
    expect(grouped[1]).toMatchObject({ pageCount: 4, urls: ["https://example.com/a", "https://example.com/b", "https://example.com/c"], category: "onpage" });
    expect(grouped[2]).toMatchObject({ scope: "site", category: "ai", urls: [] });
  });
});

describe("scores", () => {
  it("costs a page-level problem by the share of pages it affects, a site-level one in full", () => {
    const results = scoreCategories(
      [finding("noindex", "critical", { pageCount: 1 }), finding("ai_crawlers_blocked", "critical", { scope: "site" })],
      5,
      { available: false },
    );
    const by = Object.fromEntries(results.map((r) => [r.category, r]));
    // 25 * 1/5 = 5
    expect(by.technical.score).toBe(95);
    // a site-wide critical costs 30
    expect(by.ai.score).toBe(70);
    expect(by.onpage.score).toBe(100);
    expect(by.technical.counts).toEqual({ critical: 1, warning: 0, info: 0 });
    expect(results.map((r) => r.category)).toEqual([...AUDIT_CATEGORIES]);
  });

  it("never scores Speed without a speed test, and leaves it out of the overall", () => {
    const results = scoreCategories([finding("large_page", "warning")], 1, { available: false });
    const speed = results.find((r) => r.category === "speed")!;
    expect(speed.score).toBeNull();
    expect(speed.counts.warning).toBe(1);
    // Every other area is 100: the overall is 100, not dragged by a missing number.
    expect(overallScore(results)).toBe(100);
  });

  it("uses the speed test's performance score when there is one", () => {
    const results = scoreCategories([], 1, { available: true, performance: 41, lcpMs: 5200, cls: 0.02, tbtMs: 300, inpMs: null, strategy: "mobile", fetchedAt: "2026-12-12T00:00:00Z" });
    expect(results.find((r) => r.category === "speed")!.score).toBe(41);
    // (100*90 + 41*10) / 100
    expect(overallScore(results)).toBe(94);
  });

  it("clamps at 0", () => {
    const many = Array.from({ length: 6 }, (_, i) => finding(`x${i}`, "critical", { scope: "site", category: "local" }));
    expect(scoreCategories(many, 1, { available: false }).find((r) => r.category === "local")!.score).toBe(0);
  });
});

describe("the free/locked split", () => {
  const findings = [
    finding("noindex", "critical"),
    finding("broken_page", "critical"),
    finding("missing_title", "critical"),
    finding("missing_meta_description", "warning"),
    finding("thin_content", "warning"),
    finding("no_structured_data", "warning"),
    finding("local_no_phone", "info"),
    finding("title_too_short", "info"),
  ];

  it("frees the worst finding of each area first, then the rest by importance", () => {
    const free = freeFindingIndexes(findings, 5);
    expect(free.size).toBe(5);
    // Leaders: noindex (technical), missing_title (onpage), thin_content (content), no_structured_data (ai), local_no_phone (local).
    expect([...free].sort((a, b) => a - b)).toEqual([0, 2, 4, 5, 6]);
  });

  it("fills up with the most serious when there are fewer areas than the limit", () => {
    const technical = [finding("noindex", "critical"), finding("broken_page", "critical"), finding("missing_lang", "info")];
    expect([...freeFindingIndexes(technical, 2)]).toEqual([0, 1]);
  });

  it("frees nothing at a limit of 0 and everything when the limit is large", () => {
    expect(freeFindingIndexes(findings, 0).size).toBe(0);
    expect(freeFindingIndexes(findings, 50).size).toBe(findings.length);
  });
});

describe("a whole report", () => {
  it("scores six areas from a crawl, robots.txt, llms.txt and no speed test", () => {
    const report = buildReport({
      id: "A".repeat(22),
      domain: "example.com",
      pages: [page(), page({ finalUrl: "https://example.com/about", title: null, headings: ["About us"] })],
      robotsTxt: ROBOTS_OK,
      llmsTxt: false,
      speed: { available: false },
      now: new Date("2026-12-12T10:00:00Z"),
    });
    expect(report.categories.map((c) => c.category)).toEqual([...AUDIT_CATEGORIES]);
    expect(report.findings.map((f) => f.type)).toContain("missing_title");
    expect(report.findings.map((f) => f.type)).toContain("no_llms_txt");
    expect(report.findings.map((f) => f.type)).toContain("no_structured_data");
    expect(report.categories.find((c) => c.category === "speed")!.score).toBeNull();
    expect(report.overall).toBeGreaterThan(0);
    expect(report.overall).toBeLessThan(100);
    expect(report.createdAt).toBe("2026-12-12T10:00:00.000Z");
    expect(report.notAssessed).toEqual([]);
  });
});
