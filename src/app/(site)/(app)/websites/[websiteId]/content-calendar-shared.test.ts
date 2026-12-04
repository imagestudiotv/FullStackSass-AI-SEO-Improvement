import { describe, expect, it } from "vitest";

import { calendarCounts, dayLabel, dayTags, itemState, monthLabel, stateCounts, stateFromStatus, weekdayNames } from "./content-calendar-shared";
import type { QueueState } from "@/lib/articles/publishing-queue-state";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";
import { plural } from "@/lib/i18n/format";

/** Live test 2026-11-29: an Italian calendar read "Mon … Sun" and "November 2026", and 12 drafts counted as published. */
describe("calendar names in the reader's language", () => {
  it("starts the week on Monday in every language", () => {
    expect(weekdayNames("en")).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    for (const locale of ["es", "fr", "it", "de", "ro"] as const) {
      const names = weekdayNames(locale);
      expect(names).toHaveLength(7);
      expect(names[0].toLowerCase()).toMatch(/^(lun|mo)/);
      expect(names).not.toEqual(weekdayNames("en"));
    }
  });

  it("names the month and the day in the account's language", () => {
    const november = new Date(2026, 10, 1);
    expect(monthLabel(november, "en")).toBe("November 2026");
    expect(monthLabel(november, "es").toLowerCase()).toContain("noviembre");
    expect(monthLabel(november, "it").toLowerCase()).toContain("novembre");
    expect(monthLabel(november, "de")).toContain("November");
    expect(dayLabel("2026-11-30", "en")).toBe("Monday 30 November");
    expect(dayLabel("2026-11-30", "fr").toLowerCase()).toContain("lundi");
  });
});

describe("calendarCounts", () => {
  it("counts drafts apart from published", () => {
    const items = Array.from({ length: 20 }, (_, i) => ({ id: `item-${i}` }));
    const articles = new Map<string, { status: string }>();
    items.slice(0, 4).forEach((item) => articles.set(item.id, { status: "published" }));
    items.slice(4, 16).forEach((item) => articles.set(item.id, { status: "draft" }));
    articles.set("item-16", { status: "queued" });
    articles.set("item-17", { status: "ready" });

    expect(calendarCounts(items, articles)).toEqual({
      published: 4,
      draft: 12,
      ready: 1,
      preparing: 0,
      generating: 1,
      queued: 2,
    });
  });
});

/* The publishing centre on the calendar (client design, 2026-12-04). */
describe("item states", () => {
  const articles = new Map([
    ["plan-1", { id: "a1", status: "draft" }],
    ["plan-2", { id: "a2", status: "published" }],
    ["plan-3", { id: "a3", status: "generating" }],
  ]);
  const byArticle: Record<string, QueueState> = { a1: "approved", a2: "published" };

  it("reads the queue's state, planned without an article, and the article's own status as a fallback", () => {
    expect(itemState("plan-1", articles, byArticle)).toBe("approved");
    expect(itemState("plan-2", articles, byArticle)).toBe("published");
    expect(itemState("plan-3", articles, byArticle)).toBe("writing");
    expect(itemState("plan-4", articles, byArticle)).toBe("planned");
  });

  it("never reads a fallback draft as published (live test 2026-11-29)", () => {
    expect(stateFromStatus("draft")).toBe("review");
    expect(stateFromStatus("ready")).toBe("review");
    expect(stateFromStatus("failed")).toBe("warning");
    expect(stateFromStatus("queued")).toBe("writing");
    expect(stateFromStatus("published")).toBe("published");
  });
});

describe("day tags", () => {
  const day: QueueState[] = ["planned", "review", "approved", "planned", "review", "warning", "published", "planned", "writing"];

  it("counts each state once, what waits on the customer first", () => {
    expect(dayTags(day)).toEqual([
      { state: "approved", count: 1 },
      { state: "review", count: 2 },
      { state: "warning", count: 1 },
      { state: "published", count: 1 },
      { state: "writing", count: 1 },
      { state: "planned", count: 3 },
    ]);
  });

  it("reads as the design's tags", () => {
    const pc = PUBLISHING_CENTER.en;
    const words = dayTags(day).map(({ state, count }) => plural(pc.dayTag[state], count));
    expect(words).toEqual(["1 to publish", "2 to review", "1 Issue", "1 Published", "1 Writing", "3 Planned"]);
    expect(plural(pc.dayTag.warning, 2)).toBe("2 Issues");
  });

  it("keeps only the filtered state, and nothing for a day without it", () => {
    expect(dayTags(day, "review")).toEqual([{ state: "review", count: 2 }]);
    expect(dayTags(day, "scheduled")).toEqual([]);
    expect(dayTags([], "all")).toEqual([]);
  });

  it("counts the filter bar across every item", () => {
    expect(stateCounts(day)).toEqual({ approved: 1, review: 2, warning: 1, scheduled: 0, published: 1, planned: 3, writing: 1 });
  });
});
