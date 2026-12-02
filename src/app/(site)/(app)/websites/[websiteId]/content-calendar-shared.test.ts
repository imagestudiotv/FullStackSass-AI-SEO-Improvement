import { describe, expect, it } from "vitest";

import { calendarCounts, dayLabel, monthLabel, weekdayNames } from "./content-calendar-shared";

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
