import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DEC12_S2_COPY } from "@/lib/i18n/dec12-s2";
import { getMessages } from "@/lib/i18n/messages";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";

/**
 * Planned Articles in Daniel's design (repget-planned-articles-v3.html, 12 Dec
 * 2026), rendered headless: Free with 1 and 3 articles used, a paid website,
 * and a month with nothing in it. The dialog opens only in a browser.
 */

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => createElement("a", { href, className }, children),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/articles/actions", () => ({ generateFromCalendarItem: vi.fn() }));
vi.mock("@/lib/keywords/actions", () => ({ updateCalendarItem: vi.fn(), deleteCalendarItem: vi.fn() }));
vi.mock("@/lib/publishing/actions", () => ({ publishArticle: vi.fn() }));
vi.mock("@/lib/plans/free-plan-actions", () => ({ recordUpgradeClickAction: vi.fn() }));

import { PlannedArticles, type FreeFlowView } from "./planned-articles";

const copy = DEC12_S2_COPY.en;
const t = getMessages("en").app;
const TODAY = new Date(2026, 11, 12, 10);

const row = (id: string, day: number | null, title = `Topic ${id}`) => ({
  id,
  title,
  targetKeyword: `kw ${id}`,
  intent: null,
  scheduledFor: day === null ? null : new Date(2026, 11, day, 9),
  status: "planned",
  customInstructions: null,
  clusterName: null,
  difficulty: null,
  volume: null,
});

const calendar = [row("c1", 10, "How to whiten teeth safely"), row("c2", 13, "Implants or bridges"), row("c3", 14), row("c4", 15), row("c5", 16), row("c6", 17, "A locked topic title")];
const published = { id: "a1", status: "published", calendarItemId: "c1", title: "How to whiten teeth safely" };

function render(free: FreeFlowView | null, options: { articles?: object[]; byArticle?: Record<string, string>; today?: Date; rows?: object[] } = {}) {
  return renderToStaticMarkup(
    createElement(PlannedArticles, {
      websiteId: "w1",
      locale: "en",
      calendar: (options.rows ?? calendar) as never,
      articles: (options.articles ?? [published]) as never,
      byArticle: (options.byArticle ?? { a1: "published" }) as never,
      free,
      copy,
      pc: PUBLISHING_CENTER.en,
      tCalendar: t.calendar,
      tCommon: t.common,
      research: true,
      section: "plan",
      onSection: () => {},
      tabs: { articles: "Articles", opportunities: "Opportunities", articlesCount: 1, keywordsCount: 10, waiting: 0 },
      refresh: { label: "Refresh", busy: false, disabled: false, onClick: () => {} },
      today: options.today ?? TODAY,
    }),
  );
}

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("Planned Articles - Free (3 publishing slots)", () => {
  it("opens with the design's head, the next step and the slots", () => {
    const html = render({ written: 1, hold: null, slots: 3 });
    expect(html).toContain('data-mode="free"');
    expect(html).toContain(copy.page.eyebrow.replace("&", "&amp;"));
    expect(html).toContain(copy.page.title);
    expect(html).toContain(copy.page.quotaTitle);
    // Every free slot is taken: the published article and the two topics planned in the others.
    expect(html).toContain("<b>3 / 3</b>");
    expect(html).toContain(copy.page.plannedNext);
    expect(html).toContain(copy.page.writeArticle);
  });

  it("keeps two topics open with one article written and locks the rest, quietly", () => {
    const html = render({ written: 1, hold: null, slots: 3 });
    expect(html).toContain("Implants or bridges");
    expect(html).toContain(copy.page.comingUp);
    expect(html).toContain("3 additional topics");
    // Two locked cards at first, "See all" for the rest.
    expect(count(html, "Unlock article: ")).toBe(2);
    expect(html).toContain("See all 3 planned topics");
    // A locked day's chip on the month reads "Publishing slot"; the title is in its label, for the dialog.
    expect(html).toContain(copy.page.slot);
    expect(html).toContain("Locked: A locked topic title");
  });

  it("holds Write now with the reason while the last article is not live", () => {
    const html = render({ written: 1, hold: "waiting", slots: 3 }, { articles: [{ ...published, status: "approved" }], byArticle: { a1: "approved" } });
    expect(html).toContain(copy.page.readyOne);
    expect(html).toContain(copy.page.subWaiting);
    expect(html).toContain(copy.page.heldWaiting);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*?Write now/);
  });

  it("offers Unlock more, not Write, once the free articles are written", () => {
    const html = render({ written: 3, hold: "used_up", slots: 3 });
    expect(html).toContain(copy.page.subUsedUp);
    expect(html).not.toContain(copy.page.writeArticle);
    expect(html).toContain("Unlock article: Implants or bridges");
    expect(count(html, "Unlock article: ")).toBe(2);
  });

  it("shows the empty month with the way back to today", () => {
    const html = render({ written: 0, hold: null, slots: 3 }, { today: new Date(2027, 2, 1), articles: [], byArticle: {} });
    expect(html).toContain(copy.page.emptyTitle);
    expect(html).toContain(copy.page.backToday);
  });
});

