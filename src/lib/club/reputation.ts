import "server-only";

import { and, desc, eq, gte, inArray, like, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubActivityDays, clubProfiles, clubRpEvents } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { RP_AWARDS, RP_KIND, type RpReason } from "./engage-config";
import { dayOf, rpLevel } from "./engage-rules";
import { notify } from "./notifications";

/**
 * Reputation (docs/network.md, "Wave 2"): a non-spendable ledger of earned
 * events per profile. An award is idempotent by its event key (unique per
 * profile), capped per UTC day for votes and endorsements (RP_AWARDS), and
 * serialised per profile with a transaction-scoped advisory lock so two
 * awards at once cannot both slip under a cap. Reaching a new level writes a
 * "level up" notification, once per level.
 */

export type AwardResult = { awarded: true; total: number; levelUp: number | null } | { awarded: false; reason: "duplicate" | "capped" };

export async function awardRp(
  input: { profileId: string; reason: RpReason; eventKey: string; sourceProfileId?: string | null; sourceUserId?: string | null; now?: Date },
  executor: Executor = db,
): Promise<AwardResult> {
  const award = RP_AWARDS[input.reason];
  const kind = RP_KIND[input.reason];
  const now = input.now ?? new Date();
  const day = dayOf(now);
  return executor.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`club_rp:${input.profileId}`}))`);
    const [existing] = await tx
      .select({ id: clubRpEvents.id })
      .from(clubRpEvents)
      .where(and(eq(clubRpEvents.profileId, input.profileId), eq(clubRpEvents.eventKey, input.eventKey)))
      .limit(1);
    if (existing) return { awarded: false, reason: "duplicate" } as const;
    if (award.daily > 0) {
      const [today] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(clubRpEvents)
        .where(and(eq(clubRpEvents.profileId, input.profileId), eq(clubRpEvents.kind, kind), eq(clubRpEvents.day, day)));
      if (Number(today?.n ?? 0) >= award.daily) return { awarded: false, reason: "capped" } as const;
    }
    const before = await rpTotal(input.profileId, tx);
    const inserted = await tx
      .insert(clubRpEvents)
      .values({
        profileId: input.profileId,
        eventKey: input.eventKey,
        kind,
        reason: input.reason,
        amount: award.amount,
        sourceProfileId: input.sourceProfileId && input.sourceProfileId !== input.profileId ? input.sourceProfileId : null,
        sourceUserId: input.sourceUserId ?? null,
        day,
        createdAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: clubRpEvents.id });
    if (inserted.length === 0) return { awarded: false, reason: "duplicate" } as const;
    const total = before + award.amount;
    const from = rpLevel(before).index;
    const to = rpLevel(total).index;
    if (to > from) {
      await notify({ profileId: input.profileId, kind: "level_up", data: { level: to }, dedupeKey: `level:${to}`, now }, tx);
    }
    return { awarded: true, total, levelUp: to > from ? to : null } as const;
  });
}

/** Takes an award back (an upvote withdrawn, a post removed): the event and the streak activity it made. */
export async function revokeRp(profileId: string, eventKey: string, executor: Executor = db): Promise<boolean> {
  const removed = await executor
    .delete(clubRpEvents)
    .where(and(eq(clubRpEvents.profileId, profileId), eq(clubRpEvents.eventKey, eventKey)))
    .returning({ id: clubRpEvents.id });
  await executor.delete(clubActivityDays).where(and(eq(clubActivityDays.profileId, profileId), eq(clubActivityDays.sourceKey, eventKey)));
  return removed.length > 0;
}

/** Takes back every award whose key starts with `prefix` (e.g. all upvotes of a removed post). */
export async function revokeRpByPrefix(profileId: string, prefix: string, executor: Executor = db): Promise<number> {
  const pattern = `${prefix.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const removed = await executor
    .delete(clubRpEvents)
    .where(and(eq(clubRpEvents.profileId, profileId), like(clubRpEvents.eventKey, pattern)))
    .returning({ id: clubRpEvents.id });
  await executor.delete(clubActivityDays).where(and(eq(clubActivityDays.profileId, profileId), like(clubActivityDays.sourceKey, pattern)));
  return removed.length;
}

export async function rpTotal(profileId: string, executor: Executor = db): Promise<number> {
  const [row] = await executor.select({ n: sql<number>`coalesce(sum(${clubRpEvents.amount}), 0)::int` }).from(clubRpEvents).where(eq(clubRpEvents.profileId, profileId));
  return Number(row?.n ?? 0);
}

/** Totals for several profiles (post rank emblems); missing ones are 0. */
export async function rpTotals(profileIds: string[], executor: Executor = db): Promise<Map<string, number>> {
  const ids = [...new Set(profileIds)];
  if (ids.length === 0) return new Map();
  const rows = await executor
    .select({ profileId: clubRpEvents.profileId, n: sql<number>`sum(${clubRpEvents.amount})::int` })
    .from(clubRpEvents)
    .where(inArray(clubRpEvents.profileId, ids))
    .groupBy(clubRpEvents.profileId);
  return new Map(rows.map((row) => [row.profileId, Number(row.n)]));
}

/** Reputation earned since the start of this UTC month. */
export async function rpThisMonth(profileId: string, now: Date = new Date(), executor: Executor = db): Promise<number> {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [row] = await executor
    .select({ n: sql<number>`coalesce(sum(${clubRpEvents.amount}), 0)::int` })
    .from(clubRpEvents)
    .where(and(eq(clubRpEvents.profileId, profileId), gte(clubRpEvents.createdAt, start)));
  return Number(row?.n ?? 0);
}

export type RpActivity = { id: string; reason: RpReason; amount: number; createdAt: Date; source: { handle: string; businessName: string } | null };

/** The newest earned events (the "Reputation activity" list). */
export async function rpActivity(profileId: string, limit = 25, executor: Executor = db): Promise<RpActivity[]> {
  const rows = await executor
    .select({
      id: clubRpEvents.id,
      reason: clubRpEvents.reason,
      amount: clubRpEvents.amount,
      createdAt: clubRpEvents.createdAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubRpEvents)
    .leftJoin(clubProfiles, eq(clubProfiles.id, clubRpEvents.sourceProfileId))
    .where(eq(clubRpEvents.profileId, profileId))
    .orderBy(desc(clubRpEvents.createdAt), desc(clubRpEvents.id))
    .limit(limit);
  return rows.map((row) => ({
    id: row.id,
    reason: row.reason as RpReason,
    amount: row.amount,
    createdAt: row.createdAt,
    source: row.handle ? { handle: row.handle, businessName: row.businessName ?? row.handle } : null,
  }));
}

/** Which one-time awards a profile already has ("first_post", "profile_complete", "domain_verified"). */
export async function earnedKeys(profileId: string, keys: string[], executor: Executor = db): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const rows = await executor
    .select({ key: clubRpEvents.eventKey })
    .from(clubRpEvents)
    .where(and(eq(clubRpEvents.profileId, profileId), inArray(clubRpEvents.eventKey, keys)));
  return new Set(rows.map((row) => row.key));
}

/** How many events of a kind a profile has (achievements: helpful endorsements, referrals). */
export async function rpKindCount(profileId: string, kind: "vote" | "helpful" | "referral" | "milestone", executor: Executor = db): Promise<number> {
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubRpEvents)
    .where(and(eq(clubRpEvents.profileId, profileId), eq(clubRpEvents.kind, kind)));
  return Number(row?.n ?? 0);
}
