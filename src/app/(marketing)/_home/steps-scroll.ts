/**
 * "Be ready before your next coffee." - the scroll rules of the step-34
 * design (repget-step-34-graphite-backlink.html, steps 16 and 17), as pure
 * functions so they can be tested without a browser. steps-motion.tsx reads
 * the page and applies them.
 *
 * Desktop (wider than 800px) with room for the steps row under the header:
 * the section pins for `travel` pixels of scroll while a progress rail
 * fills and the active step moves 1 -> 2 -> 3 (the client's zoho.com/mail
 * effect). One deliberate wheel gesture moves one step. Narrower, or a window
 * too short, or reduced motion: nothing pins, the rail just follows the
 * scroll.
 *
 * NEVER STUCK: the wheel is only taken inside the pinned stretch (and on the
 * gesture that enters it); the last step lets the next gesture out at once,
 * at both ends; a trackpad's long stream of small events is a new gesture
 * after a short pause, a change of direction or MAX_GESTURE_MS; keyboard,
 * touch and scrollbar scrolling are never intercepted (the rail follows the
 * native scroll position).
 */

/** Wider than this, the section can pin (the design's `innerWidth>800`). */
export const PIN_MIN_WIDTH = 800;
/** A wheel event this long after the previous one starts a new gesture. */
export const GESTURE_GAP_MS = 210;
/** A gesture that never pauses (a trackpad's momentum) counts as a new one after this long. */
export const MAX_GESTURE_MS = 650;
/** Where each step rests, as fractions of the pinned travel. */
export const STOPS = [0, 0.5, 0.86] as const;

/** How far the pinned section travels: the design's clamp(360, 56% of the window, 520). */
export function setupTravel(viewportHeight: number): number {
  return Math.round(Math.max(360, Math.min(520, viewportHeight * 0.56)));
}

/**
 * Whether the section pins: a desktop width, motion allowed, and the steps
 * row with its button (the stage less its heading, `headHeight`) fits under
 * the header. The design only pinned when the WHOLE stage fitted, which at
 * 1440x900 with the offer bar above the header, at 1536x730, 1366x660 or
 * 1920x960 it does not, so it never pinned there (live check, 2026-12-09).
 * A stage taller than the room tucks its heading under the header while
 * pinned (stickyTop); the heading has been read on the way in.
 */
export function canPin({
  width,
  viewportHeight,
  pinTop,
  stageHeight,
  headHeight,
  reduced,
}: {
  width: number;
  viewportHeight: number;
  pinTop: number;
  stageHeight: number;
  headHeight: number;
  reduced: boolean;
}): boolean {
  return width > PIN_MIN_WIDTH && !reduced && stageHeight - headHeight <= viewportHeight - pinTop - 4;
}

/**
 * Where the pinned stage sticks: just under the header when it fits (the
 * design), else with its bottom on the bottom of the window, so the steps
 * and the button stay in view and only the top of the heading goes under
 * the header.
 */
export function stickyTop({ viewportHeight, pinTop, stageHeight }: { viewportHeight: number; pinTop: number; stageHeight: number }): number {
  return Math.round(Math.min(pinTop, viewportHeight - stageHeight));
}

export type StepState = { progress: number; active: number };

/** Pinned: `sceneTop` is the section's top in the window, `top` where it sticks (stickyTop). Holds step 1, advances, then dwells on 3. */
export function pinnedState(sceneTop: number, top: number, travel: number): StepState {
  const t = Math.max(0, Math.min(1, (top - sceneTop) / travel));
  const progress = Math.max(0, Math.min(1, (t - 0.12) / 0.68));
  return { progress, active: t < 0.3 ? 0 : t < 0.64 ? 1 : 2 };
}

/** Narrow screens: the rail fills as the numbers pass 51% of the window. `points` are the numbers' centres in the window. */
export function railState(points: [number, number, number], viewportHeight: number): StepState {
  const focus = viewportHeight * 0.51;
  const progress = Math.max(0, Math.min(1, (focus - points[0]) / Math.max(1, points[2] - points[0])));
  return { progress, active: focus >= points[2] ? 2 : focus >= points[1] ? 1 : 0 };
}

/** A desktop window too short to pin: progress by the stage's place in the window. */
export function shortDesktopState(stageTop: number, stageHeight: number, viewportHeight: number): StepState {
  const progress = Math.max(0, Math.min(1, (viewportHeight * 0.55 - stageTop) / Math.max(1, stageHeight + viewportHeight * 0.1)));
  return { progress, active: progress < 0.34 ? 0 : progress < 0.67 ? 1 : 2 };
}

/** The wheel's memory between events. */
export type WheelMemory = { last: number; dir: number; consumed: boolean; since: number };

export const FRESH_WHEEL: WheelMemory = { last: -Infinity, dir: 0, consumed: false, since: 0 };

export type WheelDecision =
  /** Not ours: the browser scrolls as usual. */
  | { kind: "pass" }
  /** Ours, already used by this gesture: swallow it so momentum does not skip a step. */
  | { kind: "hold" }
  /** Jump to `top` (a step, or just out of the section). */
  | { kind: "go"; top: number };

/**
 * One wheel event, the design's step 17. `y` is window.scrollY, `start` the
 * scroll position where the section pins, `deltaY` in pixels.
 */
export function wheelStep(
  memory: WheelMemory,
  event: { now: number; deltaY: number; y: number; start: number; travel: number },
): { decision: WheelDecision; memory: WheelMemory } {
  const { now, deltaY, y, start, travel } = event;
  const dir = Math.sign(deltaY);
  if (dir === 0) return { decision: { kind: "pass" }, memory };
  const fresh = now - memory.last > GESTURE_GAP_MS || dir !== memory.dir || now - memory.since > MAX_GESTURE_MS;
  let next: WheelMemory = {
    last: now,
    dir,
    consumed: fresh ? false : memory.consumed,
    since: fresh ? now : memory.since,
  };

  const end = start + travel;
  const stops = STOPS.map((s) => start + travel * s);
  const inScene = y >= start - 3 && y <= end + 3;
  const enteringDown = y < start - 3 && y + deltaY >= start;
  const enteringUp = y > end + 3 && y + deltaY <= end;
  if (!inScene && !enteringDown && !enteringUp) return { decision: { kind: "pass" }, memory: next };

  // At either end, a fresh gesture leaves the section at once: no extra catch, no timer.
  const leavingDown = dir > 0 && y >= stops[2] - 3 && inScene && !enteringUp;
  const leavingUp = dir < 0 && y <= start + 3 && inScene && !enteringDown;
  if (!next.consumed && (leavingDown || leavingUp)) {
    next = { ...next, consumed: true };
    const nudge = Math.max(28, Math.min(Math.abs(deltaY), 110));
    return { decision: { kind: "go", top: dir > 0 ? end + nudge : Math.max(0, start - nudge) }, memory: next };
  }
  if (next.consumed) return { decision: { kind: "hold" }, memory: next };

  next = { ...next, consumed: true };
  let top: number;
  if (enteringDown) top = stops[0];
  else if (enteringUp) top = stops[2];
  else if (dir > 0) top = stops.find((s) => s > y + 3) ?? stops[2];
  else top = [...stops].reverse().find((s) => s < y - 3) ?? stops[0];
  return { decision: { kind: "go", top }, memory: next };
}
