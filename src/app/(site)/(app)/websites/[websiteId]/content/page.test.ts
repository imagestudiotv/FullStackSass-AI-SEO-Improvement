import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { PageHeader } from "@/components/ui/page-header";
import { ResearchStatus } from "@/components/articles/research-status";
import { getMessages } from "@/lib/i18n/messages";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";

/**
 * Planned Articles opens with its heading, then the "Research before
 * writing" notice (outside review, 2026-11-27: the page had no heading and
 * opened on the notice).
 */

vi.mock("@/lib/tenant", () => ({
  requireWebsitePage: async (id: string) => ({ userId: "u1", access: "owner", site: { id, domain: "acme.com", status: "ready", organizationId: "o1" } }),
}));
vi.mock("@/lib/billing/require-plan", () => ({ requireWebsitePlan: async () => undefined }));
vi.mock("@/lib/i18n/app-locale", async () => {
  const { getMessages: messages } = await import("@/lib/i18n/messages");
  return { getAppMessages: async () => ({ locale: "it", t: messages("it") }) };
});
vi.mock("@/lib/articles/actions", () => ({ listArticles: async () => [] }));
const plan = vi.hoisted(() => ({ calendar: vi.fn(async (): Promise<unknown[]> => []) }));
const terms = vi.hoisted(() => ({ list: vi.fn(async (): Promise<unknown[]> => []) }));
vi.mock("@/lib/keywords/actions", () => ({ listKeywords: terms.list, listCalendar: plan.calendar }));
vi.mock("@/lib/keywords/replan", () => ({ articlesToPlan: async () => ({ usedUp: false }) }));
vi.mock("@/lib/keywords/research-state", () => ({ researchInFlight: () => false }));
vi.mock("@/lib/articles/research-types", () => ({ researchMode: () => "on" }));
vi.mock("@/lib/plans/free-publish-hold", () => ({ freePublishHold: async () => ({ held: false }) }));
vi.mock("../research-tabs", () => ({ ResearchTabs: () => null }));
/* Whether the website is on Starter (lib/usage.ts). */
const starter = vi.hoisted(() => ({ is: vi.fn(async () => false) }));
vi.mock("@/lib/usage", () => ({ isStarterWebsite: starter.is }));

/* The "Free 3-article flow" switch (lib/plans/free-flow-server.ts): off unless a test turns it on. */
const flow = vi.hoisted(() => ({
  enabled: vi.fn(async () => false),
  read: vi.fn(async (): Promise<unknown> => null),
}));
vi.mock("@/lib/plans/free-flow-server", () => ({ freeFlowEnabled: flow.enabled, readFreeFlow: flow.read }));

/* The publishing queue (lib/articles/publishing-queue.ts): its counts feed the banner, the tabs and the calendar. */
const queue = vi.hoisted(() => ({
  load: vi.fn(async (_id: string) => ({
    counts: { approved: 2, review: 1, warning: 1, scheduled: 0, published: 4, planned: 6, writing: 0 },
    ready: 3,
    written: 8,
    next: [],
    byArticle: { a1: "approved" },
  })),
}));
vi.mock("@/lib/articles/publishing-queue", () => ({ loadPublishingQueue: queue.load }));

import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";

import WebsiteContentPage from "./page";
import { ResearchTabs } from "../research-tabs";

type Search = Record<string, string | string[] | undefined>;

async function tabsProps(searchParams?: Search) {
  const page = (await WebsiteContentPage({
    params: Promise.resolve({ websiteId: "w1" }),
    searchParams: Promise.resolve(searchParams ?? {}),
  } as never)) as ReactElement<{ children: ReactNode }>;
  const children = (Array.isArray(page.props.children) ? page.props.children : [page.props.children]).filter(isValidElement) as ReactElement<Record<string, unknown>>[];
  const tabs = children.find((child) => child.type === ResearchTabs);
  if (!tabs) throw new Error("no ResearchTabs");
  return tabs.props;
}

describe("Planned Articles", () => {
  it("starts with the page heading in the reader's language, the research notice under it", async () => {
    const page = (await WebsiteContentPage({ params: Promise.resolve({ websiteId: "w1" }) } as never)) as ReactElement<{ children: ReactNode }>;
    const children = (Array.isArray(page.props.children) ? page.props.children : [page.props.children]).filter(isValidElement) as ReactElement<Record<string, unknown>>[];
    expect(children[0].type).toBe(PageHeader);
    expect(children[0].props.title).toBe(getMessages("it").app.nav.plannedArticles);
    expect(children[1].type).toBe(ResearchStatus);
  });
});

