import { describe, expect, it } from "vitest";

import {
  FREE_FLOW_MAX_ARTICLES,
  freeFlowState,
  isFlowHold,
  liveCheckDue,
  lockedEmailDays,
  lockedEmailDue,
  lockedSince,
  openTopicIds,
  utcDaysBetween,
  waitingStepDue,
  type FlowArticle,
} from "./free-flow";

/** The Free 3-article flow's rules (Daniel, 12 Dec 2026), without a database. */

const at = (iso: string) => new Date(iso);
const article = (id: string, createdAt: string, liveAt: string | null = null, live = liveAt !== null): FlowArticle => ({
  id,
  title: `Article ${id}`,
  createdAt: at(createdAt),
  live,
  liveAt: liveAt ? at(liveAt) : null,
});

describe("freeFlowState: the sequence", () => {
  const now = at("2026-12-12T15:00:00Z");

  it("lets the first article come as today", () => {
    expect(freeFlowState([], 0, now)).toEqual({ kind: "first", written: 0 });
  });

  it("holds the next one while a written article is not live: one waiting article holds the sequence", () => {
    const state = freeFlowState([article("a", "2026-12-10T08:00:00Z")], 0, now);
    expect(state.kind).toBe("waiting");
    expect(state.kind === "waiting" && state.article?.id).toBe("a");
  });

  it("writes the next one only the day after the last went live (UTC)", () => {
    const liveToday = freeFlowState([article("a", "2026-12-10T08:00:00Z", "2026-12-12T00:30:00Z")], 0, now);
    expect(liveToday.kind).toBe("tomorrow");
    const liveYesterday = freeFlowState([article("a", "2026-12-10T08:00:00Z", "2026-12-11T23:59:00Z")], 0, now);
    expect(liveYesterday).toEqual({ kind: "open", written: 1 });
  });

  it("continues late: an article published weeks later still opens the next one", () => {
    const state = freeFlowState([article("a", "2026-10-01T08:00:00Z", "2026-12-01T10:00:00Z")], 0, now);
    expect(state.kind).toBe("open");
  });

  it("treats an article live before that was recorded (no date) as live before today", () => {
    expect(freeFlowState([article("a", "2026-12-01T08:00:00Z", null, true)], 0, now).kind).toBe("open");
  });

  it("stops at three lifetime articles, deleted and in-progress ones included", () => {
    const two = [article("a", "2026-12-01T08:00:00Z", "2026-12-02T08:00:00Z"), article("b", "2026-12-03T08:00:00Z", "2026-12-04T08:00:00Z")];
    expect(freeFlowState(two, 0, now).kind).toBe("open");
    expect(freeFlowState(two, 1, now)).toMatchObject({ kind: "used_up", written: 3 });
    expect(freeFlowState(two, 0, now, 1)).toMatchObject({ kind: "used_up", written: 3 });
    expect(freeFlowState([article("a", "2026-12-01T08:00:00Z")], 2, now)).toMatchObject({ kind: "used_up", written: 3 });
    expect(FREE_FLOW_MAX_ARTICLES).toBe(3);
  });

  it("treats an article being written as waiting: no second one beside it, even after UTC midnight", () => {
    const first = freeFlowState([], 0, now, 1);
    expect(first).toEqual({ kind: "waiting", written: 1, article: null, inProgress: 1 });
    // The first went live two days ago and the second is being written: still waiting, not open.
    const second = freeFlowState([article("a", "2026-12-08T08:00:00Z", "2026-12-10T08:00:00Z")], 0, now, 1);
    expect(second).toMatchObject({ kind: "waiting", written: 2, article: null, inProgress: 1 });
  });

  it("does not start the unlock reminders while the third is still being written", () => {
    const two = [article("a", "2026-12-01T08:00:00Z", "2026-12-02T08:00:00Z"), article("b", "2026-12-03T08:00:00Z", "2026-12-04T08:00:00Z")];
    const writing = freeFlowState(two, 0, now, 1);
    expect(writing).toMatchObject({ kind: "used_up", written: 3, waiting: null, inProgress: 1 });
    expect(lockedSince(writing)).toBeNull();
    const done = freeFlowState([...two, article("c", "2026-12-05T08:00:00Z", "2026-12-06T08:00:00Z")], 0, now);
    expect(lockedSince(done)).toEqual(at("2026-12-06T08:00:00Z"));
  });

  it("names the last article and any still waiting once used up", () => {
    const state = freeFlowState(
      [article("c", "2026-12-05T08:00:00Z"), article("a", "2026-12-01T08:00:00Z", "2026-12-02T08:00:00Z"), article("b", "2026-12-03T08:00:00Z", "2026-12-04T08:00:00Z")],
      0,
      now,
    );
    expect(state).toMatchObject({ kind: "used_up", last: { id: "c" }, waiting: { id: "c" } });
  });

  it("does not ask the customer to publish an article still with the RepGet team, but still holds the next one", () => {
    const held = { ...article("a", "2026-12-12T08:00:00Z"), held: true };
    const state = freeFlowState([held], 0, now);
    expect(state).toEqual({ kind: "waiting", written: 1, article: null, inProgress: 1 });
  });

  it("asks about the customer's own waiting article, not one the team still has", () => {
    const team = { ...article("b", "2026-12-12T08:00:00Z"), held: true };
    const state = freeFlowState([article("a", "2026-12-10T08:00:00Z"), team], 0, now);
    expect(state).toMatchObject({ kind: "waiting", written: 2, article: { id: "a" }, inProgress: 1 });
  });

  it("keeps the unlock reminders back while the third article is still with the team", () => {
    const state = freeFlowState(
      [article("a", "2026-12-01T08:00:00Z", "2026-12-02T08:00:00Z"), article("b", "2026-12-03T08:00:00Z", "2026-12-04T08:00:00Z"), { ...article("c", "2026-12-12T08:00:00Z"), held: true }],
      0,
      now,
    );
    expect(state).toMatchObject({ kind: "used_up", written: 3, waiting: null, inProgress: 1 });
    expect(lockedSince(state)).toBeNull();
  });

  it("counts a held article that is already live as live", () => {
    const state = freeFlowState([{ ...article("a", "2026-12-01T08:00:00Z", "2026-12-02T08:00:00Z"), held: true }], 0, now);
    expect(state).toEqual({ kind: "open", written: 1 });
  });

  it("calls waiting, tomorrow and used_up holds; first and open are not", () => {
    expect(["waiting", "tomorrow", "used_up"].every((kind) => isFlowHold(kind as never))).toBe(true);
    expect(isFlowHold("first")).toBe(false);
    expect(isFlowHold("open")).toBe(false);
  });
});

