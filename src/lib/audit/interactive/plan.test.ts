import { load } from "cheerio";
import { describe, expect, it } from "vitest";

import type { Severity } from "@/lib/audit/rules";
import { LOCALES } from "@/lib/i18n/config";
import { dec16AuditCopy } from "@/lib/i18n/dec16-audit";
import { fixSteps } from "@/lib/i18n/dec16-audit-steps";
import { FREE_PLAN } from "@/lib/plans/free-plan";

import { buildReport, deadPages, homePreview } from "./build";
import { CATEGORY_OF } from "./categories";
import { extractAuditSignals } from "./page-signals";
import { NO_SIGNALS, page, ROBOTS_OK } from "./pages.fixture";
import { bandOf, bucketOf, effortOf, estimateScore, FINDING_TYPES, inPlanOrder, scoreBase, type PlanBucket } from "./plan";
import { measureDesktopSpeed, readyOrNot, type SpeedResult } from "./speed-source";
import type { AuditCategory } from "./types";

/** The fix-first plan, the estimated score and what the report keeps since 16 Dec. */

const NOW = new Date("2026-12-16T10:00:00Z");
const SPEED: SpeedResult = { available: true, performance: 62, lcpMs: 3100, cls: 0.05, tbtMs: 200, inpMs: null, strategy: "mobile", fetchedAt: "2026-12-16T10:00:00Z" };

function report(overrides: Partial<Parameters<typeof buildReport>[0]> = {}) {
  return buildReport({
    id: "A".repeat(22),
    domain: "example.com",
    pages: [
      page({ metaDescription: null, images: [{ src: "/a.jpg", alt: null }, { src: "/b.jpg", alt: null }, { src: "/c.jpg", alt: "" }] }),
      page({ finalUrl: "https://example.com/about", title: "About", h1Count: 0, h1: null, images: [{ src: "/d.jpg", alt: null }] }),
    ],
    robotsTxt: ROBOTS_OK,
    llmsTxt: false,
    speed: SPEED,
    now: NOW,
    ...overrides,
  });
}

describe("the estimated score", () => {
  it("with nothing fixed is the report's own score, and with everything fixed only Speed keeps points back", () => {
    const own = report();
    const base = scoreBase(own)!;
    expect(estimateScore(base, [])).toBe(own.overall);
    const all = own.findings.map((finding) => ({ category: finding.category, cost: 1000 }));
    // Speed weighs 10 of 100 and stays at its measured 62.
    expect(estimateScore(base, all)).toBe(Math.round((100 * 90 + 62 * 10) / 100));
  });

  it("equals what the report's scoring gives a site without that problem", () => {
    const own = report();
    const base = scoreBase(own)!;
    const missing = own.findings.find((finding) => finding.type === "missing_meta_description")!;
    const fixed = report({
      pages: [
        page({ images: [{ src: "/a.jpg", alt: null }, { src: "/b.jpg", alt: null }, { src: "/c.jpg", alt: "" }] }),
        page({ finalUrl: "https://example.com/about", metaDescription: "Who we are, where we work, and what our customers say about fifteen years of emergency plumbing.", title: "About", h1Count: 0, h1: null, images: [{ src: "/d.jpg", alt: null }] }),
      ],
    });
    expect(fixed.findings.some((finding) => finding.type === "missing_meta_description")).toBe(false);
    // Only that finding went away; its own points (warning, one page of two) are what the area gets back.
    const gained = estimateScore(base, [{ category: missing.category, cost: 4 }]);
    const others = (types: string[]) => types.filter((type) => type !== "missing_meta_description" && type !== "duplicate_meta_description").sort();
    expect(others(fixed.findings.map((finding) => finding.type))).toEqual(others(own.findings.map((finding) => finding.type)));
    expect(Math.abs(gained - fixed.overall)).toBeLessThanOrEqual(1);
  });

  it("a fix under Speed changes nothing until it is measured again, and an area not scored stays out", () => {
    const base = scoreBase(report())!;
    expect(estimateScore(base, [{ category: "speed", cost: 50 }])).toBe(estimateScore(base, []));
    const without = report({ speed: { available: false } });
    expect(estimateScore(scoreBase(without)!, [])).toBe(without.overall);
  });

  it("is not given for a report whose score today's rules do not reproduce", () => {
    const own = report();
    expect(scoreBase({ ...own, overall: own.overall - 5 })).toBeNull();
  });
});