describe("Planned Articles - the publishing centre (client design, 2026-12-04)", () => {
  it("hands the tabs the queue's counts and states, and the words in the reader's language", async () => {
    const props = await tabsProps();
    expect(queue.load).toHaveBeenCalledWith("w1");
    expect(props.queue).toEqual({
      counts: { approved: 2, review: 1, warning: 1, scheduled: 0, published: 4, planned: 6, writing: 0 },
      byArticle: { a1: "approved" },
    });
    expect(props.pc).toBe(PUBLISHING_CENTER.it);
    expect(props.initialTab).toBeUndefined();
    expect(props.initialFilter).toBeUndefined();
  });

  it("opens the Articles tab on Ready from ?tab=articles&filter=ready (the dashboard's link)", async () => {
    const props = await tabsProps({ tab: "articles", filter: "ready" });
    expect(props.initialTab).toBe("articles");
    expect(props.initialFilter).toBe("ready");
  });

  it("opens the Opportunities from ?tab=keywords, and the calendar from ?tab=calendar", async () => {
    expect((await tabsProps({ tab: "keywords" })).initialTab).toBe("keywords");
    expect((await tabsProps({ tab: "calendar" })).initialTab).toBe("calendar");
  });

  it("hands the 12 Dec page the same deep link (List view opens on it, research-tabs-v3.render.test.ts)", async () => {
    flow.enabled.mockResolvedValueOnce(true);
    flow.read.mockResolvedValueOnce(null);
    const props = await tabsProps({ tab: "articles", filter: "ready" });
    expect(props.v3).not.toBeNull();
    expect(props.initialTab).toBe("articles");
    expect(props.initialFilter).toBe("ready");
  });

  it("opens Articles for a filter alone, and ignores values it does not know", async () => {
    expect((await tabsProps({ filter: "review" })).initialTab).toBe("articles");
    const odd = await tabsProps({ tab: "queue", filter: "everything" });
    expect(odd.initialTab).toBeUndefined();
    expect(odd.initialFilter).toBeUndefined();
  });

  it("still opens when the queue cannot be read: no counts, no states", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    queue.load.mockRejectedValueOnce(new Error("database down"));
    const props = await tabsProps();
    expect(props.queue).toEqual({
      counts: { approved: 0, review: 0, warning: 0, scheduled: 0, published: 0, planned: 0, writing: 0 },
      byArticle: {},
    });
  });
});

describe("Planned Articles on Starter (client, 2026-12-19)", () => {
  it("is the list without the calendar, whatever the switch, says so, and sends no topic names", async () => {
    starter.is.mockResolvedValueOnce(true);
    terms.list.mockResolvedValueOnce([{ id: "k1", term: "roof repair", clusterName: "Roofs" }]);
    const props = await tabsProps();
    expect(props.starter).toBe(true);
    expect(props.v3).toMatchObject({ free: null });
    expect(props.keywords).toEqual([{ id: "k1", term: "roof repair", clusterName: null }]);
  });

  it("changes nothing for any other plan", async () => {
    terms.list.mockResolvedValueOnce([{ id: "k1", term: "roof repair", clusterName: "Roofs" }]);
    const props = await tabsProps();
    expect(props.starter).toBe(false);
    expect(props.v3).toBeNull();
    expect(props.keywords).toEqual([{ id: "k1", term: "roof repair", clusterName: "Roofs" }]);
  });
});

describe("Planned Articles - the 12 Dec design (Free 3-article flow switch)", () => {
  it("keeps the page as it was while the switch is off", async () => {
    const props = await tabsProps();
    expect(props.v3).toBeNull();
  });

  it("hands a paid website the new page, without the old heading and notice", async () => {
    flow.enabled.mockResolvedValueOnce(true);
    flow.read.mockResolvedValueOnce(null);
    const page = (await WebsiteContentPage({ params: Promise.resolve({ websiteId: "w1" }) } as never)) as ReactElement<{ children: ReactNode }>;
    const children = (Array.isArray(page.props.children) ? page.props.children : [page.props.children]).filter(isValidElement) as ReactElement<Record<string, unknown>>[];
    expect(children.map((child) => child.type)).toEqual([ResearchTabs]);
    const v3 = children[0].props.v3 as { free: unknown; research: boolean; copy: { page: { eyebrow: string } } };
    expect(v3.free).toBeNull();
    expect(v3.research).toBe(true);
    expect(v3.copy.page.eyebrow).toBeTruthy();
  });

  it("hands a Free website its slots and why nothing new is written", async () => {
    flow.enabled.mockResolvedValueOnce(true);
    flow.read.mockResolvedValueOnce({ state: { kind: "waiting", written: 1, article: {} }, articles: [] });
    const props = await tabsProps();
    expect((props.v3 as { free: unknown }).free).toEqual({ written: 1, hold: "waiting", slots: 3, team: false });
  });

  it("says the RepGet team prepares the article when nothing waits on the customer", async () => {
    flow.enabled.mockResolvedValueOnce(true);
    flow.read.mockResolvedValueOnce({ state: { kind: "waiting", written: 1, article: null, inProgress: 1 }, articles: [{ id: "a", live: false, held: true }] });
    const props = await tabsProps();
    expect((props.v3 as { free: unknown }).free).toEqual({ written: 1, hold: "waiting", slots: 3, team: true });
  });

  it("hands the calendar the flow's days: the next free article tomorrow, not its stored day", async () => {
    flow.enabled.mockResolvedValueOnce(true);
    flow.read.mockResolvedValueOnce({ state: { kind: "tomorrow", written: 1, article: {} }, articles: [], startedAt: new Date() });
    plan.calendar.mockResolvedValueOnce([{ id: "c1", title: "Topic", targetKeyword: null, scheduledFor: new Date("2027-03-01T09:00:00Z"), status: "planned" }]);
    const props = await tabsProps();
    const [topic] = props.calendar as { scheduledFor: Date }[];
    expect(topic.scheduledFor.toISOString().slice(0, 10)).toBe(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
    expect((props.v3 as { last: unknown }).last).toBe(DEC16_FREE_FLOW.it);
  });

  it("falls back to the old page when the switch cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    flow.enabled.mockRejectedValueOnce(new Error("database down"));
    expect((await tabsProps()).v3).toBeNull();
  });
});
