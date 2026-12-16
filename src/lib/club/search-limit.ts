/**
 * A brake on how fast one visitor can search the Network (the search page
 * and the search window's address). Counted in this server's memory, so it
 * costs no database work; each server counts on its own, which is enough to
 * stop a loop and never meant as an exact quota. Typing sends a search
 * about every third of a second at most, far below it.
 */

export const SEARCHES_PER_MINUTE = 120;
const WINDOW_MS = 60_000;
/** More visitors than this in one minute: the oldest are forgotten first. */
const VISITORS_MAX = 5_000;

type Window = { since: number; count: number };
const windows = new Map<string, Window>();

/** Counts one search; false once the visitor had SEARCHES_PER_MINUTE in the running minute. */
export function takeSearch(visitor: string, now: number = Date.now()): boolean {
  const held = windows.get(visitor);
  if (held && now - held.since < WINDOW_MS) {
    held.count += 1;
    return held.count <= SEARCHES_PER_MINUTE;
  }
  windows.delete(visitor);
  windows.set(visitor, { since: now, count: 1 });
  while (windows.size > VISITORS_MAX) windows.delete(windows.keys().next().value!);
  return true;
}
