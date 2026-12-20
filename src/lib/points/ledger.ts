import "server-only";

import { and, count, desc, eq, lte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/auth-tables";
import { pointLedger } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import type { DailyTask, PointKind } from "./config";

/**
 * The point ledger (docs/points.md): the only module that writes
 * point_ledger. Rows are never changed or removed; the balance is their sum.
 * Everything that reads and then writes does it under the account's lock.
 */

type Reader = Pick<Executor, "select">;

export async function lockPoints(tx: Executor, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`points:${userId}`}, 0))`);
}

/** May be below 0: points taken back after they were spent. */
export async function pointBalance(userId: string, executor: Reader = db): Promise<number> {
  const [row] = await executor.select({ n: sql<number>`coalesce(sum(${pointLedger.points}), 0)::int` }).from(pointLedger).where(eq(pointLedger.userId, userId));
  return Number(row?.n ?? 0);
}

export async function addPoints(
  tx: Executor,
  input: { userId: string; points: number; kind: PointKind; eventKey: string; day: string; grantId?: string | null; metadata?: Record<string, unknown> | null; now: Date },
): Promise<boolean> {
  if (input.points === 0) return false;
  const rows = await tx
    .insert(pointLedger)
    .values({ userId: input.userId, points: input.points, kind: input.kind, eventKey: input.eventKey, day: input.day, grantId: input.grantId ?? null, metadata: input.metadata ?? null, createdAt: input.now })
    .onConflictDoNothing()
    .returning({ id: pointLedger.id });
  return rows.length > 0;
}

/**
 * Makes a day's task be worth `points` (its amount, or 0): writes only the
 * difference, so doing it again changes nothing, and taking it back leaves
 * both movements to read. Call under lockPoints.
 */
export async function settleTask(tx: Executor, input: { userId: string; kind: DailyTask; day: string; points: number; now: Date }): Promise<number> {
  const [row] = await tx
    .select({ total: sql<number>`coalesce(sum(${pointLedger.points}), 0)::int`, rows: count() })
    .from(pointLedger)
    .where(and(eq(pointLedger.userId, input.userId), eq(pointLedger.kind, input.kind), eq(pointLedger.day, input.day)));
  const difference = input.points - Number(row?.total ?? 0);
  if (difference === 0) return 0;
  await addPoints(tx, { userId: input.userId, points: difference, kind: input.kind, eventKey: `${input.kind}:${input.userId}:${input.day}:${Number(row?.rows ?? 0) + 1}`, day: input.day, now: input.now });
  return difference;
}

/** The account's last visit up to `day`, with which day of the seven it was. */
export async function lastVisit(userId: string, day: string, executor: Reader = db): Promise<{ day: string; position: number } | null> {
  const [row] = await executor
    .select({ day: pointLedger.day, metadata: pointLedger.metadata })
    .from(pointLedger)
    .where(and(eq(pointLedger.userId, userId), eq(pointLedger.kind, "visit"), lte(pointLedger.day, day)))
    .orderBy(desc(pointLedger.day))
    .limit(1);
  return row ? { day: String(row.day), position: Number(row.metadata?.position ?? 1) } : null;
}

/** Only an account with a confirmed address earns or spends points. */
export async function emailConfirmed(userId: string, executor: Reader = db): Promise<boolean> {
  const [row] = await executor.select({ verified: user.emailVerified }).from(user).where(eq(user.id, userId)).limit(1);
  return row?.verified === true;
}

/** Whether a day's task is paid (and was not taken back). */
export async function taskDone(userId: string, kind: DailyTask, day: string, executor: Reader = db): Promise<boolean> {
  const [row] = await executor
    .select({ total: sql<number>`coalesce(sum(${pointLedger.points}), 0)::int` })
    .from(pointLedger)
    .where(and(eq(pointLedger.userId, userId), eq(pointLedger.kind, kind), eq(pointLedger.day, day)));
  return Number(row?.total ?? 0) > 0;
}
