import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { PublishingQueue, QueueArticle } from "@/lib/articles/publishing-queue-state";
import { emptyCounts } from "@/lib/articles/publishing-queue-state";
import type { Locale } from "@/lib/i18n/config";
import { NUDGE_NEWEST_COPY } from "@/lib/i18n/dec16-live";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";

vi.stubGlobal("React", React);
// PublishNowButton's server action and router: only whether it is drawn matters here.
vi.mock("@/lib/publishing/actions", () => ({ publishArticle: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
// The reminder's server actions (its state is kept per person on the server).
vi.mock("@/lib/dashboard/publishing-nudge-actions", () => ({ dismissPublishingNudge: vi.fn(), snoozePublishingNudge: vi.fn() }));

import { PublishingCard, PublishingProgressCard, PublishingReminder, shortTitle } from "./publishing-center";
import { closedUntil, localDay, nextLocalMidnight, nudgeBottom, nudgeVisible, PublishingNudge, readySignature } from "./publishing-nudge";

const copy = PUBLISHING_CENTER.en;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");

function queueOf(next: QueueArticle[], extra: Partial<PublishingQueue["counts"]> = {}): PublishingQueue {
  const counts = { ...emptyCounts(), ...extra };
  for (const a of next) counts[a.state] += 1;
  return {
    counts,
    ready: counts.approved + counts.review,
    written: next.length + counts.published + counts.scheduled + counts.warning,
    next,
    byArticle: Object.fromEntries(next.map((a) => [a.id, a.state])),
  };
}

const card = (queue: PublishingQueue, canAct = true) =>
  renderToStaticMarkup(
    React.createElement(PublishingCard, { websiteId: "site", queue, copy, locale: "en", canAct, today: "2026-12-04" }),
  );

describe("the Home publishing card", () => {
  it("offers Publish now on an approved article, with Preview and the article's facts", () => {
    const html = card(queueOf([{ id: "a1", title: "Anniversary videos", state: "approved", plannedDay: "2026-12-04", volume: 20 }]));
    expect(html).toContain("1 article is ready for you");
    expect(html).toContain(copy.state.approved);
    expect(html).toContain(esc(copy.todays));
    expect(html).toContain("Anniversary videos");
    expect(html).toContain("20 searches/mo");
    expect(html).toContain(copy.publishNow);
    expect(html).not.toContain(esc(copy.reviewPublish));
    expect(html).toContain('href="/websites/site/articles/a1"');
    expect(html).toContain(esc("/websites/site/content?tab=articles&filter=ready"));
    expect(html).toContain(copy.inControl);
  });

  it("offers Review & publish on an article to review, and counts every ready article", () => {
    const html = card(
      queueOf([
        { id: "a2", title: "To read", state: "review", plannedDay: "2026-12-09", volume: null },
        { id: "a3", title: "Another", state: "review", plannedDay: null, volume: null },
      ]),
    );
    expect(html).toContain("2 articles are ready for you");
    expect(html).toContain(copy.state.review);
    expect(html).toContain("Planned 9 Dec");
    expect(html).toContain(esc(copy.reviewPublish));
    expect(html).not.toContain(copy.publishNow);
    expect(html).not.toContain("Another");
  });

  it("says all caught up when nothing waits", () => {
    const html = card(queueOf([], { published: 3 }));
    expect(html).toContain(esc(copy.caughtUpTitle));
    expect(html).toContain(copy.caughtUpBody);
    expect(html).toContain(copy.emptyNext);
    expect(html).not.toContain(copy.publishNow);
  });

  it("shows a viewer the article but no way to publish it", () => {
    const html = card(queueOf([{ id: "a1", title: "T", state: "approved", plannedDay: null, volume: null }]), false);
    expect(html).toContain(copy.preview);
    expect(html).not.toContain(copy.publishNow);
  });
});

describe("the Publishing progress card", () => {
  it("counts published and ready, and sends Review next to the top article", () => {
    const queue = queueOf([{ id: "a1", title: "T", state: "approved", plannedDay: null, volume: null }], { published: 1, review: 0 });
    const html = renderToStaticMarkup(React.createElement(PublishingProgressCard, { websiteId: "site", queue, copy, locale: "en" }));
    expect(html).toContain("1 published out of 2 written articles");
    expect(html).toContain("50%");
    expect(html).toContain(copy.reviewNext);
    expect(html).toContain('href="/websites/site/articles/a1"');
    expect(html).toContain('href="/websites/site/content"');
  });

  it("offers the plan when nothing is ready", () => {
    const html = renderToStaticMarkup(
      React.createElement(PublishingProgressCard, { websiteId: "site", queue: queueOf([]), copy, locale: "en" }),
    );
    expect(html).toContain(copy.nextActionNone);
    expect(html).not.toContain(copy.reviewNext);
    expect(html).toContain("0%");
  });
});

describe("the publishing reminder", () => {
  const ready = queueOf([{ id: "a1", title: "T", state: "approved", plannedDay: null, volume: null }]);

  it("is never drawn for a viewer", () => {
    expect(PublishingReminder({ websiteId: "site", queue: ready, copy, locale: "en", canAct: false })).toBeNull();
  });

  it("is not drawn when nothing is ready", () => {
    expect(PublishingReminder({ websiteId: "site", queue: queueOf([]), copy, locale: "en", canAct: true })).toBeNull();
  });

  it("names the article that became ready last, and opens it, in every language", () => {
    const article = (id: string, title: string, state: QueueArticle["state"], readyAt: string): QueueArticle => ({ id, title, state, plannedDay: null, volume: null, readyAt });
    const queue = queueOf([
      article("a1", "Older one", "approved", "2026-12-10T09:00:00Z"),
      article("a2", "Newest approved", "approved", "2026-12-15T09:00:00Z"),
      article("a3", "To review, newer still", "review", "2026-12-16T09:00:00Z"),
    ]);
    for (const [locale] of Object.entries(NUDGE_NEWEST_COPY) as [Locale, unknown][]) {
      const props = PublishingReminder({ websiteId: "site", queue, copy, locale, canAct: true })?.props as { body: string; href: string };
      expect(props.body).toContain("Newest approved");
      expect(props.body).not.toMatch(/[{}]/);
      expect(props.href).toBe("/websites/site/articles/a2");
    }
    const review = PublishingReminder({ websiteId: "site", queue: queueOf([article("a3", "To review", "review", "2026-12-16T09:00:00Z")]), copy, locale: "en", canAct: true });
    expect((review?.props as { body: string }).body).toBe("“To review” is written. Read it, and publish it when you are happy with it.");
    expect(shortTitle("word ".repeat(40)).length).toBeLessThanOrEqual(81);
    expect(shortTitle("word ".repeat(40))).toMatch(/word…$/);
  });

  it("is drawn for someone who can act, pointing at the top article", () => {
    const element = PublishingReminder({ websiteId: "site", queue: ready, copy, locale: "en", canAct: true });
    expect(element?.type).toBe(PublishingNudge);
    expect(element?.props).toMatchObject({ readyIds: ["a1"], approved: 1, review: 0, href: "/websites/site/articles/a1", serverHidden: false });
  });

  it("passes on that the person hid it on another device", () => {
    const element = PublishingReminder({ websiteId: "site", queue: ready, copy, locale: "en", canAct: true, serverHidden: true });
    expect(element?.props).toMatchObject({ serverHidden: true });
  });

  it("counts days and tomorrow in the viewer's own time zone", () => {
    const evening = new Date(2026, 11, 12, 23, 30);
    expect(localDay(evening)).toBe("2026-12-12");
    const midnight = nextLocalMidnight(evening);
    expect([midnight.getFullYear(), midnight.getMonth(), midnight.getDate(), midnight.getHours()]).toEqual([2026, 11, 13, 0]);
  });

  it("renders nothing on the server, so the first paint matches the client's", () => {
    const html = renderToStaticMarkup(
      React.createElement(PublishingNudge, { websiteId: "site", readyIds: ["a1"], approved: 1, review: 0, href: "/x", body: "b", copy }),
    );
    expect(html).toBe("");
  });

  it("hides for the rest of the day when snoozed; when closed, for a week and then until the ready set changes", () => {
    const sig = readySignature(["b", "a"]);
    expect(nudgeVisible({}, sig, "2026-12-04")).toBe(true);
    expect(nudgeVisible({ snoozedOn: "2026-12-04" }, sig, "2026-12-04")).toBe(false);
    expect(nudgeVisible({ snoozedOn: "2026-12-04" }, sig, "2026-12-05")).toBe(true);
    expect(nudgeVisible({ dismissed: readySignature(["a", "b"]) }, sig, "2026-12-04")).toBe(false);
    expect(nudgeVisible({ dismissed: readySignature(["a"]) }, sig, "2026-12-04")).toBe(true);
    const until = closedUntil(new Date(2026, 11, 4, 23, 30));
    expect(until).toBe("2026-12-12");
    const closed = { dismissed: readySignature(["a"]), closedUntil: until };
    expect(nudgeVisible(closed, sig, "2026-12-11")).toBe(false);
    expect(nudgeVisible(closed, sig, "2026-12-12")).toBe(true);
    expect(nudgeVisible(closed, readySignature(["a"]), "2026-12-12")).toBe(false);
  });
});

/** On a phone the reminder was drawn behind the bottom menu bar, "Remind me tomorrow" out of reach (tester, 2026-12-15). */
describe("where the publishing reminder sits", () => {
  it("never lower than 12px above the phone's bottom menu bar, else where the chat and the Set up badge leave room", () => {
    expect(nudgeBottom(23)).toBe("max(23px, calc(var(--app-bottom-nav-h, 0px) + 12px))");
    expect(nudgeBottom(164)).toBe("max(164px, calc(var(--app-bottom-nav-h, 0px) + 12px))");
  });
});
