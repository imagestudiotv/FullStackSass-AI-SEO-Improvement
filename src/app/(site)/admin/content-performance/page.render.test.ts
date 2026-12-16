import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONTENT_COPY } from "@/lib/i18n/content-improvements";
import { ResearchStatus } from "@/components/articles/research-status";
const state = vi.hoisted(() => ({ load: vi.fn(), health: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/admin/content-performance", useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/admin/pipeline-health", () => ({ getPipelineHealth: state.health, HEALTH_PERIODS: [7, 30, 90] }));
vi.mock("@/lib/admin/content-performance", () => ({
  getContentPerformance: state.load, CONTENT_TASKS: { body: "Article writing" },
}));
vi.mock("@/lib/admin/article-guard", () => ({
  getArticleGuardControl: async () => ({ mode: "off", websites: [], updatedBy: null, updatedAt: null }),
  setArticleGuardMode: vi.fn(), addArticleGuardWebsite: vi.fn(), removeArticleGuardWebsite: vi.fn(),
}));
import ContentPerformancePage from "./page";

const open = (days?: string) => ContentPerformancePage({ searchParams: Promise.resolve(days ? { days } : {}) } as never);
const nothing = { medianHours: null, p95Hours: null, measured: 0, unrecorded: 0, waiting: 0 };
/** A new deployment: nothing written down yet. */
const noHealth = () => ({
  days: 30, since: new Date("2026-09-20"), until: new Date("2026-10-20"), recordedSince: null,
  whenWritten: { clear: 0, held: 0, blocked: 0 }, now: { clear: 0, held: 0, blocked: 0, unreadable: 0, capped: false },
  checks: [], research: [], offers: { found: 0, none: 0, reasons: [] }, fallbacks: [],
  waiting: { count: 0, unrecorded: 0, oldest: null }, acceptance: { unchanged: 0, changed: 0, unrecorded: 0 },
  websites: { added: 0, firstDraft: nothing, live: nothing },
});

const sample = () => ({
  since: new Date("2026-09-20"), until: new Date("2026-10-20"),
  rollout: { mode: "pilot", websiteIds: ["site"], allWebsites: false },
  selectedSites: [{ id: "site", domain: "example.test" }],
  routes: [{ task: "body", label: "Article writing", model: "writer-example", researchModel: "researched-writer", promptVersion: "article-body-v4" }],
  usage: [{ task: "body", model: "writer-example", promptVersion: "article-body-v4", requests: 3,
    knownCostUsd: 0.3, unknownCosts: 1, averageDurationMs: 2000, measuredDurations: 2, failedRequests: 1 }],
  recent: [{ id: "article", title: "How to compare production companies", domain: "example.test",
    status: "draft", researchStatus: "ready", checked: true, issues: 1, held: true }],
});
beforeEach(() => { state.health.mockResolvedValue(noHealth()); });
afterEach(() => vi.clearAllMocks());

describe("content rollout UI", () => {
  it("labels a partial cost subtotal, latency coverage and review holds explicitly", async () => {
    state.load.mockResolvedValue(sample());
    const html = renderToStaticMarkup(await open());
    expect(html).toContain("$0.3000");
    expect(html).toContain("subtotal is incomplete");
    expect(html).toContain("2 of 3 measured");
    expect(html).toContain("Review required");
    expect(html).toContain("example.test");
    expect(html).toContain("With ready research: researched-writer");
    // The "Safer articles" setting: after the figures, before the rest, off until somebody changes it.
    expect(html).toContain("Never changed: off by default");
    expect(html.indexOf("Recorded requests")).toBeLessThan(html.indexOf('id="safer-articles"'));
    expect(html.indexOf('id="safer-articles"')).toBeLessThan(html.indexOf('id="research-rollout"'));
    expect(html).toContain('href="/admin/articles/article"');
    if (process.env.REPGET_RENDER_CONTENT_PREVIEW === "1") {
      mkdirSync("test-results/content-rollout", { recursive: true });
      const banner = renderToStaticMarkup(createElement(ResearchStatus, { mode: "pilot", locale: "en" }));
      writeFileSync("test-results/content-rollout/preview.html", `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><title>Content rollout preview · synthetic data</title></head><body class="bg-background text-foreground"><main class="mx-auto max-w-7xl p-6"><p class="mb-4 text-sm">Local preview · synthetic examples</p>${banner}${html}</main></body></html>`);
    }
  });
  it("does not show unmeasured activity as zero-cost work", async () => {
    state.load.mockResolvedValue({ ...sample(), usage: [], recent: [], rollout: { mode: "off", websiteIds: [], allWebsites: false } });
    const html = renderToStaticMarkup(await open());
    expect(html).toContain("No data");
    expect(html).toContain("Older unmetered work is not counted as free");
    expect(html).not.toContain("$0.0000");
    expect(html).toContain("Research is not enabled");
  });
  it("shows the pipeline's figures of the chosen period, and what was never measured as not measurable", async () => {
    state.load.mockResolvedValue(sample());
    const empty = renderToStaticMarkup(await open("12"));
    expect(state.load).toHaveBeenLastCalledWith(expect.any(Date), 30);
    expect(empty).toContain("Not measurable yet: nothing has been recorded.");
    expect(empty).toContain("None waiting");
    expect(empty).not.toMatch(/NaN|Infinity/);

    state.health.mockResolvedValue({
      ...noHealth(), days: 7, recordedSince: new Date("2026-10-01"), whenWritten: { clear: 4, held: 2, blocked: 1 },
      checks: [{ code: "price_unsupported", whenWritten: 1, now: 0, worst: "block" }],
      research: [{ status: "incomplete", outcome: "only_sellers", articles: 2 }],
      offers: { found: 3, none: 1, reasons: [{ code: "own_offers_no_prices", articles: 1 }] },
      fallbacks: [{ stage: "media", code: "cover_failed", level: "warning", times: 3, articles: 2, websites: 1, lastAt: new Date("2026-10-19T08:00:00Z") }],
      waiting: { count: 2, unrecorded: 1, oldest: { id: "held-article", writtenAt: new Date("2026-10-17") } },
      acceptance: { unchanged: 3, changed: 1, unrecorded: 0 },
    });
    const html = renderToStaticMarkup(await open("7"));
    expect(state.health).toHaveBeenLastCalledWith(7, expect.any(Date));
    for (const text of ["Price unsupported", "Only sellers", "Cover failed", "No prices: 1", "75%", "3.0 days", 'href="/admin/network/held-article"']) expect(html).toContain(text);
    expect(html.indexOf('id="safer-articles"')).toBeLessThan(html.indexOf('id="article-results"'));
  });
  it("keeps the switch when the figures cannot be read", async () => {
    state.load.mockResolvedValue(sample());
    state.health.mockRejectedValue(new Error("no table"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const html = renderToStaticMarkup(await open());
    expect(html).toContain('id="safer-articles"');
    expect(html).toContain("These figures could not be read");
    logged.mockRestore();
  });
  it("explains the pilot's publication hold in every supported language", () => {
    for (const locale of Object.keys(CONTENT_COPY) as (keyof typeof CONTENT_COPY)[]) {
      const html = renderToStaticMarkup(createElement(ResearchStatus, { mode: "pilot", locale }));
      expect(html).toContain(CONTENT_COPY[locale].pilotHelp);
      expect(html).not.toContain("ARTICLE_RESEARCH");
    }
    expect(renderToStaticMarkup(createElement(ResearchStatus, { mode: "off", locale: "en" }))).toBe("");
  });
});