describe("waitingStepDue: the reminders while an article waits", () => {
  const written = at("2026-12-01T18:00:00Z");

  it("sends day 0, 1, 3 and 7, by UTC day", () => {
    expect(waitingStepDue(written, at("2026-12-01T19:00:00Z"))).toBe(0);
    expect(waitingStepDue(written, at("2026-12-02T00:10:00Z"))).toBe(1);
    expect(waitingStepDue(written, at("2026-12-03T12:00:00Z"))).toBe(1);
    expect(waitingStepDue(written, at("2026-12-04T12:00:00Z"))).toBe(3);
    expect(waitingStepDue(written, at("2026-12-07T12:00:00Z"))).toBe(3);
    expect(waitingStepDue(written, at("2026-12-08T12:00:00Z"))).toBe(7);
  });

  it("sends only the latest step after a missed run, and nothing a week after the last", () => {
    expect(waitingStepDue(written, at("2026-12-10T12:00:00Z"))).toBe(7);
    expect(waitingStepDue(written, at("2026-12-15T12:00:00Z"))).toBe(7);
    expect(waitingStepDue(written, at("2026-12-16T12:00:00Z"))).toBeNull();
  });

  it("counts whole UTC days", () => {
    expect(utcDaysBetween(at("2026-12-01T23:59:00Z"), at("2026-12-02T00:01:00Z"))).toBe(1);
    expect(utcDaysBetween(at("2026-12-02T00:01:00Z"), at("2026-12-01T23:59:00Z"))).toBe(0);
  });
});

