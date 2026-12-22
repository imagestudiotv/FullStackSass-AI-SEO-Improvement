import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/admin/spending", () => ({ setServiceLimit: vi.fn() }));
vi.mock("@/lib/admin/lower-cost", () => ({ addLowerCostWebsite: vi.fn(), removeLowerCostWebsite: vi.fn(), setLowerCostMode: vi.fn(), getLowerCostControl: vi.fn() }));
vi.mock("@/lib/admin/batch-articles", () => ({ addBatchArticlesWebsite: vi.fn(), removeBatchArticlesWebsite: vi.fn(), setBatchArticlesMode: vi.fn(), getBatchArticlesControl: vi.fn() }));
vi.mock("@/lib/admin/banner-reuse", () => ({
  addReuseBannersWebsite: vi.fn(), removeReuseBannersWebsite: vi.fn(), setReuseBannersMode: vi.fn(), getReuseBannersControl: vi.fn(), getReuseBannersCounts: vi.fn(),
}));
const data = vi.hoisted(() => ({ getSpending: vi.fn() }));
vi.mock("@/lib/admin/spending-data", () => data);

import { getReuseBannersControl, getReuseBannersCounts } from "@/lib/admin/banner-reuse";
import { getBatchArticlesControl } from "@/lib/admin/batch-articles";
import { getLowerCostControl } from "@/lib/admin/lower-cost";
import { QUALITY_WRITER_MODEL } from "@/lib/ai/article-tasks";
import { lowerCostEstimate } from "@/lib/articles/article-budget";
import { usdText } from "@/lib/spending/usd";
import { PRICING } from "@/lib/usage";
import { BannerReuseControl } from "./banner-reuse-control";
import { BatchArticlesControl } from "./batch-articles-control";
import type { ServiceSpending, Spending } from "@/lib/admin/spending-data";
import { articleCost } from "@/lib/articles/article-cost";
import { ArticleCostBox, ArticleCostCell } from "../_ui/article-cost";
import AdminSpendingPage from "./page";
import { ServiceCard } from "./service-card";

/** Admin > Spending and the cost of an article, as the administrator reads them. */

const none = { today: 0, month: 0, last30: 0 };
const service = (more: Partial<ServiceSpending> = {}): ServiceSpending => ({
  service: "anthropic", spent: none, unknownCalls: 0, uses: [], limits: { dailyUsd: null, monthlyUsd: null, updatedBy: null, updatedAt: null }, states: [], refused: null, ...more,
});
const card = (more: Partial<ServiceSpending>, canEdit = true) => renderToStaticMarkup(createElement(ServiceCard, { data: service(more), canEdit }));
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, "\"").replace(/\s+/g, " ");

describe("a service on the page", () => {
  it("says what it cost, for what, and that it has no limit", () => {
    const html = card({ spent: { today: 1, month: 2, last30: 3 }, uses: [{ use: "article_words", today: 1, month: 2, last30: 3 }], unknownCalls: 2 });
    expect(text(html)).toContain("No limit");
    expect(text(html)).toContain("Articles: words $1.00 $2.00 $3.00");
    expect(text(html)).toContain("2 calls in the last 30 days gave no cost and are not counted.");
    expect(html.match(/placeholder="No limit"/g)).toHaveLength(2);
  });
  it("says that a limit is reached, and until when", () => {
    const html = text(card({ states: [{ window: "day", limitUsd: 10, spentUsd: 10.4, state: "reached", resetsAt: new Date("2026-12-19T00:00:00Z") }] }));
    expect(html).toContain("The daily limit is reached");
    expect(html).toContain("No new paid calls until 2026-12-19 00:00 UTC, or until you raise the limit.");
  });
  it("tells the provider's own limit apart from RepGet's", () => {
    expect(text(card({ refused: { since: new Date("2026-12-18T08:00:00Z"), lastSeenAt: new Date("2026-12-18T09:00:00Z"), detail: "credit balance is too low" } }))).toContain("The limit at the provider is reached");
  });
  it("cannot be limited before the database update", () => {
    expect(card({}, false).match(/<input[^>]*disabled=""/g)).toHaveLength(2);
  });
});

describe("the page", () => {
  it("shows the average article, the soft limit and the lower-cost setting with both estimates", async () => {
    const spending: Spending = {
      at: new Date(), services: [service()], total: { today: 1, month: 2, last30: 3 }, limitsReady: false,
      average: { articles: 4, perArticle: { words: 0.75, images: 0.4, banners: 0.05, other: 0 }, unknownCalls: 1 },
    };
    data.getSpending.mockResolvedValue(spending);
    vi.mocked(getLowerCostControl).mockResolvedValue({ mode: "off", websites: [], updatedBy: null, updatedAt: null });
    vi.mocked(getBatchArticlesControl).mockResolvedValue({ mode: "off", websites: [], updatedBy: null, updatedAt: null });
    vi.mocked(getReuseBannersControl).mockResolvedValue({ mode: "off", websites: [], updatedBy: null, updatedAt: null });
    vi.mocked(getReuseBannersCounts).mockResolvedValue({ saved: 2, reused: 7, averageCallUsd: 0.0061 });
    const html = text(renderToStaticMarkup(await AdminSpendingPage()));
    expect(html).toContain("$1.20");
    expect(html).toContain("4 written in the last 30 days");
    expect(html).toContain("A few calls already running can still pass it slightly.");
    expect(html).toContain("Limits cannot be set yet");
    expect(html).toContain("Lower-cost articles");
    expect(html).toContain("As now");
    expect(html).toMatch(/Free plan \$\d\.\d\d 4 pictures \$\d\.\d\d 2 pictures/);
    expect(html).toContain("Half-price daily articles");
    expect(html).toContain("Reuse article banners");
    expect(html).toContain("Saved words used again, no call 7 articles");
  });
});

