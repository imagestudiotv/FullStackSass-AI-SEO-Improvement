import { describe, expect, it } from "vitest";

import { connectionStateOf } from "./connection-rules";
import {
  checkKindPost,
  cleanKindLink,
  cleanOpenTo,
  KIND_BODY_MAX,
  KIND_TITLE_MAX,
  opportunityTheme,
  parseTrend,
  pollClosed,
  pollEndsAt,
  readFeedFilter,
  readGrowthDetails,
  readTheme,
  trendPoints,
  type KindInput,
} from "./post-kinds";

const base = { title: "Meet Brightframe Studio", body: "We film weddings." };
const growth: KindInput = { kind: "growth", ...base, period: "January - June 2026", metrics: [{ name: "Visitors", value: "+40%" }], source: "Own records" };

describe("a post with its own fields", () => {
  it("needs a headline and a text, within the limits", () => {
    expect(checkKindPost({ kind: "intro", title: " ", body: "x" })).toEqual({ ok: false, error: "title" });
    expect(checkKindPost({ kind: "intro", title: "x", body: " \n " })).toEqual({ ok: false, error: "body" });
    expect(checkKindPost({ kind: "intro", title: "x".repeat(KIND_TITLE_MAX + 1), body: "x" })).toEqual({ ok: false, error: "too_long" });
    expect(checkKindPost({ kind: "intro", title: "x", body: "x".repeat(KIND_BODY_MAX + 1) })).toEqual({ ok: false, error: "too_long" });
  });

  it("keeps an introduction's known 'open to' only, and never a link", () => {
    const result = checkKindPost({ kind: "intro", ...base, openTo: ["networking", "spam", "new_clients", "networking"], link: "https://shop.example" });
    expect(result).toMatchObject({ ok: true, content: { link: null, details: { openTo: ["new_clients", "networking"] } } });
    expect(cleanOpenTo("networking")).toEqual([]);
  });

  it("needs a launch's address", () => {
    expect(checkKindPost({ kind: "launch", ...base })).toEqual({ ok: false, error: "link" });
    expect(checkKindPost({ kind: "launch", ...base, link: "javascript:alert(1)" })).toEqual({ ok: false, error: "link" });
    expect(checkKindPost({ kind: "launch", ...base, link: "shop.example/new" })).toMatchObject({ ok: true, content: { link: "https://shop.example/new" } });
    expect(cleanKindLink("https://user:secret@shop.example")).toBeNull();
  });

  it("needs an opportunity's category and location; the category picks the design", () => {
    expect(checkKindPost({ kind: "opportunity", ...base, location: "Worldwide" })).toEqual({ ok: false, error: "category" });
    expect(checkKindPost({ kind: "opportunity", ...base, category: "hiring" })).toEqual({ ok: false, error: "location" });
    expect(checkKindPost({ kind: "opportunity", ...base, category: "hiring", location: "Italy" })).toMatchObject({ ok: true, content: { opportunity: { category: "hiring", location: "Italy", theme: "hiring" } } });
    expect(opportunityTheme("partnerships")).toBe("signature");
    expect(readTheme("nope")).toBe("signature");
  });

  it("needs a growth story's period, one complete metric and its source", () => {
    expect(checkKindPost({ ...growth, period: "" })).toEqual({ ok: false, error: "period" });
    expect(checkKindPost({ ...growth, metrics: [{ name: "Visitors", value: "" }] })).toEqual({ ok: false, error: "metric" });
    expect(checkKindPost({ ...growth, metrics: [{ name: "Visitors", value: "5" }, { name: "Orders", value: "" }] })).toEqual({ ok: false, error: "metric_pair" });
    expect(checkKindPost({ ...growth, source: "" })).toEqual({ ok: false, error: "source" });
    expect(checkKindPost({ ...growth, trend: "4, many" })).toEqual({ ok: false, error: "trend" });
    expect(checkKindPost({ ...growth, trend: "4, 8, 6.5" })).toMatchObject({ ok: true, content: { details: { trend: [4, 8, 6.5], metrics: [{ name: "Visitors", value: "+40%" }] } } });
  });
});

describe("a growth story's chart", () => {
  it("is drawn from entered values only", () => {
    expect(parseTrend("")).toEqual([]);
    expect(parseTrend("12")).toBeNull();
    expect(parseTrend("1,,3")).toBeNull();
    expect(trendPoints([])).toBe("");
    expect(trendPoints([1, 3])).toBe("0.00 56.00 400.00 7.00");
    expect(trendPoints([5, 5]).split(" ")).toHaveLength(4);
  });

  it("leaves out stored details it does not know", () => {
    expect(readGrowthDetails(null)).toEqual({ period: "", metrics: [], trend: [], source: "" });
    expect(readGrowthDetails({ period: "2026", metrics: [{ name: "A" }, { name: "B", value: "2" }], trend: ["x", 1], source: 3 })).toEqual({ period: "2026", metrics: [{ name: "B", value: "2" }], trend: [], source: "3" });
  });
});

describe("poll times and the feed's filters", () => {
  const now = new Date("2026-12-16T10:00:00Z");
  it("close a poll after the offered times only", () => {
    expect(pollEndsAt(24, now)?.toISOString()).toBe("2026-12-17T10:00:00.000Z");
    expect(pollEndsAt(5, now)).toBeNull();
    expect(pollClosed(null, now)).toBe(false);
    expect(pollClosed(now, now)).toBe(true);
    expect(pollClosed(new Date(now.getTime() + 1), now)).toBe(false);
  });
  it("fall back to the whole feed", () => {
    expect(readFeedFilter("growth")).toBe("growth");
    expect(readFeedFilter("anything")).toBe("all");
  });
});

describe("how two businesses stand", () => {
  it("reads one row from either side; a decline shows only to the side that asked", () => {
    const row = (status: string) => ({ requesterProfileId: "a", status });
    expect(connectionStateOf(null, "a")).toBe("none");
    expect([connectionStateOf(row("pending"), "a"), connectionStateOf(row("pending"), "b")]).toEqual(["sent", "received"]);
    expect([connectionStateOf(row("accepted"), "a"), connectionStateOf(row("accepted"), "b")]).toEqual(["connected", "connected"]);
    expect([connectionStateOf(row("declined"), "a"), connectionStateOf(row("declined"), "b")]).toEqual(["declined", "none"]);
  });
});
