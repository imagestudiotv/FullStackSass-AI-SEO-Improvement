import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles, clubWeeklyPicks } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { listedProfileSql } from "./listing";
import { card, cardColumns, isMissingClubSchema, type ClubCard } from "./profiles";
import { weekKey } from "./shell-rules";

/**
 * "Business of the week" (club_weekly_picks): an administrator chooses one
 * visible, listed profile for a week (its Monday, UTC) in Admin -> Growth
 * Club. Choosing again for the same week replaces it. A week without a
 * choice, or whose business was hidden since, has none: nothing is invented.
 * It gives no reputation points (that is Contributor of the week).
 */

export const WEEKLY_NOTE_MAX = 300;

export type WeeklyPick = { week: string; note: string | null; business: ClubCard };

/** This week's business, or null. */
export async function currentWeeklyPick(now: Date = new Date(), executor: Executor = db): Promise<WeeklyPick | null> {
  try {
    const [row] = await executor
      .select({ week: clubWeeklyPicks.week, note: clubWeeklyPicks.note, ...cardColumns })
      .from(clubWeeklyPicks)
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubWeeklyPicks.profileId))
      .where(and(eq(clubWeeklyPicks.week, weekKey(now)), eq(clubProfiles.visibility, "visible"), listedProfileSql))
      .limit(1);
    if (!row) return null;
    const { week, note, ...profile } = row;
    return { week, note, business: card(profile) };
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] the business of the week could not be read", error);
    return null;
  }
}

/** Names `handle` Business of the week, this week or the next. */
export async function setWeeklyPick(
  input: { handle: string; note?: string | null; next?: boolean; adminEmail: string; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; week: string; profileId: string; replaced: boolean } | { ok: false; error: "profile" }> {
  const now = input.now ?? new Date();
  const handle = String(input.handle ?? "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
  const [profile] = handle
    ? await executor
        .select({ id: clubProfiles.id })
        .from(clubProfiles)
        .where(and(eq(clubProfiles.handle, handle), eq(clubProfiles.visibility, "visible"), listedProfileSql))
        .limit(1)
    : [];
  if (!profile) return { ok: false, error: "profile" };
  const week = weekKey(input.next ? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) : now);
  const note = String(input.note ?? "").replace(/\s+/g, " ").trim().slice(0, WEEKLY_NOTE_MAX) || null;
  const [before] = await executor.select({ id: clubWeeklyPicks.id }).from(clubWeeklyPicks).where(eq(clubWeeklyPicks.week, week)).limit(1);
  await executor
    .insert(clubWeeklyPicks)
    .values({ week, profileId: profile.id, note, chosenBy: input.adminEmail, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: clubWeeklyPicks.week, set: { profileId: profile.id, note, chosenBy: input.adminEmail, updatedAt: now } });
  return { ok: true, week, profileId: profile.id, replaced: Boolean(before) };
}

/** Takes a week's choice away: the week then has no Business of the week. */
export async function clearWeeklyPick(week: string, executor: Executor = db): Promise<boolean> {
  const removed = await executor.delete(clubWeeklyPicks).where(eq(clubWeeklyPicks.week, week)).returning({ id: clubWeeklyPicks.id });
  return removed.length > 0;
}

/** Admin: the latest choices with their profile (`visible` false: hidden or removed since, so not shown). */
export async function recentWeeklyPicks(limit = 12, executor: Executor = db) {
  return executor
    .select({
      week: clubWeeklyPicks.week,
      note: clubWeeklyPicks.note,
      chosenBy: clubWeeklyPicks.chosenBy,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      visibility: clubProfiles.visibility,
    })
    .from(clubWeeklyPicks)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubWeeklyPicks.profileId))
    .orderBy(desc(clubWeeklyPicks.week))
    .limit(limit);
}
