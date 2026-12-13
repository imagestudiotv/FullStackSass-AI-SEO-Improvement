import { describe, expect, it } from "vitest";

import { buildEntries, dayKey, lookOf, monthDays, nextStep, overviewCounts, quotaSegments, weekStart } from "./planned-articles-model";

/** Planned Articles' pure parts (Daniel's design, 12 Dec 2026). */

const item = (id: string, scheduledFor: string | null, status = "planned") => ({ id, title: `Topic ${id}`, targetKeyword: `kw ${id}`, scheduledFor: scheduledFor ? new Date(scheduledFor) : null, status });

const calendar = [
  item("c1", "2026-12-10T09:00:00"),
  item("c2", "2026-12-13T09:00:00"),
  item("c3", "2026-12-14T09:00:00"),
  item("c4", "2026-12-15T09:00:00"),
  item("c5", "2026-12-16T09:00:00"),
  item("c6", null),
];
const articles = [{ id: "a1", status: "published", calendarItemId: "c1" }];

describe("lookOf", () => {
  it("maps the seven queue states onto the design's looks", () => {
    expect(lookOf("published")).toBe("published");
    for (const state of ["approved", "review", "warning", "scheduled"] as const) expect(lookOf(state)).toBe("ready");
    expect(lookOf("planned")).toBe("planned");
    expect(lookOf("writing")).toBe("planned");
  });
});

describe("buildEntries", () => {
  it("locks nothing on a paid website, in date order with undated last", () => {
    const entries = buildEntries(calendar, articles, { a1: "published" }, null);
    expect(entries.map((entry) => entry.id)).toEqual(["c1", "c2", "c3", "c4", "c5", "c6"]);
    expect(entries.some((entry) => entry.look === "locked")).toBe(false);
    expect(entries[0]).toMatchObject({ look: "published", articleId: "a1", started: true, day: "2026-12-10" });
    expect(entries[5]).toMatchObject({ day: null, date: null });
  });

  it("on Free, fills the slots left with the next topics by date and locks every later one", () => {
    const entries = buildEntries(calendar, articles, { a1: "published" }, { written: 1 });
    const looks = Object.fromEntries(entries.map((entry) => [entry.id, entry.look]));
    expect(looks).toEqual({ c1: "published", c2: "planned", c3: "planned", c4: "locked", c5: "locked", c6: "locked" });
  });

  it("locks every unwritten topic once the free articles are written, never a written one", () => {
    const entries = buildEntries(calendar, articles, { a1: "published" }, { written: 3 });
    expect(entries.filter((entry) => entry.look !== "locked").map((entry) => entry.id)).toEqual(["c1"]);
  });

  it("shows a topic being written by its keyword, as the calendar did", () => {
    const entries = buildEntries([item("c1", "2026-12-12T09:00:00")], [{ id: "a1", status: "generating", calendarItemId: "c1" }], { a1: "writing" }, null);
    expect(entries[0]).toMatchObject({ state: "writing", title: "kw c1", look: "planned", started: true });
  });
});

describe("the overview", () => {
  const entries = buildEntries(calendar, [...articles, { id: "a2", status: "approved", calendarItemId: "c2" }], { a1: "published", a2: "approved" }, { written: 2 });

  it("counts what the customer has, not the locked topics", () => {
    expect(overviewCounts(entries)).toEqual({ published: 1, ready: 1, planned: 1 });
  });

  it("fills one quota segment per free slot", () => {
    expect(quotaSegments(entries, 3)).toEqual(["done", "ready", "planned"]);
    expect(quotaSegments(buildEntries([], [], {}, { written: 0 }), 3)).toEqual(["empty", "empty", "empty"]);
  });

  it("offers the article ready to publish first, then the next planned one", () => {
    expect(nextStep(entries)).toMatchObject({ kind: "review", ready: 1, entry: { id: "c2" } });
    const planned = buildEntries(calendar, articles, { a1: "published" }, { written: 1 });
    expect(nextStep(planned)).toMatchObject({ kind: "write", entry: { id: "c2" } });
    expect(nextStep(buildEntries([calendar[0]], articles, { a1: "published" }, null))).toBeNull();
  });
});

describe("the month and the week", () => {
  it("lays a month out in whole weeks, Monday first", () => {
    const days = monthDays(new Date(2026, 11, 1));
    expect(days.length % 7).toBe(0);
    expect(dayKey(days[0])).toBe("2026-11-30");
    expect(dayKey(days.at(-1)!)).toBe("2027-01-03");
  });

  it("finds the Monday of a week", () => {
    expect(dayKey(weekStart(new Date(2026, 11, 13)))).toBe("2026-12-07");
    expect(dayKey(weekStart(new Date(2026, 11, 7)))).toBe("2026-12-07");
  });
});
