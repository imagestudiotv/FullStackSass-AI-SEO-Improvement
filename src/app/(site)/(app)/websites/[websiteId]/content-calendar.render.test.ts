import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { ArticleRow } from "@/lib/articles/actions";
import type { QueueState } from "@/lib/articles/publishing-queue-state";
import { emptyCounts } from "@/lib/articles/publishing-queue-state";
import { getMessages } from "@/lib/i18n/messages";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";
import type { CalendarRow } from "@/lib/keywords/actions";

/**
 * Planned Articles as the publishing centre (client design, 2026-12-04,
 * repget-publishing-experience-v2.html): "No one is posting articles because
 * they don't understand ... where to find it." The calendar names what waits
 * on each day, the day list puts it first with Publish now on the card, the
 * Articles tab filters to it, and the banner counts it.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/articles/actions", () => ({ generateFromCalendarItem: vi.fn(), deleteArticle: vi.fn() }));
vi.mock("@/lib/keywords/actions", () => ({ deleteCalendarItem: vi.fn(), updateCalendarItem: vi.fn() }));
vi.mock("@/lib/publishing/actions", () => ({ publishArticle: vi.fn() }));

import { ArticleList } from "@/components/articles/article-list";
import { ContentCalendar } from "./content-calendar";
import { PlanBanner, planBannerText } from "./plan-banner";

const en = getMessages("en");
const pc = PUBLISHING_CENTER.en;
const SITE = "w1";

/** Noon today, local: the day the calendar opens on. */
function today(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
}

function item(id: string, title: string, scheduledFor: Date | null = today()): CalendarRow {
  return { id, title, targetKeyword: null, intent: "informational", scheduledFor, status: "planned", customInstructions: null, clusterName: null, difficulty: 20, volume: 300 };
}

function article(id: string, calendarItemId: string | null, status: string, title = id): ArticleRow {
  return { id, calendarItemId, title, slug: null, targetKeyword: null, wordCount: 1200, status, generationStep: null, error: null, updatedAt: new Date() };
}

/* One day: a topic, an approved article, one to review, another topic, one published. */
const calendar = [
  item("p1", "Planned topic one"),
  item("p2", "Review me"),
  item("p3", "Publish me"),
  item("p4", "Planned topic two"),
  item("p5", "Already live"),
];
const articles = [
  article("a2", "p2", "draft", "Review me"),
  article("a3", "p3", "draft", "Publish me"),
  article("a5", "p5", "published", "Already live"),
];
const byArticle: Record<string, QueueState> = { a2: "review", a3: "approved", a5: "published" };

function renderCalendar(rows = articles) {
  return renderToStaticMarkup(
    createElement(ContentCalendar, {
      websiteId: SITE,
      calendar,
      articles: rows,
      byArticle,
      heading: { title: en.app.research.plannedArticles, description: en.app.research.plannedHelp },
      pc,
      t: en.app.calendar,
      tCommon: en.app.common,
      locale: "en",
    }),
  );
}

describe("the calendar", () => {
  it("tags today's cell per state, in the design's order and words", () => {
    const html = renderCalendar();
    // The selected day: a pressed button with a label (the filter chips have none).
    const cell = html.match(/<button[^>]*aria-pressed="true" aria-label="[^"]*"[^>]*>.*?<\/button>/)?.[0] ?? "";
    const tags = [...cell.matchAll(/data-state="(\w+)"[^>]*>([^<]+)</g)].map((match) => [match[1], match[2]]);
    expect(tags).toEqual([
      ["approved", "1 to publish"],
      ["review", "1 to review"],
      ["published", "1 Published"],
      ["planned", "2 Planned"],
    ]);
    // Today in the accent's circle, the selected day outlined.
    expect(cell).toContain("bg-primary font-semibold text-primary-foreground");
    expect(cell).toContain("ring-primary");
  });

  it("lists the day what can be acted on first, with Publish now on the approved card", () => {
    const html = renderCalendar();
    const order = [...html.matchAll(/<article data-state="(\w+)"/g)].map((match) => match[1]);
    expect(order).toEqual(["approved", "review", "published", "planned", "planned"]);
    expect(html).toContain(pc.publishNow);
    expect(html).toContain(pc.stateHelp.approved);
    expect(html).toContain("Review &amp; publish");
    expect(html).toContain(`href="/websites/${SITE}/articles/a2"`);
    expect(html).toContain(pc.viewArticle);
    // Planned topics keep their controls.
    expect(html).toContain(en.app.common.write);
    expect(html).toContain(`aria-label="${en.app.calendar.changeTopic}"`);
    expect(html).toContain("5 articles");
  });

  it("offers the design's filters with their counts, All first, and a legend", () => {
    const html = renderCalendar();
    const chips = [...html.matchAll(/data-filter="(\w+)"[^>]*>([^<]+)<span[^>]*>(\d+)</g)].map((match) => [match[1], match[2], Number(match[3])]);
    expect(chips).toEqual([
      ["all", "All", 5],
      ["approved", "Ready to publish", 1],
      ["review", "Ready to review", 1],
      ["warning", "Needs attention", 0],
      ["scheduled", "Scheduled", 0],
      ["published", "Published", 1],
      ["planned", "Planned", 2],
      ["writing", "Writing", 0],
    ]);
    expect(html).toMatch(/data-filter="all"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-filter="all"/);
    expect(html).toContain(pc.today);
  });
});

