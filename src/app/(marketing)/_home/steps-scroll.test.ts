import { describe, expect, it } from "vitest";

import {
  FRESH_WHEEL,
  GESTURE_GAP_MS,
  MAX_GESTURE_MS,
  STOPS,
  canPin,
  pinnedState,
  railState,
  setupTravel,
  stickyTop,
  wheelStep,
  type WheelMemory,
} from "./steps-scroll";

/**
 * "Be ready before your next coffee." - when the section pins, how the rail
 * and the active step follow the scroll, and above all that the wheel lock
 * always lets go: one step per gesture, out at both ends, never stuck.
 */

const START = 3000;
const TRAVEL = 500;
const stops = STOPS.map((s) => START + TRAVEL * s);

/** Feeds a sequence of wheel events; returns each decision and where the page ends up. */
function wheel(events: { at: number; dy: number }[], y0: number) {
  let memory: WheelMemory = FRESH_WHEEL;
  let y = y0;
  const decisions = events.map(({ at, dy }) => {
    const step = wheelStep(memory, { now: at, deltaY: dy, y, start: START, travel: TRAVEL });
    memory = step.memory;
    if (step.decision.kind === "go") y = step.decision.top;
    if (step.decision.kind === "pass") y += dy;
    return step.decision.kind;
  });
  return { decisions, y };
}

describe("when the steps pin", () => {
  it("pins only on a desktop wider than 800px, with motion, when the steps row fits under the header", () => {
    const fits = { width: 1440, viewportHeight: 900, pinTop: 73, stageHeight: 813, headHeight: 303, reduced: false };
    expect(canPin(fits)).toBe(true);
    expect(canPin({ ...fits, width: 800 })).toBe(false);
    expect(canPin({ ...fits, reduced: true })).toBe(false);
    // Steps row and button (stage less heading) taller than the room under the header: no pin.
    expect(canPin({ ...fits, viewportHeight: 580 })).toBe(false);
  });

  it("pins at the common laptop sizes the whole-stage rule missed (stage heights measured 2026-12-10)", () => {
    // [width, window height, stage height, heading height]
    for (const [width, viewportHeight, stageHeight, headHeight] of [
      [1440, 900, 813, 303],
      [1600, 770, 691, 255],
      [1536, 730, 689, 255],
      [1366, 660, 643, 218],
      [1920, 960, 900, 354],
    ]) {
      expect(canPin({ width, viewportHeight, pinTop: 73, stageHeight, headHeight, reduced: false }), `${width}x${viewportHeight}`).toBe(true);
    }
  });

  it("sticks just under the header when the stage fits, else with its bottom on the window's bottom", () => {
    expect(stickyTop({ viewportHeight: 900, pinTop: 73, stageHeight: 813 })).toBe(73);
    expect(stickyTop({ viewportHeight: 770, pinTop: 73, stageHeight: 691 })).toBe(73);
    // 1536x730: 32px of the heading's top padding goes under the header; the steps and the button stay in view.
    expect(stickyTop({ viewportHeight: 730, pinTop: 73, stageHeight: 689 })).toBe(41);
  });

  it("measures progress from where the stage sticks", () => {
    expect(pinnedState(41, 41, TRAVEL)).toEqual({ progress: 0, active: 0 });
    expect(pinnedState(41 - TRAVEL, 41, TRAVEL)).toEqual({ progress: 1, active: 2 });
  });

  it("travels 56% of the window, between 360 and 520px", () => {
    expect(setupTravel(900)).toBe(504);
    expect(setupTravel(500)).toBe(360);
    expect(setupTravel(1400)).toBe(520);
  });
});

