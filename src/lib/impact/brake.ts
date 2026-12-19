/**
 * A brake on how fast one person can use Impact's actions and beacons. Counted
 * in this server's memory, like the Network's search (lib/club/search-limit.ts):
 * enough to stop a loop, never meant as an exact quota. What must be exact (a
 * plan's projects, publications in an hour) is counted in the database.
 */
const WINDOW_MS = 60_000;
const HELD_MAX = 5_000;

const windows = new Map<string, { since: number; count: number }>();

/** Counts one use of `key`; false once it had `perMinute` in the running minute. */
export function takeTurn(key: string, perMinute: number, now: number = Date.now()): boolean {
  const held = windows.get(key);
  if (held && now - held.since < WINDOW_MS) {
    held.count += 1;
    return held.count <= perMinute;
  }
  windows.delete(key);
  windows.set(key, { since: now, count: 1 });
  while (windows.size > HELD_MAX) windows.delete(windows.keys().next().value!);
  return true;
}