describe("lockedEmailDue: after the third article", () => {
  it("emails every 3 days for two weeks, then weekly, then stops", () => {
    const days = lockedEmailDays();
    expect(days.slice(0, 7)).toEqual([1, 4, 7, 10, 13, 20, 27]);
    expect(days.at(-1)).toBeLessThanOrEqual(84);
    for (let i = 1; i < days.length; i++) {
      const gap = days[i] - days[i - 1];
      expect(days[i] <= 14 ? gap === 3 : gap === 7).toBe(true);
    }
  });

  it("is due by number, the latest that has come, so one email per number", () => {
    const since = at("2026-12-01T10:00:00Z");
    expect(lockedEmailDue(since, at("2026-12-01T20:00:00Z"))).toBeNull();
    expect(lockedEmailDue(since, at("2026-12-02T08:00:00Z"))).toBe(1);
    expect(lockedEmailDue(since, at("2026-12-04T08:00:00Z"))).toBe(1);
    expect(lockedEmailDue(since, at("2026-12-05T08:00:00Z"))).toBe(2);
    // Missed days: still one number, the latest.
    expect(lockedEmailDue(since, at("2026-12-21T08:00:00Z"))).toBe(6);
    expect(lockedEmailDue(since, at("2027-03-30T08:00:00Z"))).toBeNull();
  });

  it("counts from when the last article went live, or a week after one left waiting", () => {
    const live = freeFlowState(
      [article("a", "2026-12-01T08:00:00Z", "2026-12-02T08:00:00Z"), article("b", "2026-12-03T08:00:00Z", "2026-12-04T08:00:00Z"), article("c", "2026-12-05T08:00:00Z", "2026-12-06T09:00:00Z")],
      0,
      at("2026-12-12T08:00:00Z"),
    );
    expect(lockedSince(live)).toEqual(at("2026-12-06T09:00:00Z"));
    const waiting = freeFlowState(
      [article("a", "2026-12-01T08:00:00Z", "2026-12-02T08:00:00Z"), article("b", "2026-12-03T08:00:00Z", "2026-12-04T08:00:00Z"), article("c", "2026-12-05T08:00:00Z")],
      0,
      at("2026-12-12T08:00:00Z"),
    );
    expect(lockedSince(waiting)).toEqual(at("2026-12-12T08:00:00Z"));
    expect(lockedSince({ kind: "open", written: 1 })).toBeNull();
  });
});

describe("liveCheckDue: how often a waiting article is looked for", () => {
  const written = at("2026-12-01T10:00:00Z");

  it("checks every run for three days", () => {
    expect(liveCheckDue(written, at("2026-12-01T13:15:00Z"))).toBe(true);
    expect(liveCheckDue(written, at("2026-12-04T03:15:00Z"))).toBe(true);
  });

  it("then once a day (the 09:15 UTC run) up to 30 days, then never", () => {
    expect(liveCheckDue(written, at("2026-12-10T06:15:00Z"))).toBe(false);
    expect(liveCheckDue(written, at("2026-12-10T09:15:00Z"))).toBe(true);
    expect(liveCheckDue(written, at("2026-12-10T12:15:00Z"))).toBe(false);
    expect(liveCheckDue(written, at("2027-01-05T09:15:00Z"))).toBe(false);
  });
});

describe("openTopicIds: the free slots on the calendar", () => {
  const planned = [
    { id: "t3", scheduledFor: "2026-12-15" },
    { id: "t1", scheduledFor: "2026-12-13" },
    { id: "t2", scheduledFor: new Date("2026-12-14") },
    { id: "t4", scheduledFor: null },
  ];

  it("keeps the next topics by date open, the rest locked", () => {
    expect([...openTopicIds(planned, 0)]).toEqual(["t1", "t2", "t3"]);
    expect([...openTopicIds(planned, 1)]).toEqual(["t1", "t2"]);
    expect([...openTopicIds(planned, 3)]).toEqual([]);
    expect([...openTopicIds(planned, 5)]).toEqual([]);
  });
});
