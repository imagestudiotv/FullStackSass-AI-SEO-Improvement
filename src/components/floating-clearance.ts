"use client";

import { useEffect, type RefObject } from "react";

/**
 * Room under the page for what floats over its bottom right: the "Set up"
 * badge (components/setup-tracker.tsx) and the publishing reminder
 * (components/dashboard/publishing-nudge.tsx). Tester, 2026-12-15: the badge
 * sat on the reminder's text, on "Stop suggestions for this website" and on an
 * article's Publishing panel, and on a phone the reminder sat behind the
 * bottom menu bar.
 *
 * Each floating part says how high it reaches from the bottom of the screen;
 * the highest (plus a gap) is the CSS variable --rg-float-clear on <html>,
 * which the dashboard's <main> keeps as its least bottom padding
 * (app/(site)/(app)/layout.tsx). So the last line of a page always scrolls
 * clear of them.
 */

/** Set on <html> while something floats: how far from the bottom the page must stay clear. */
export const FLOAT_CLEAR_VAR = "--rg-float-clear";

/**
 * Fired by a floating part after it moved or changed size, for the parts that
 * stack above it (the reminder above the "Set up" badge) to measure again:
 * a move by `bottom` changes no size, so a ResizeObserver never sees it.
 */
export const FLOATING_CHANGED_EVENT = "repget:floating-changed";

/** The "New website improvement" bubble beside the badge (components/opportunities/improvement-bubble.tsx). */
export const IMPROVEMENT_BUBBLE_SLOT = "improvement-bubble";

/** The "Set up" badge and panel, and the bubble beside it: what the reminder stacks above. */
export const SETUP_TRACKER_SELECTOR = `[data-slot="setup-tracker"], [data-slot="${IMPROVEMENT_BUBBLE_SLOT}"]`;

/** Between the page's last line and the highest floating part. */
const GAP = 16;

/** The page's least bottom room for these reaches (px from the bottom of the screen), or 0 when nothing floats. Pure, for tests. */
export function floatClearance(reaches: Iterable<number>, gap = GAP): number {
  let highest = 0;
  for (const reach of reaches) if (Number.isFinite(reach) && reach > highest) highest = reach;
  return highest > 0 ? Math.ceil(highest + gap) : 0;
}

const reaches = new Map<symbol, number>();

function apply() {
  const clearance = floatClearance(reaches.values());
  const style = document.documentElement.style;
  if (clearance > 0) style.setProperty(FLOAT_CLEAR_VAR, `${clearance}px`);
  else style.removeProperty(FLOAT_CLEAR_VAR);
}

/**
 * Counts `ref`'s element in the page's bottom room while `active`. `position`
 * is what moves it (its `bottom`), so a move measures again. Not drawn
 * (display: none, as the badge on a phone) counts as nothing.
 */
export function useFloatingClearance(ref: RefObject<HTMLElement | null>, active: boolean, position: unknown) {
  useEffect(() => {
    const element = ref.current;
    if (!active || !element) return;
    const key = Symbol("floating");
    const measure = () => {
      const box = element.getBoundingClientRect();
      if (box.height > 0) reaches.set(key, window.innerHeight - box.top);
      else reaches.delete(key);
      apply();
    };
    measure();
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(element);
    window.addEventListener("resize", measure);
    return () => {
      resize?.disconnect();
      window.removeEventListener("resize", measure);
      reaches.delete(key);
      apply();
    };
  }, [ref, active, position]);
}