describe("the reuse article banners setting", () => {
  const render = (mode: "off" | "chosen" | "all", counts: Parameters<typeof BannerReuseControl>[0]["counts"] = { saved: 1, reused: 0, averageCallUsd: null }) =>
    text(renderToStaticMarkup(createElement(BannerReuseControl, { initial: { mode, websites: [], updatedBy: null, updatedAt: null }, counts })));

  it("is off by default and says its rule, limits and what it never does", () => {
    const html = render("off");
    expect(html).toContain("Off. No website uses it.");
    expect(html).toContain("Every new article gets its own banner words, from one small call, as before.");
    expect(html).toContain("saved words serve at most 5 more articles and for 90 days");
    expect(html).toContain("Words that failed a check or fell back to the plain wording are never saved. Words are never shared between websites.");
    expect(html).toContain("Words written and saved 1 article");
    expect(html).toContain("Average recorded cost of one banner-words call None recorded");
  });
  it("says when its counts cannot be read, and shows the setting in force", () => {
    expect(render("chosen", null)).toContain("Not available: the database update for this setting is not applied");
    expect(render("all")).toContain("On for all websites.");
  });
});

describe("the half-price daily articles setting", () => {
  const estimate = lowerCostEstimate({ prices: PRICING.llm, model: QUALITY_WRITER_MODEL });
  const render = (mode: "off" | "chosen" | "all") =>
    text(renderToStaticMarkup(createElement(BatchArticlesControl, { initial: { mode, websites: [], updatedBy: null, updatedAt: null }, estimate })));

  it("says what it does, what it does not, and what an article costs three ways", () => {
    const html = render("off");
    expect(html).toContain("Off. No website uses it.");
    expect(html).toContain("after a website's first, are sent to Claude at half price. They can take a few hours to finish.");
    expect(html).toContain("stay fast at the normal price");
    expect(html).toContain("No change to the models, the prompts, the checks or the pictures.");
    expect(html).toContain("The other services cost the same.");
    expect(html).toContain("A step still waiting after 2 hours");
    expect(html).toContain("After 8 hours the whole article goes on at the normal price.");
    expect(html).toContain("As now Lower cost Lower cost + half price");
    expect(html).toContain(`Paid plan ${usdText(estimate.paid.usualUsd)} ${usdText(estimate.paid.lowerUsd)} ${usdText(estimate.paid.batchedUsd)}`);
    expect(html).toContain(`Free plan ${usdText(estimate.free.usualUsd)} ${usdText(estimate.free.lowerUsd)} ${usdText(estimate.free.batchedUsd)}`);
    expect(html).toContain("10% of them taken to be sent again at the normal price");
  });
  it("shows the setting in force", () => {
    expect(render("all")).toContain("On for all websites.");
  });
});

describe("the cost of an article", () => {
  const at = new Date("2026-12-18T10:00:00Z");
  const row = (purpose: string, costUsd: number | null) => ({ at, purpose, costUsd, articleId: "a1", runId: "r1", outcome: "completed", costBasis: costUsd === null ? "unknown" : null });
  const cost = articleCost([row("article_body", 0.3), row("article_header", 0.2), row("article_evidence_check", null)], { id: "a1", current: true })!;

  it("in a list: the total, what has no cost, and 'Not recorded' for an older one", () => {
    const cell = (articleId: string, costs: Map<string, typeof cost> | null = new Map([["a1", cost]])) => text(renderToStaticMarkup(createElement(ArticleCostCell, { costs, articleId })));
    expect(cell("a1")).toContain("$0.50");
    expect(cell("a1")).toContain("1 call without a cost");
    expect(cell("old")).toContain("Not recorded");
    expect(cell("a1", null)).toContain("Unavailable");
  });
  it("on its page: each part, and never $0 for a missing cost", () => {
    const html = text(renderToStaticMarkup(createElement(ArticleCostBox, { cost, setup: { measuredUsd: 0.25, estimatedUsd: 0, unknownCalls: 0 } })));
    for (const label of ["Research", "Writing", "Checks", "Corrections", "Images", "1 picture made", "HTML banners and graphics", "Other", "Total"]) expect(html).toContain(label);
    expect(html).toContain("Checks Not recorded");
    expect(html).toContain("Not included: analysing this website and planning its topics, $0.25");
    expect(text(renderToStaticMarkup(createElement(ArticleCostBox, { cost: null })))).toContain("Not recorded. This article is older than the cost records");
  });
  it("shows the banner words apart from the graphics, and $0 with 'reused' when they were saved words", () => {
    const made = articleCost([row("article_body", 0.3), row("article_banner_text", 0.006), row("article_visual_blocks", 0.01)], { id: "a1", current: true })!;
    const madeHtml = text(renderToStaticMarkup(createElement(ArticleCostBox, { cost: made })));
    expect(madeHtml).toContain("HTML banners and graphics $0.02");
    expect(madeHtml).toContain("Banner words $0.006");
    expect(madeHtml).toContain("Graphics $0.01");
    expect(madeHtml).not.toContain("reused");
    const reused = articleCost([row("article_body", 0.3), row("article_visual_blocks", 0.01)], { id: "a1", current: true, bannerWordsReused: true })!;
    const reusedHtml = text(renderToStaticMarkup(createElement(ArticleCostBox, { cost: reused })));
    expect(reusedHtml).toContain("Banner words reused, no new call $0.00");
    expect(reusedHtml).toContain("Graphics $0.01");
  });
});
