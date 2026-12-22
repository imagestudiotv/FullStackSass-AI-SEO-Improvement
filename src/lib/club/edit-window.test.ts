import { describe, expect, it } from "vitest";

import { NETWORK_POST_EDIT_MINUTES } from "./config";
import { canEditPost, editMinutesLeft, editWindowEnd } from "./edit-window";

describe("the 30-minute edit window (22 Dec 2026)", () => {
  const published = new Date("2026-12-22T10:00:00Z");
  const after = (ms: number) => new Date(published.getTime() + ms);
  const MIN = 60 * 1000;

  it("is 30 minutes, counted from publishing", () => {
    expect(NETWORK_POST_EDIT_MINUTES).toBe(30);
    expect(editWindowEnd(published).toISOString()).toBe("2026-12-22T10:30:00.000Z");
    expect(editWindowEnd(published.toISOString()).toISOString()).toBe("2026-12-22T10:30:00.000Z");
  });

  it("is open until the last millisecond and closed at 30 minutes", () => {
    expect(canEditPost(published, published)).toBe(true);
    expect(canEditPost(published, after(30 * MIN - 1))).toBe(true);
    expect(canEditPost(published, after(30 * MIN))).toBe(false);
    expect(canEditPost(published, after(7 * 24 * 60 * MIN))).toBe(false);
    expect(canEditPost(published.toISOString(), after(10 * MIN))).toBe(true);
  });

  it("is closed for a missing or unreadable date", () => {
    expect(canEditPost(null, published)).toBe(false);
    expect(canEditPost(undefined, published)).toBe(false);
    expect(canEditPost("not a date", published)).toBe(false);
  });

  it("counts the minutes left, rounded up, and 0 once closed", () => {
    expect(editMinutesLeft(published, published)).toBe(30);
    expect(editMinutesLeft(published, after(50 * 1000))).toBe(30);
    expect(editMinutesLeft(published, after(29 * MIN + 55 * 1000))).toBe(1);
    expect(editMinutesLeft(published, after(30 * MIN))).toBe(0);
    expect(editMinutesLeft(null, published)).toBe(0);
  });
});
