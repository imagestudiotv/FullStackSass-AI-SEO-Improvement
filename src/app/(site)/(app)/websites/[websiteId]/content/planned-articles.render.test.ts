import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DEC12_S2_COPY } from "@/lib/i18n/dec12-s2";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { getMessages } from "@/lib/i18n/messages";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";

/**
 * Planned Articles in Daniel's design (repget-planned-articles-v3.html, 12 Dec
 * 2026), rendered headless: Free with 1 and 3 articles used, a paid website,
 * and a month with nothing in it. The dialog opens only in a browser.
 */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; className?: string }) => createElement("a", { href, ...rest }, children),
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

const sections = {
  articlesSection: { title: "Articles", help: "Every article", count: 1, waiting: 0, body: createElement("p", null, "the article list") },
  ideasSection: { title: "Opportunities", help: "Ranked by what you can win", count: 10, body: createElement("p", null, "the keywords panel") },
};

function render(
  free: FreeFlowView | null,
  options: { articles?: object[]; byArticle?: Record<string, string>; today?: Date; rows?: object[]; props?: Record<string, unknown> } = {},
) {
  return renderToStaticMarkup(
    createElement(PlannedArticles, {
      websiteId: "w1",
      locale: "en",
      calendar: (options.rows ?? calendar) as never,
      articles: (options.articles ?? [published]) as never,
      byArticle: (options.byArticle ?? { a1: "published" }) as never,
      free,
      copy,
      last: DEC16_FREE_FLOW.en,
      pc: PUBLISHING_CENTER.en,
      tCalendar: t.calendar,
      tCommon: t.common,
      research: true,
      ...sections,
      refresh: { label: "Refresh", busy: false, disabled: false, onClick: () => {} },
      today: options.today ?? TODAY,
      ...options.props,
    } as never),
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

  it("says the later free topics wait for the one before them, not for tomorrow", () => {
    const html = render({ written: 1, hold: "tomorrow", slots: 3 });
    expect(html).toContain(copy.page.heldTomorrow);
    expect(html).toContain(DEC16_FREE_FLOW.en.heldLater);
  });

  it("says the team prepares the last free article, and promises no other free one", () => {
    const html = render({ written: 3, hold: "used_up", slots: 3, team: true });
    expect(html).toContain(DEC16_FREE_FLOW.en.subTeamLast);
    expect(html).not.toContain(copy.page.subUsedUp);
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

  it("wires the actions: View article, Write now, the More menu and the plan's filter", () => {
    const html = render(null);
    expect(html).toContain('href="/websites/w1/articles/a1"');
    expect(html).toContain(copy.page.viewArticle);
    expect(html).toContain(copy.page.writeNow);
    expect(html).toContain(`aria-label="${copy.page.moreActions}"`);
    // The plan's state filter: in the calendar's controls and in the queue's head (shown where the calendar is not).
    expect(count(html, `aria-label="${PUBLISHING_CENTER.en.filterLabel}"`)).toBe(2);
    for (const state of ["approved", "review", "warning", "scheduled", "published", "planned", "writing"] as const) {
      expect(html).toContain(`<option value="${state}">${PUBLISHING_CENTER.en.state[state]}</option>`);
    }
  });
});

describe("Planned Articles - the tab row (13 Dec 2026: the design's alone)", () => {
  const tabRow = (html: string) => html.slice(html.indexOf(`aria-label="${copy.page.viewsLabel}"`), html.indexOf(`aria-label="${copy.page.previousWeek}"`));
  /** The row's tabs: label -> pressed. */
  const tabsOf = (html: string) =>
    Object.fromEntries([...tabRow(html).matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>(.*?)<\/button>/g)].map((match) => [match[2].replace(/<[^>]+>/g, ""), match[1] === "true"]));

  it("holds Calendar | List view, Upcoming | Month and the research marker, nothing else", () => {
    const row = tabRow(render(null));
    expect(Object.keys(tabsOf(render(null)))).toEqual([copy.page.tabCalendar, copy.page.tabList, copy.page.tabUpcoming, copy.page.tabMonth]);
    expect(row).toContain(copy.page.research);
    expect(row).not.toContain("Opportunities");
    expect(row).not.toContain("Refresh");
    expect(row).not.toContain("<select");
  });

  it("leaves the research marker out while research before writing is off", () => {
    expect(render(null, { props: { research: false } })).not.toContain(copy.page.research);
  });

  it("opens on Calendar, and on List view when asked (?tab=articles, ?tab=keywords)", () => {
    const pressed = (html: string, label: string) => tabsOf(html)[label];
    const calendarFirst = render(null);
    expect(pressed(calendarFirst, copy.page.tabCalendar)).toBe(true);
    expect(pressed(calendarFirst, copy.page.tabList)).toBe(false);
    const listFirst = render(null, { props: { initialView: "list", focus: "articles" } });
    expect(pressed(listFirst, copy.page.tabList)).toBe(true);
    expect(pressed(listFirst, copy.page.tabCalendar)).toBe(false);
    // The phone opens on Upcoming, the list, either way.
    expect(pressed(listFirst, copy.page.tabUpcoming)).toBe(true);
  });
});

describe("Planned Articles - List view's sections (the old Articles and Opportunities tabs)", () => {
  it("lists every article, then the Opportunities with Refresh in their head, after the queue", () => {
    const html = render(null);
    const queueAt = html.indexOf(copy.page.queueTitle);
    const articlesAt = html.indexOf('id="planned-all-articles"');
    const ideasAt = html.indexOf('id="planned-topic-ideas"');
    expect(queueAt).toBeGreaterThan(-1);
    expect(articlesAt).toBeGreaterThan(queueAt);
    expect(ideasAt).toBeGreaterThan(articlesAt);
    expect(html).toContain("the article list");
    expect(html).toContain("the keywords panel");
    expect(html.slice(ideasAt)).toMatch(/Opportunities <span[^>]*>\(10\)<\/span>/);
    expect(html.slice(ideasAt)).toMatch(/<button[^>]*>.*?Refresh<\/button>/);
  });

  it("names the articles waiting on the customer in the Articles head", () => {
    const html = render(null, { props: { articlesSection: { ...sections.articlesSection, waiting: 2 } } });
    expect(html).toContain(`2 ${PUBLISHING_CENTER.en.filterReady}`);
    expect(html).toContain("2 articles are waiting for your next action");
  });

  it("shows the plan's empty state in place of the calendar, the sections still after it", () => {
    const html = render(null, { rows: [], articles: [], byArticle: {}, props: { planEmpty: createElement("p", null, "build your plan") } });
    expect(html).toContain("build your plan");
    expect(html).not.toContain(copy.page.queueTitle);
    expect(html.indexOf("the article list")).toBeGreaterThan(html.indexOf("build your plan"));
  });

  it("disables Refresh while research runs, with its label", () => {
    const html = render(null, { props: { refresh: { label: "Looking…", busy: true, disabled: true, onClick: () => {} } } });
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-busy="true"[^>]*>.*?Looking…<\/button>/);
  });
});

