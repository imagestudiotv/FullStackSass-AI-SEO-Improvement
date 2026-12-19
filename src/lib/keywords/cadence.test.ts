import { describe, expect, it } from "vitest";

import { articlePace, articlesOnDay, dayIndex, DAYS_PER_MONTH, paceWindowStart, spreadDays, spreadDue, utcDayStart } from "./cadence";

const month = (perMonth: number) =>
  Array.from({ length: DAYS_PER_MONTH }, (_, day) => articlesOnDay(perMonth, day));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

describe("articlesOnDay", () => {
  it("spreads Scale's 100 over all 30 days, 3 or 4 a day (client, 2026-10-27)", () => {
    const days = month(100);
    expect(sum(days)).toBe(100);
    expect(new Set(days)).toEqual(new Set([3, 4]));
    expect(days.slice(0, 6)).toEqual([4, 3, 3, 4, 3, 3]);
  });

  it("keeps allowances that divide evenly at a fixed rate", () => {
    expect(new Set(month(60))).toEqual(new Set([2]));
    expect(new Set(month(90))).toEqual(new Set([3]));
  });

  it("gives a month's worth or fewer one a day, so they start at once", () => {
    expect(new Set(month(30))).toEqual(new Set([1]));
    expect(articlesOnDay(5, 0)).toBe(1);
    expect(articlesOnDay(0, 0)).toBe(1);
  });

  it("adds up to the allowance for any size over a month", () => {
    for (const perMonth of [31, 45, 75, 100, 101, 150, 299]) {
      expect(sum(month(perMonth))).toBe(perMonth);
    }
  });
});

describe("articlePace", () => {
  it("is one every seven days on Free, whatever the day", () => {
    expect(articlePace({ free: true, perMonth: 4 }, 0)).toEqual({ articles: 1, days: 7 });
    expect(articlePace({ free: true, perMonth: 4 }, 19)).toEqual({ articles: 1, days: 7 });
  });

  it("is one a day on Free in the Free 3-article flow: the flow decides when the next one comes", () => {
    expect(articlePace({ free: true, perMonth: 4, freeFlow: true }, 0)).toEqual({ articles: 1, days: 1 });
    expect(articlePace({ free: true, perMonth: 4, freeFlow: false }, 0)).toEqual({ articles: 1, days: 7 });
    // Paid plans never change with the switch.
    expect(articlePace({ free: false, perMonth: 30, freeFlow: true }, 3)).toEqual(articlePace({ free: false, perMonth: 30 }, 3));
  });

  it("is one a day for a paid plan of 30 a month or fewer, and without an article limit", () => {
    for (const perMonth of [-1, 1, 5, 10, 30]) {
      expect(articlePace({ free: false, perMonth }, 3)).toEqual({ articles: 1, days: 1 });
    }
  });

  it("spreads Starter's 8 over the month: one at once, then every 3 or 4 days (client, 2026-12-19)", () => {
    const due = (perMonth: number) => Array.from({ length: DAYS_PER_MONTH }, (_, day) => day).filter((day) => spreadDue(perMonth, day) > spreadDue(perMonth, day - 1) || day === 0);
    expect(due(8)).toEqual([0, 4, 8, 12, 15, 19, 23, 27]);
    // All of them by the 28th day, so February delivers what it sells; never more, in a 31-day month either.
    expect([27, 30, 40].map((day) => spreadDue(8, day))).toEqual([8, 8, 8]);
    expect(articlePace({ free: false, perMonth: 8, spread: true }, 13)).toEqual({ articles: 1, days: 4, spread: { due: 4, gapDays: 3, perMonth: 8 } });
    // Only when asked: another plan with 8 a month keeps one a day.
    expect(articlePace({ free: false, perMonth: 8 }, 13)).toEqual({ articles: 1, days: 1 });
  });

  it("lists Starter's days through a renewal: a month caught up three days apart, the next one on its own days", () => {
    const days = spreadDays({ gapDays: 3, perMonth: 8 }, { since: new Date("2027-01-04T10:00:00Z"), started: 6, last: new Date("2027-01-27T11:00:00Z") }, new Date("2027-01-27T12:00:00Z"), 6);
    expect(days.map((day) => day.toISOString().slice(0, 10))).toEqual(["2027-01-30", "2027-02-02", "2027-02-05", "2027-02-08", "2027-02-12", "2027-02-16"]);
    expect(spreadDays({ gapDays: 3, perMonth: 0 }, { since: new Date(), started: 0, last: null }, new Date(), 3)).toEqual([]);
  });

  it("is the plan's own daily share above 30 a month: Scale's 60 is two a day", () => {
    expect(articlePace({ free: false, perMonth: 60 }, 0)).toEqual({ articles: 2, days: 1 });
    expect(articlePace({ free: false, perMonth: 60 }, 29)).toEqual({ articles: 2, days: 1 });
    expect([0, 1, 2].map((day) => articlePace({ free: false, perMonth: 100 }, day).articles)).toEqual([4, 3, 3]);
  });

  it("counts in UTC calendar days, so a week after the 21st is the 28th from midnight", () => {
    const pace = articlePace({ free: true, perMonth: 4 }, 0);
    const started = new Date("2026-11-21T14:03:00Z");
    expect(paceWindowStart(pace, new Date("2026-11-27T23:59:00Z")) <= started).toBe(true);
    expect(paceWindowStart(pace, new Date("2026-11-28T06:00:00Z")) <= started).toBe(false);
    const daily = articlePace({ free: false, perMonth: 30 }, 0);
    expect(paceWindowStart(daily, new Date("2026-11-24T14:00:00Z"))).toEqual(new Date("2026-11-24T00:00:00Z"));
  });

  it("starts the day at midnight UTC", () => {
    expect(utcDayStart(new Date("2026-11-21T14:43:41Z")).toISOString()).toBe("2026-11-21T00:00:00.000Z");
    expect(utcDayStart(new Date("2026-11-21T00:00:00Z")).toISOString()).toBe("2026-11-21T00:00:00.000Z");
  });

  it("numbers the allowance month's days from its start", () => {
    const since = new Date("2026-11-21T18:30:00Z");
    expect(dayIndex(since, new Date("2026-11-21T23:00:00Z"))).toBe(0);
    expect(dayIndex(since, new Date("2026-11-22T01:00:00Z"))).toBe(1);
    expect(dayIndex(since, new Date("2026-11-20T01:00:00Z"))).toBe(0);
  });
});
