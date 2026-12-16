import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NAME_EVERY_MS, rotateNames } from "./rotating-name-timer";

/** The hero title's changing name: when it moves on, and when it stands still. */

class Page extends EventTarget {
  hidden = false;
}
class Reduced extends EventTarget {
  matches = false;
}

function setUp(matches = false) {
  const box = new EventTarget();
  const page = new Page();
  const reduced = new Reduced();
  reduced.matches = matches;
  const next = vi.fn();
  const stop = rotateNames({ box, page, reduced: reduced as unknown as MediaQueryList, next });
  return { box, page, reduced, next, stop };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("rotateNames", () => {
  it("moves on every 2.6 seconds", () => {
    const { next } = setUp();
    vi.advanceTimersByTime(NAME_EVERY_MS - 1);
    expect(next).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(next).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(NAME_EVERY_MS * 3);
    expect(next).toHaveBeenCalledTimes(4);
  });

  it("stands still under the pointer, then gives the name its full time again", () => {
    const { box, next } = setUp();
    vi.advanceTimersByTime(NAME_EVERY_MS - 100);
    box.dispatchEvent(new Event("mouseenter"));
    vi.advanceTimersByTime(NAME_EVERY_MS * 5);
    expect(next).not.toHaveBeenCalled();
    box.dispatchEvent(new Event("mouseleave"));
    vi.advanceTimersByTime(NAME_EVERY_MS - 1);
    expect(next).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("stands still while the tab is hidden, also when the pointer leaves meanwhile", () => {
    const { box, page, next } = setUp();
    page.hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    box.dispatchEvent(new Event("mouseenter"));
    box.dispatchEvent(new Event("mouseleave"));
    expect(vi.getTimerCount()).toBe(0);
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(NAME_EVERY_MS);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("never starts with reduced motion, and follows the setting when it changes", () => {
    const { reduced, next } = setUp(true);
    vi.advanceTimersByTime(NAME_EVERY_MS * 5);
    expect(next).not.toHaveBeenCalled();
    reduced.matches = false;
    reduced.dispatchEvent(new Event("change"));
    vi.advanceTimersByTime(NAME_EVERY_MS);
    expect(next).toHaveBeenCalledTimes(1);
    reduced.matches = true;
    reduced.dispatchEvent(new Event("change"));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves no timer and no listener behind", () => {
    const { box, page, reduced, next, stop } = setUp();
    stop();
    expect(vi.getTimerCount()).toBe(0);
    box.dispatchEvent(new Event("mouseleave"));
    page.dispatchEvent(new Event("visibilitychange"));
    reduced.dispatchEvent(new Event("change"));
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(NAME_EVERY_MS * 3);
    expect(next).not.toHaveBeenCalled();
  });
});