describe("Planned Articles - paid", () => {
  it("shows the metrics, never a lock or the slots", () => {
    const html = render(null);
    expect(html).toContain('data-mode="paid"');
    expect(html).toContain(copy.page.metricPublished);
    expect(html).not.toContain(copy.page.quotaTitle);
    expect(html).not.toContain("Unlock article: ");
    expect(html).toContain("A locked topic title");
  });

  it("wires the actions: View article, Write now, the More menu, filters, the other tabs and Refresh", () => {
    const html = render(null);
    expect(html).toContain('href="/websites/w1/articles/a1"');
    expect(html).toContain(copy.page.viewArticle);
    expect(html).toContain(copy.page.writeNow);
    expect(html).toContain(`aria-label="${copy.page.moreActions}"`);
    expect(html).toContain(`aria-label="${PUBLISHING_CENTER.en.filterLabel}"`);
    expect(html).toContain("Opportunities");
    expect(html).toContain("Refresh");
    expect(html).toContain(copy.page.research);
  });

  it("shows another tab's panel in place of the plan", () => {
    const html = renderToStaticMarkup(
      createElement(
        PlannedArticles,
        {
          websiteId: "w1",
          locale: "en",
          calendar: calendar as never,
          articles: [published] as never,
          byArticle: { a1: "published" },
          free: null,
          copy,
          pc: PUBLISHING_CENTER.en,
          tCalendar: t.calendar,
          tCommon: t.common,
          research: false,
          section: "keywords",
          onSection: () => {},
          tabs: { articles: "Articles", opportunities: "Opportunities", articlesCount: 1, keywordsCount: 10, waiting: 2 },
          refresh: { label: "Refresh", busy: false, disabled: false, onClick: () => {} },
          today: TODAY,
        },
        createElement("p", null, "the keywords panel"),
      ),
    );
    expect(html).toContain("the keywords panel");
    expect(html).not.toContain(copy.page.queueTitle);
  });
});

describe("Planned Articles - in every language", () => {
  it("renders the Free page in all six", () => {
    for (const locale of ["en", "es", "fr", "it", "de", "ro"] as const) {
      const html = renderToStaticMarkup(
        createElement(PlannedArticles, {
          websiteId: "w1",
          locale,
          calendar: calendar as never,
          articles: [published] as never,
          byArticle: { a1: "published" },
          free: { written: 1, hold: null, slots: 3 },
          copy: DEC12_S2_COPY[locale],
          pc: PUBLISHING_CENTER[locale],
          tCalendar: getMessages(locale).app.calendar,
          tCommon: getMessages(locale).app.common,
          research: true,
          section: "plan",
          onSection: () => {},
          tabs: { articles: "A", opportunities: "O", articlesCount: 1, keywordsCount: 1, waiting: 0 },
          refresh: { label: "R", busy: false, disabled: false, onClick: () => {} },
          today: TODAY,
        }),
      );
      expect(html).toContain(DEC12_S2_COPY[locale].page.title);
      expect(html).toContain(DEC12_S2_COPY[locale].page.quotaTitle);
    }
  });
});