describe("Planned Articles - the link beside Published (client, 19 Dec 2026)", () => {
  it("opens the article on the website, or says the link is not available", () => {
    const live = "https://shop.test/blog/whiten/";
    const html = render(null, { articles: [{ ...published, liveUrl: live }] });
    expect(html).toContain(`href="${live}" target="_blank" rel="noopener noreferrer"`);
    expect(html).not.toContain(PUBLISHING_CENTER.en.linkUnavailable);
    const unknown = render(null);
    expect(unknown).toContain(PUBLISHING_CENTER.en.linkUnavailable);
    expect(unknown).not.toContain('target="_blank"');
  });
});

describe("Planned Articles on Starter (client, 2026-12-19): a list, the calendar comes with Grow", () => {
  const html = () =>
    render(null, {
      rows: [...calendar, { ...row("c7", 1, "Next month's topic"), scheduledFor: new Date(2027, 0, 4, 9) }],
      props: { initialView: "list", calendarLocked: { label: "Campaign calendar, comes with Grow", href: "/billing?site=w1#plan" } },
    });

  it("draws no calendar, and its tab leads to the plans", () => {
    expect(html()).not.toContain("data-date=");
    const link = /<a[^>]*aria-label="Campaign calendar, comes with Grow"[^>]*>/.exec(html())?.[0];
    expect(link).toContain('href="/billing?site=w1#plan"');
    expect(html()).not.toContain(`${copy.page.tabMonth}</button>`);
  });

  it("lists every topic from this month on, next month's included", () => {
    expect(html()).toContain("Next month&#x27;s topic");
    expect(render(null, { rows: [...calendar, { ...row("c7", 1, "Next month's topic"), scheduledFor: new Date(2027, 0, 4, 9) }] })).not.toContain("Next month&#x27;s topic");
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
          last: DEC16_FREE_FLOW[locale],
          pc: PUBLISHING_CENTER[locale],
          tCalendar: getMessages(locale).app.calendar,
          tCommon: getMessages(locale).app.common,
          research: true,
          refresh: { label: "R", busy: false, disabled: false, onClick: () => {} },
          today: TODAY,
        }),
      );
      expect(html).toContain(DEC12_S2_COPY[locale].page.title);
      expect(html).toContain(DEC12_S2_COPY[locale].page.quotaTitle);
    }
  });
});