describe("the link beside Published (client, 19 Dec 2026)", () => {
  const LIVE = "https://shop.test/blog/already-live/";
  const withLink = articles.map((row) => (row.id === "a5" ? { ...row, liveUrl: LIVE } : row));

  it("opens the article on the website from the calendar's day list", () => {
    const html = renderCalendar(withLink);
    expect(html).toMatch(new RegExp(`<a href="${LIVE}" target="_blank" rel="noopener noreferrer"`));
    expect(html).toContain(pc.viewLive);
    expect(html).not.toContain(pc.linkUnavailable);
  });

  it("says the link is not available when the address is not known, and nothing on other states", () => {
    const html = renderCalendar();
    expect(html.split(pc.linkUnavailable).length - 1).toBe(1);
    expect(html).not.toContain('target="_blank"');
  });
});

describe("the Articles tab", () => {
  const list = [
    article("a1", null, "draft", "Old review"),
    article("a3", "p3", "draft", "Publish me"),
    article("a5", "p5", "published", "Already live"),
    { ...article("t1", null, "draft", "Tradotto"), languageCode: "it" },
    article("a6", null, "failed", "Broken one"),
  ];
  const states: Record<string, QueueState> = { a1: "review", a3: "approved", a5: "published", a6: "warning" };
  const counts = { ...emptyCounts(), review: 1, approved: 1, published: 1, warning: 1 };

  function render(filter: "ready" | "all" | "warning", rows = list) {
    return renderToStaticMarkup(
      createElement(ArticleList, {
        websiteId: SITE,
        articles: rows,
        byArticle: states,
        counts,
        filter,
        onFilter: () => {},
        pending: false,
        busyId: null,
        onDelete: () => {},
        t: en.app.research,
        tStatus: en.app.status,
        pc,
      }),
    );
  }
  const rows = (html: string) => [...new Set([...html.matchAll(/data-article="(\w+)"/g)].map((match) => match[1]))];

  it("'Ready' shows ready to publish first, then to review, with their actions", () => {
    const html = render("ready");
    expect(rows(html)).toEqual(["a3", "a1"]);
    expect(html).toContain(pc.publishNow);
    expect(html).toContain("Review &amp; publish");
    expect(html).not.toContain("Already live");
  });

  it("'All articles' keeps every row, translations included, in the list's order", () => {
    expect(rows(render("all"))).toEqual(["a1", "a3", "a5", "t1", "a6"]);
  });

  it("links a published article to the website, on the phone list and in the table", () => {
    const live = "https://shop.test/blog/already-live/";
    const html = render("all", list.map((row) => (row.id === "a5" ? { ...row, liveUrl: live } : row)));
    expect(html.split(`href="${live}"`).length - 1).toBe(2);
    expect(render("all").split(pc.linkUnavailable).length - 1).toBe(2);
    expect(render("ready")).not.toContain(pc.linkUnavailable);
  });

  it("'Needs attention' offers Review issue", () => {
    const html = render("warning");
    expect(rows(html)).toEqual(["a6"]);
    expect(html).toContain(pc.reviewIssue);
  });

  it("counts each chip", () => {
    const html = render("ready");
    const chips = [...html.matchAll(/data-filter="(\w+)"[^>]*>([^<]+)<span[^>]*>(\d+)</g)].map((match) => [match[1], Number(match[3])]);
    expect(chips).toEqual([["ready", 2], ["approved", 1], ["review", 1], ["warning", 1], ["published", 1], ["all", 5]]);
  });
});

describe("the banner", () => {
  it("counts what waits, with attention when there is any", () => {
    const counts = { ...emptyCounts(), approved: 2, review: 1, warning: 1 };
    expect(planBannerText(counts, pc)).toEqual({
      title: "3 articles are waiting for your next action",
      line: "2 ready to publish · 1 ready to review · 1 need attention. Choose a completed article to review or publish.",
    });
    const html = renderToStaticMarkup(createElement(PlanBanner, { counts, pc, onReview: () => {}, showing: false }));
    expect(html).toContain(pc.queueCta);
    expect(html).toContain("bg-primary");
  });

  it("says so when nothing waits", () => {
    const counts = emptyCounts();
    expect(planBannerText(counts, pc).title).toBe(pc.bannerNone);
    expect(planBannerText({ ...counts, approved: 1 }, pc).title).toBe("1 article is waiting for your next action");
    const html = renderToStaticMarkup(createElement(PlanBanner, { counts, pc, onReview: () => {}, showing: false }));
    expect(html).toContain(pc.viewArticles);
    expect(html).not.toContain(pc.queueCta);
  });
});
