"use client";

import { useSyncExternalStore } from "react";

/**
 * What a post's client parts share on one page: whether it is saved (the
 * footer's bookmark and the "..." menu's Save / Remove from saved say the
 * same) and whether it has left the page (hidden from the feed, deleted).
 * A tiny store per page load; the server stays the source of truth.
 */

type State = { saved: Map<string, boolean>; gone: Set<string> };

const state: State = { saved: new Map(), gone: new Set() };
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setSaved(postId: string, on: boolean) {
  state.saved.set(postId, on);
  emit();
}

export function markGone(postId: string) {
  state.gone.add(postId);
  emit();
}

/** The post's saved mark: what this page last set, else what the server said. */
export function useSaved(postId: string, initial: boolean): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.saved.get(postId) ?? initial,
    () => initial,
  );
}

export function useGone(postId: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.gone.has(postId),
    () => false,
  );
}
