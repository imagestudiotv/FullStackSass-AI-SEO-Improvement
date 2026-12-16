import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DEC12_S2_COPY } from "@/lib/i18n/dec12-s2";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { getMessages } from "@/lib/i18n/messages";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";

/**
 * Planned Articles' 12 Dec page (the "Free 3-article flow" switch on), through
 * ResearchTabs as page.tsx renders it: the tab row is the design's alone
 * (13 Dec 2026), and the old Articles and Opportunities tabs live in List
 * view. The deep links still land: ?tab=articles (and &filter=ready, the
 * dashboard's publishing card and the lifecycle email) open List view on the
 * article list with that filter, ?tab=keywords on the Opportunities.
 */

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => createElement("a", { href, className }, children),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/articles/actions", () => ({ generateFromCalendarItem: vi.fn(), deleteArticle: vi.fn() }));
vi.mock("@/lib/keywords/actions", () => ({
  addKeywords: vi.fn(),
  deleteKeyword: vi.fn(),
  startResearch: vi.fn(),
  deleteCalendarItem: vi.fn(),
  updateCalendarItem: vi.fn(),
}));
vi.mock("@/lib/publishing/actions", () => ({ publishArticle: vi.fn() }));
vi.mock("@/lib/plans/free-plan-actions", () => ({ recordUpgradeClickAction: vi.fn() }));

import { ResearchTabs } from "./research-tabs";

const t = getMessages("en").app;
const pc = PUBLISHING_CENTER.en;
const page = DEC12_S2_COPY.en.page;

const calendar = [
  { id: "c1", title: "How to whiten teeth safely", targetKeyword: "whitening", intent: null, scheduledFor: new Date(), status: "planned", customInstructions: null, clusterName: null, difficulty: null, volume: null },
  { id: "c2", title: "Implants or bridges", targetKeyword: "implants", intent: null, scheduledFor: new Date(), status: "planned", customInstructions: null, clusterName: null, difficulty: null, volume: null },
];
const article = (id: string, title: string, status: string, calendarItemId: string | null = null) => ({
  id,
  title,
  status,
  calendarItemId,
  wordCount: 1200,
  language: "en",
  translationOf: null,
  createdAt: new Date(),
  publishedAt: null,
});
const articles = [
  article("a1", "How to whiten teeth safely", "approved", "c1"),
  article("a2", "A failed draft about veneers", "failed"),
  article("a3", "Our published guide to braces", "published"),
];
const byArticle = { a1: "approved", a3: "published" } as const;
const keywords = [
  { id: "k1", term: "teeth whitening cost", intent: "commercial", priorityScore: 7.5, volume: 900, difficulty: 20, clusterName: "Whitening" },
  { id: "k2", term: "dental implants price", intent: "transactional", priorityScore: 6.1, volume: 400, difficulty: 45, clusterName: "Implants" },
];

function render(initialTab?: "calendar" | "articles" | "keywords", initialFilter?: "ready" | "all" | "published") {
  return renderToStaticMarkup(
    createElement(ResearchTabs, {
      websiteId: "w1",
      queue: { counts: { approved: 1, review: 0, warning: 0, scheduled: 0, published: 1, planned: 1, writing: 0 }, byArticle },
      pc,
      initialTab,
      initialFilter,
      keywords: keywords as never,
      calendar: calendar as never,
      articles: articles as never,
      researching: false,
      monthUsedUp: false,
      keywordExamples: null,
      t: t.research,
      tCalendar: t.calendar,
      tCommon: t.common,
      tStatus: t.status,
      locale: "en",
      v3: { free: null, copy: DEC12_S2_COPY.en, last: DEC16_FREE_FLOW.en, research: true },
    }),
  );
}

/** The design's view tabs: label -> pressed. */
function views(html: string) {
  const row = html.slice(html.indexOf(`aria-label="${page.viewsLabel}"`), html.indexOf(`aria-label="${page.previousWeek}"`));
  return Object.fromEntries([...row.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>(.*?)<\/button>/g)].map((match) => [match[2].replace(/<[^>]+>/g, ""), match[1] === "true"]));
}

/** The article list's filter chip that is on. */
function articleFilterOn(html: string) {
  return /<button[^>]*aria-pressed="true"[^>]*data-filter="([a-z]+)"/.exec(html)?.[1] ?? null;
}

describe("Planned Articles (12 Dec page) - every old tab's function, in the design's parts", () => {
  it("opens on Calendar with only the design's tabs", () => {
    const html = render();
    expect(views(html)).toEqual({ [page.tabCalendar]: true, [page.tabList]: false, [page.tabUpcoming]: true, [page.tabMonth]: false });
  });

  it("keeps every article - failed and drafts too - with its filter and actions in List view", () => {
    const html = render();
    const section = html.slice(html.indexOf('id="planned-all-articles"'), html.indexOf('id="planned-topic-ideas"'));
    expect(section).toContain("A failed draft about veneers");
    expect(section).toContain("Our published guide to braces");
    expect(section).toContain(`aria-label="${pc.filterLabel}"`);
    expect(section).toContain('data-filter="ready"');
    expect(section).toContain(pc.publishNow);
    expect(section).toContain("Delete A failed draft about veneers");
    expect(articleFilterOn(section)).toBe("all");
  });

  it("keeps the Opportunities - add, remove, Refresh - after the articles", () => {
    const html = render();
    const section = html.slice(html.indexOf('id="planned-topic-ideas"'));
    expect(section).toContain("teeth whitening cost");
    expect(section).toContain(`aria-label="${t.research.addKeywordsLabel}"`);
    expect(section).toContain('aria-label="Remove dental implants price"');
    expect(section).toMatch(/<button[^>]*>.*?Refresh<\/button>/);
  });
});

describe("Planned Articles (12 Dec page) - deep links", () => {
  it("?tab=articles&filter=ready opens List view on the ready articles", () => {
    const html = render("articles", "ready");
    expect(views(html)[page.tabList]).toBe(true);
    expect(views(html)[page.tabCalendar]).toBe(false);
    const section = html.slice(html.indexOf('id="planned-all-articles"'), html.indexOf('id="planned-topic-ideas"'));
    expect(articleFilterOn(section)).toBe("ready");
    expect(section).toContain("How to whiten teeth safely");
    expect(section).not.toContain("Our published guide to braces");
  });

  it("?tab=articles opens List view on every article", () => {
    const html = render("articles");
    expect(views(html)[page.tabList]).toBe(true);
    expect(articleFilterOn(html.slice(html.indexOf('id="planned-all-articles"')))).toBe("all");
  });

  it("?filter=published alone opens the articles with that filter (page.tsx makes it tab=articles)", () => {
    const html = render("articles", "published");
    const section = html.slice(html.indexOf('id="planned-all-articles"'), html.indexOf('id="planned-topic-ideas"'));
    expect(articleFilterOn(section)).toBe("published");
    expect(section).toContain("Our published guide to braces");
    expect(section).not.toContain("A failed draft about veneers");
  });

  it("?tab=keywords opens List view with the Opportunities there", () => {
    const html = render("keywords");
    expect(views(html)[page.tabList]).toBe(true);
    expect(html).toContain('id="planned-topic-ideas"');
  });

  it("?tab=calendar opens Calendar", () => {
    expect(views(render("calendar"))[page.tabCalendar]).toBe(true);
  });
});