describe("the rail and the active step", () => {
  it("holds step 1, then moves to 2 and 3 as the pinned section travels", () => {
    expect(pinnedState(72, 72, TRAVEL)).toEqual({ progress: 0, active: 0 });
    expect(pinnedState(72 - TRAVEL * 0.5, 72, TRAVEL).active).toBe(1);
    expect(pinnedState(72 - TRAVEL * 0.86, 72, TRAVEL).active).toBe(2);
    expect(pinnedState(72 - TRAVEL, 72, TRAVEL)).toEqual({ progress: 1, active: 2 });
  });

  it("fills the vertical rail on a phone as the numbers pass the middle of the window", () => {
    expect(railState([600, 900, 1200], 800)).toEqual({ progress: 0, active: 0 });
    expect(railState([100, 400, 700], 800).active).toBe(1);
    expect(railState([-500, -200, 100], 800)).toEqual({ progress: 1, active: 2 });
  });
});

describe("the wheel: one step per gesture, never stuck", () => {
  it("lets the wheel alone outside the section", () => {
    expect(wheel([{ at: 0, dy: 100 }], 1000).decisions).toEqual(["pass"]);
    expect(wheel([{ at: 0, dy: -100 }], 6000).decisions).toEqual(["pass"]);
  });

  it("catches the gesture that enters from above on step 1, then moves one step per gesture", () => {
    const { decisions, y } = wheel(
      [
        { at: 0, dy: 120 }, // enters: lands on step 1
        { at: 50, dy: 120 }, // same gesture (momentum): held
        { at: 500, dy: 120 }, // a new gesture: step 2
        { at: 1000, dy: 120 }, // step 3
      ],
      START - 60,
    );
    expect(decisions).toEqual(["go", "hold", "go", "go"]);
    expect(y).toBe(stops[2]);
  });

  it("lets the next gesture out at the bottom at once, past the section", () => {
    const { decisions, y } = wheel([{ at: 0, dy: 100 }], stops[2]);
    expect(decisions).toEqual(["go"]);
    expect(y).toBeGreaterThan(START + TRAVEL);
    // And from there on the wheel is the browser's again.
    expect(wheel([{ at: 0, dy: 100 }], y + 1).decisions).toEqual(["pass"]);
  });

  it("lets the next gesture out at the top at once, above the section", () => {
    const { decisions, y } = wheel([{ at: 0, dy: -100 }], START);
    expect(decisions).toEqual(["go"]);
    expect(y).toBeLessThan(START);
  });

  it("goes back up one step per gesture, and enters from below on step 3", () => {
    const { decisions, y } = wheel(
      [
        { at: 0, dy: -100 }, // enters from below: step 3
        { at: 500, dy: -100 }, // step 2
        { at: 1000, dy: -100 }, // step 1
        { at: 1500, dy: -100 }, // out at the top
      ],
      START + TRAVEL + 50,
    );
    expect(decisions).toEqual(["go", "go", "go", "go"]);
    expect(y).toBeLessThan(START);
  });

  it("a change of direction is a new gesture straight away", () => {
    const { decisions } = wheel(
      [
        { at: 0, dy: 100 },
        { at: 30, dy: -100 },
      ],
      stops[1],
    );
    expect(decisions).toEqual(["go", "go"]);
  });

  it("never holds a trackpad's endless stream for long: it counts as a new gesture after MAX_GESTURE_MS", () => {
    // Small events every 16ms, never pausing long enough to end the gesture.
    const events = Array.from({ length: 200 }, (_, i) => ({ at: i * 16, dy: 4 }));
    const { decisions, y } = wheel(events, stops[0]);
    // It advanced through the steps and left the section, instead of being held forever.
    expect(y).toBeGreaterThan(START + TRAVEL);
    const goes = decisions.filter((d) => d === "go").length;
    expect(goes).toBeGreaterThanOrEqual(3);
    // Each "go" is at least MAX_GESTURE_MS after the previous one while inside.
    expect(GESTURE_GAP_MS).toBeLessThan(MAX_GESTURE_MS);
  });

  it("ignores a zero delta", () => {
    expect(wheel([{ at: 0, dy: 0 }], stops[1]).decisions).toEqual(["pass"]);
  });
});
