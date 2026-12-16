import { describe, expect, it } from "vitest";

import {
  flowDates,
  FREE_FLOW_MAX_ARTICLES,
  freeFlowState,
  isFlowHold,
  liveCheckDue,
  lockedBellDue,
  lockedEmailDays,
  lockedEmailDue,
  lockedSince,
  openTopicIds,
  remindFrom,
  rotateLocked,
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

/* The rules of 16 Dec 2026: the clock, the rotation, the calendar's days. */

describe("remindFrom: the day an article's reminders count from", () => {
  const waiting = { ...article("b", "2026-12-01T08:00:00Z"), readySince: at("2026-12-06T09:00:00Z") };

  it("is the RepGet team's approval, not the writing", () => {
    expect(remindFrom(waiting, [waiting])).toEqual(at("2026-12-06T09:00:00Z"));
    // Approved five days after the writing: day 0 of the reminders is the approval's day, and so on.
    expect(waitingStepDue(remindFrom(waiting, [waiting]), at("2026-12-06T12:00:00Z"))).toBe(0);
    expect(waitingStepDue(remindFrom(waiting, [waiting]), at("2026-12-07T12:00:00Z"))).toBe(1);
    expect(remindFrom(article("a", "2026-12-01T08:00:00Z"), [])).toEqual(at("2026-12-01T08:00:00Z"));
  });

  it("is the day the article before it went live, for a website that had two waiting", () => {
    const before = article("a", "2026-11-20T08:00:00Z", "2026-12-10T08:00:00Z");
    expect(remindFrom(waiting, [before, waiting])).toEqual(at("2026-12-10T08:00:00Z"));
  });

  it("is never before the switch, so an old article starts at day 0 on that day", () => {
    const old = article("a", "2026-09-01T08:00:00Z");
    const switched = at("2026-12-16T10:00:00Z");
    expect(remindFrom(old, [old], switched)).toEqual(switched);
    expect(waitingStepDue(remindFrom(old, [old], switched), at("2026-12-16T12:15:00Z"))).toBe(0);
    expect(liveCheckDue(remindFrom(old, [old], switched), at("2026-12-16T12:15:00Z"))).toBe(true);
  });

  it("moves the unlock reminders with it", () => {
    const three = [article("a", "2026-09-01T08:00:00Z", "2026-09-02T08:00:00Z"), article("b", "2026-09-03T08:00:00Z", "2026-09-04T08:00:00Z"), article("c", "2026-09-05T08:00:00Z", "2026-09-06T08:00:00Z")];
    const switched = at("2026-12-16T10:00:00Z");
    expect(lockedSince(freeFlowState(three, 0, switched), three, switched)).toEqual(switched);
    // The last one never published: a week after it was ready, when its own reminders are over.
    const left = [three[0], three[1], { ...article("c", "2026-12-17T08:00:00Z"), readySince: at("2026-12-19T08:00:00Z") }];
    expect(lockedSince(freeFlowState(left, 0, at("2026-12-20T08:00:00Z")), left, switched)).toEqual(at("2026-12-26T08:00:00Z"));
  });
});

describe("the unlock bell: another topic each day, and an end", () => {
  const since = at("2026-12-01T10:00:00Z");
  const plus = (days: number) => new Date(since.getTime() + days * 86_400_000);

  it("rings every day for 30 days, then weekly until day 84, then never", () => {
    for (let day = 0; day <= 30; day++) expect(lockedBellDue(since, plus(day)), String(day)).toBe(true);
    const later: number[] = [];
    for (let day = 31; day <= 200; day++) if (lockedBellDue(since, plus(day))) later.push(day);
    expect(later).toEqual([37, 44, 51, 58, 65, 72, 79]);
    expect(lockedBellDue(since, at("2026-11-30T10:00:00Z"))).toBe(false);
  });

  it("names the next locked topic each day, and starts again after the last", () => {
    const topics = ["a", "b", "c"];
    expect([0, 1, 2, 3, 4].map((day) => rotateLocked(topics, since, plus(day))[0])).toEqual(["a", "b", "c", "a", "b"]);
    expect(rotateLocked(topics, since, plus(1))).toEqual(["b", "c", "a"]);
    expect(rotateLocked(topics, null)).toEqual(topics);
    expect(rotateLocked([], since)).toEqual([]);
  });
});

describe("flowDates: the days the calendar shows", () => {
  const planned = ["t1", "t2", "t3", "t4", "t5"].map((id, i) => ({ id, scheduledFor: at(`2026-11-0${i + 1}T09:00:00Z`) }));
  const days = (map: Map<string, Date>) => Object.fromEntries([...map].map(([id, day]) => [id, day.toISOString().slice(0, 10)]));

  it("puts the next free article on tomorrow while one waits or just went live, then one a day", () => {
    const now = at("2026-12-16T08:00:00Z");
    for (const hold of ["waiting", "tomorrow"] as const) {
      expect(days(flowDates(planned, 1, hold, null, now))).toEqual({ t1: "2026-12-17", t2: "2026-12-18", t3: "2026-12-19", t4: "2026-12-20", t5: "2026-12-21" });
    }
  });

  it("puts it on today only while it may still be written today", () => {
    expect(days(flowDates(planned, 1, null, null, at("2026-12-16T08:00:00Z"))).t1).toBe("2026-12-16");
    expect(days(flowDates(planned, 1, null, null, at("2026-12-16T15:00:00Z"))).t1).toBe("2026-12-17");
  });

  it("gives tomorrow to the locked topic the bell names, once the free ones are written", () => {
    const since = at("2026-12-14T08:00:00Z");
    const now = at("2026-12-16T08:00:00Z");
    expect(rotateLocked(planned, since, now)[0].id).toBe("t3");
    expect(days(flowDates(planned, 3, "used_up", since, now))).toEqual({ t3: "2026-12-17", t4: "2026-12-18", t5: "2026-12-19", t1: "2026-12-20", t2: "2026-12-21" });
  });
});
