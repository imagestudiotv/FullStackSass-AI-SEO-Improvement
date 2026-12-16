import { createHash } from "node:crypto";

import { and, eq, gt, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { nextActionPreferences } from "@/lib/db/schema";

/**
 * Where the Home publishing reminder ("N articles are ready to publish",
 * components/dashboard/publishing-nudge.tsx) remembers that someone hid it
 * (client, 2026-12-12: "It's saying the same thing each day"). It used to be
 * this browser's localStorage only, so it came back on every other device and
 * whenever storage was cleared.
 *
 * Kept per person AND website, without a migration, in the table that already
 * holds Home's postponed next actions (next_action_preferences: website,
 * task_key, snoozed_until, actor): three kinds of rows, told apart by their key.
 *
 *  - "Remind me tomorrow": `publishing-nudge:<userId>:snooze`, snoozed_until
 *    the start of the person's next day (their own midnight, sent by the
 *    browser, kept within 36 hours of now).
 *  - The X: `publishing-nudge:<userId>:closed`, hidden for a week whatever
 *    changes (client, 2026-12-16: a website that gets an article a day had a
 *    different ready set, and so the reminder back, every day); and
 *  - `publishing-nudge:<userId>:dismissed:<hash of the ready set>`, kept for
 *    half a year: once the week is over it stays hidden while the very same
 *    articles are ready. One such row per person and website: a new dismissal
 *    replaces it.
 *
 * Next actions read these rows too, but only ever compare their own task ids
 * to the keys, so these never hide one of them (and "Restore" leaves them).
 */
export const NUDGE_KEY_PREFIX = "publishing-nudge:";

const DISMISS_DAYS = 183;
/** The X hides it at least this long. */
export const CLOSE_DAYS = 7;
const MAX_SNOOZE_MS = 36 * 3600_000;

/** The ready set, order-free (the same as the browser's readySignature). */
export function nudgeSignature(readyIds: string[]): string {
  return [...readyIds].sort().join(",");
}

export function nudgeSnoozeKey(userId: string): string {
  return `${NUDGE_KEY_PREFIX}${userId}:snooze`;
}

export function nudgeCloseKey(userId: string): string {
  return `${NUDGE_KEY_PREFIX}${userId}:closed`;
}

export function nudgeDismissPrefix(userId: string): string {
  return `${NUDGE_KEY_PREFIX}${userId}:dismissed:`;
}

export function nudgeDismissKey(userId: string, readyIds: string[]): string {
  const hash = createHash("sha256").update(nudgeSignature(readyIds)).digest("hex").slice(0, 32);
  return `${nudgeDismissPrefix(userId)}${hash}`;
}

/** The next UTC midnight: the fallback when the browser sent no usable local one. */
function nextUtcMidnight(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/**
 * Until when "Remind me tomorrow" hides it: the person's own next midnight as
 * their browser computed it, or the next UTC midnight when that is missing,
 * in the past, or further than 36 hours away (nobody's "tomorrow" is).
 */
export function snoozeUntil(requested: string | null | undefined, now: Date = new Date()): Date {
  const at = requested ? new Date(requested) : null;
  if (at && Number.isFinite(at.getTime()) && at.getTime() > now.getTime() && at.getTime() - now.getTime() <= MAX_SNOOZE_MS) {
    return at;
  }
  return nextUtcMidnight(now);
}

export function dismissUntil(now: Date = new Date()): Date {
  return new Date(now.getTime() + DISMISS_DAYS * 86400_000);
}

export function closeUntil(now: Date = new Date()): Date {
  return new Date(now.getTime() + CLOSE_DAYS * 86400_000);
}

/**
 * Whether this person hid the reminder for this website, on any device: a
 * snooze or the X's week that has not run out, or a dismissal of exactly this
 * ready set.
 */
export async function publishingNudgeHidden(
  websiteId: string,
  userId: string,
  readyIds: string[],
  now: Date = new Date(),
): Promise<boolean> {
  if (readyIds.length === 0) return false;
  const rows = await db
    .select({ key: nextActionPreferences.taskKey })
    .from(nextActionPreferences)
    .where(
      and(
        eq(nextActionPreferences.websiteId, websiteId),
        inArray(nextActionPreferences.taskKey, [nudgeSnoozeKey(userId), nudgeCloseKey(userId), nudgeDismissKey(userId, readyIds)]),
        gt(nextActionPreferences.snoozedUntil, now),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