describe("the plan", () => {
  it("puts serious and quick first, suggestions that take time last", () => {
    expect(bucketOf("critical", "minutes")).toBe("week");
    expect(bucketOf("critical", "longer")).toBe("weeks");
    expect(bucketOf("warning", "minutes")).toBe("week");
    expect(bucketOf("warning", "hour")).toBe("weeks");
    expect(bucketOf("warning", "longer")).toBe("month");
    expect(bucketOf("info", "minutes")).toBe("month");
    expect(bucketOf("info", "hour")).toBe("later");
    const row = (id: number, bucket: PlanBucket, severity: Severity, category: AuditCategory, cost: number) => ({ id, bucket, severity, category, cost });
    const rows = [row(1, "later", "info", "ai", 4), row(2, "week", "warning", "onpage", 8), row(3, "week", "critical", "speed", 30), row(4, "week", "critical", "local", 5), row(5, "week", "critical", "technical", 5)];
    // Serious before quick, then what moves the score most: a speed fix counts only once it is measured.
    expect(inPlanOrder(rows).map(({ id }) => id)).toEqual([5, 4, 3, 2, 1]);
    expect([bandOf(80), bandOf(79), bandOf(50), bandOf(49)]).toEqual(["good", "fair", "fair", "poor"]);
  });

  it("knows how long every check's fix takes, and its steps in every language", () => {
    expect([...FINDING_TYPES].sort()).toEqual(Object.keys(CATEGORY_OF).sort());
    for (const type of FINDING_TYPES) {
      expect(["minutes", "hour", "longer"]).toContain(effortOf(type));
      const english = fixSteps(type, "en")!;
      for (const locale of LOCALES) {
        const own = fixSteps(type, locale);
        expect(own, `${locale} ${type}`).not.toBeNull();
        expect(own!.steps.length, `${locale} ${type}`).toBe(english.steps.length);
        expect(own!.steps.length).toBeGreaterThanOrEqual(2);
        expect(own!.steps.length).toBeLessThanOrEqual(5);
        for (const line of [...own!.steps, own!.check]) {
          expect(line.trim().length, `${locale} ${type}`).toBeGreaterThan(10);
          expect(line.length, `${locale} ${type}: ${line}`).toBeLessThan(260);
          expect(line).not.toMatch(/\{|\}|undefined/);
        }
        if (locale !== "en") expect(own!.check, `${locale} ${type}`).not.toBe(english.check);
      }
    }
    expect(fixSteps("a_check_from_the_future", "en")).toBeNull();
  });
});

describe("the words added on 16 Dec", () => {
  it("are complete in all six languages, with the same placeholders", () => {
    const tokens = (value: string) => [...new Set(value.match(/\{\w+\}/g) ?? [])].sort();
    const walk = (en: unknown, other: unknown, path: string) => {
      if (typeof en === "string") {
        expect(typeof other, path).toBe("string");
        expect((other as string).trim().length, path).toBeGreaterThan(0);
        expect(tokens(other as string), path).toEqual(tokens(en));
        return;
      }
      if (Array.isArray(en)) {
        expect((other as unknown[]).length, path).toBe(en.length);
        en.forEach((value, index) => walk(value, (other as unknown[])[index], `${path}[${index}]`));
        return;
      }
      expect(Object.keys(other as object).sort(), path).toEqual(Object.keys(en as object).sort());
      for (const [key, value] of Object.entries(en as Record<string, unknown>)) walk(value, (other as Record<string, unknown>)[key], `${path}.${key}`);
    };
    for (const locale of LOCALES) walk(dec16AuditCopy("en"), dec16AuditCopy(locale), locale);
  });

  it("state the free plan's check as it is: one a month", () => {
    // "One audit a month" is written out in the words; change them with the plan.
    expect(FREE_PLAN.auditsPerMonth).toBe(1);
  });
});

describe("what the report keeps since 16 Dec", () => {
  it("counts the pictures without a description over all pages", () => {
    expect(report().findings.find((finding) => finding.type === "images_missing_alt")!.total).toBe(3);
  });

  it("lists linked pages that answer not found or an error, and nothing unsure", () => {
    const failures = [
      { url: "https://example.com/old", reason: "http_error: The site returned 404" },
      { url: "https://example.com/gone", reason: "http_error: The site returned 410" },
      { url: "https://example.com/broken", reason: "http_error: The site returned 503" },
      { url: "https://example.com/members", reason: "http_error: The site returned 403" },
      { url: "https://example.com/busy", reason: "http_error: The site returned 429" },
      { url: "https://example.com/slow", reason: "timeout: The site took too long" },
    ];
    expect(deadPages(failures).map((issue) => issue.url)).toEqual(["https://example.com/old", "https://example.com/gone", "https://example.com/broken"]);
    const broken = report({ failures }).findings.find((finding) => finding.type === "broken_page")!;
    expect(broken).toMatchObject({ severity: "critical", category: "technical", pageCount: 3 });
    expect(report().findings.some((finding) => finding.type === "broken_page")).toBe(false);
  });

  it("reads the homepage's sharing tags, whichever attribute holds them, and resolves the picture", () => {
    const $ = load(`<head><meta property="og:title" content=" Shared  title "><meta name="og:image" content="/share.png"><meta name="twitter:card" content="summary_large_image"><meta property="og:description" content=""></head>`);
    const share = extractAuditSignals($).share!;
    expect(share).toMatchObject({ ogTitle: "Shared title", ogImage: "/share.png", ogDescription: null, twitterCard: "summary_large_image", twitterImage: null });
    const preview = homePreview(page({}, { share }))!;
    expect(preview.og).toEqual({ title: "Shared title", description: null, image: "https://example.com/share.png" });
    expect(homePreview(page({}, { share: { ...share, ogImage: "javascript:alert(1)" } }))!.og.image).toBeNull();
    // Signals read before 16 Dec have no tags: no preview rather than "missing".
    expect(homePreview(page({ auditSignals: { ...NO_SIGNALS, share: undefined } }))).toBeNull();
    expect(homePreview(undefined)).toBeNull();
  });

  it("keeps the computer's speed only when it was measured", () => {
    expect(report({ speedDesktop: { available: false } })).not.toHaveProperty("speedDesktop");
    expect(report({ speedDesktop: { ...SPEED, strategy: "desktop", performance: 90 } }).speedDesktop).toMatchObject({ performance: 90, strategy: "desktop" });
  });

  it("never waits for the computer's test", async () => {
    expect(await readyOrNot(new Promise(() => {}))).toEqual({ available: false });
    expect(await readyOrNot(Promise.reject(new Error("x")))).toEqual({ available: false });
    expect(await readyOrNot(Promise.resolve(SPEED))).toEqual(SPEED);
    // Without a key there is no call and no answer.
    expect(await measureDesktopSpeed("https://example.com/")).toEqual({ available: false });
  });
});
