"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/lib/db";
import { nextActionPreferences } from "@/lib/db/schema";
import { requireEditor } from "@/lib/websites/require-editor";

import { closeUntil, dismissUntil, nudgeCloseKey, nudgeDismissKey, nudgeDismissPrefix, nudgeSnoozeKey, snoozeUntil } from "./publishing-nudge-state";

/**
 * The Home publishing reminder's two buttons, kept on the server so the
 * choice follows the person to every device (lib/dashboard/publishing-nudge-state.ts).
 * Only someone who can act on the website sees the reminder, so only they may
 * write: requireEditor, like Home's other next-action preferences.
 */

const websiteIdSchema = z.string().uuid();
const readyIdsSchema = z.array(z.string().uuid()).min(1).max(500);

/** "Remind me tomorrow": hidden until `localMidnight` (the browser's next midnight, ISO). */
export async function snoozePublishingNudge(websiteId: string, localMidnight: string | null): Promise<void> {
  const guard = await requireEditor(websiteIdSchema.parse(websiteId));
  if (!guard.ok) throw new Error(guard.error);
  const userId = guard.context.userId;
  const until = snoozeUntil(typeof localMidnight === "string" ? localMidnight.slice(0, 40) : null);
  await db
    .insert(nextActionPreferences)
    .values({ websiteId, taskKey: nudgeSnoozeKey(userId), actorId: userId, snoozedUntil: until })
    .onConflictDoUpdate({
      target: [nextActionPreferences.websiteId, nextActionPreferences.taskKey],
      set: { snoozedUntil: until, actorId: userId },
    });
}

/** The X: hidden for a week, and after it until the set of ready articles is no longer `readyIds`. */
export async function dismissPublishingNudge(websiteId: string, readyIds: string[]): Promise<void> {
  const guard = await requireEditor(websiteIdSchema.parse(websiteId));
  if (!guard.ok) throw new Error(guard.error);
  const ids = readyIdsSchema.parse(readyIds);
  const userId = guard.context.userId;
  const until = dismissUntil();
  const prefix = nudgeDismissPrefix(userId);
  await db.transaction(async (tx) => {
    // One dismissal per person and website: the previous ready set's is moot.
    await tx
      .delete(nextActionPreferences)
      .where(and(eq(nextActionPreferences.websiteId, websiteId), sql`left(${nextActionPreferences.taskKey}, ${prefix.length}) = ${prefix}`));
    await tx
      .insert(nextActionPreferences)
      .values({ websiteId, taskKey: nudgeDismissKey(userId, ids), actorId: userId, snoozedUntil: until })
      .onConflictDoUpdate({
        target: [nextActionPreferences.websiteId, nextActionPreferences.taskKey],
        set: { snoozedUntil: until, actorId: userId },
      });
    const week = closeUntil();
    await tx
      .insert(nextActionPreferences)
      .values({ websiteId, taskKey: nudgeCloseKey(userId), actorId: userId, snoozedUntil: week })
      .onConflictDoUpdate({
        target: [nextActionPreferences.websiteId, nextActionPreferences.taskKey],
        set: { snoozedUntil: week, actorId: userId },
      });
  });
}
