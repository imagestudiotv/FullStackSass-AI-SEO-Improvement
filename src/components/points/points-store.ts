import { useEffect, useSyncExternalStore } from "react";

import { visitAction } from "@/lib/points/actions";
import { POINTS_CHANGED_EVENT } from "@/lib/points/config";
import type { PointsSummary } from "@/lib/points/summary";

/**
 * The points as this page knows them, shared by the box in the side column,
 * the phone's compact card and the sheet it opens: one visit and one reading
 * for all of them. Browser code.
 */
type State = { status: "loading" | "ready" | "error" | "off"; summary: PointsSummary | null; /** Points the visit that opened the page earned. */ earned: number };

const START: State = { status: "loading", summary: null, earned: 0 };
let state: State = START;
let running: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  for (const tell of listeners) tell();
}

export function putPoints(summary: PointsSummary | null): void {
  if (summary) set({ ...state, status: "ready", summary });
}

export function readPoints(): Promise<void> {
  running ??= visitAction()
    .then((result) => {
      if (result) set({ status: "ready", summary: result.summary, earned: result.earned || state.earned });
      else set({ ...state, status: "off" });
    })
    .catch(() => set({ ...state, status: state.summary ? "ready" : "error" }))
    .finally(() => {
      running = null;
    });
  return running;
}

/** After a gesture: one reading for several in a row. */
function changed() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void readPoints(), 500);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function usePoints(): State {
  const current = useSyncExternalStore(
    subscribe,
    () => state,
    () => START,
  );
  useEffect(() => {
    window.addEventListener(POINTS_CHANGED_EVENT, changed);
    if (!started) {
      started = true;
      void readPoints();
    }
    return () => window.removeEventListener(POINTS_CHANGED_EVENT, changed);
  }, []);
  return current;
}
