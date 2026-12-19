import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { member } from "@/lib/db/auth-tables";
import { websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { grantWeeks } from "@/lib/plans/grant-rules";
import { grantBlock, growWeeksThisMonth, insertGrant, lockGrants, readGrowWeeksLimit, type GrantBlock } from "@/lib/plans/grants";

import { addPoints, emailConfirmed, lockPoints, pointBalance } from "./ledger";
import { dayOf, rewardOf } from "./rules";
import { readPointsSwitch } from "./switch";

/**
 * Spending points on Grow (docs/points.md): all of it in one transaction,
 * under the account's lock and the one lock of every free period, so two
 * clicks or two tabs spend once and the month's last free week goes to one
 * member. Either the points are spent and the period runs, or neither.
 */

export type RedeemError = GrantBlock | "off" | "unconfirmed" | "points" | "month" | "unknown";

export type RedeemResult = { ok: true; grantId: string; endsAt: Date; balance: number } | { ok: false; error: RedeemError };

/** The websites of the account's own workspaces, oldest first. */
export async function accountWebsites(userId: string, executor: Pick<Executor, "select"> = db): Promise<{ id: string; domain: string; organizationId: string }[]> {
  return executor
    .select({ id: websites.id, domain: websites.domain, organizationId: websites.organizationId })
    .from(websites)
    .innerJoin(member, eq(member.organizationId, websites.organizationId))
    .where(eq(member.userId, userId))
    .orderBy(asc(websites.createdAt), asc(websites.id));
}

export async function redeemPoints(input: { userId: string; websiteId: string; reward: string; now?: Date }, executor: Executor = db): Promise<RedeemResult> {
  const reward = rewardOf(input.reward);
  if (!reward) return { ok: false, error: "unknown" };
  const now = input.now ?? new Date();
  if (!(await readPointsSwitch(executor))) return { ok: false, error: "off" };
  return executor.transaction(async (tx): Promise<RedeemResult> => {
    await lockPoints(tx, input.userId);
    if (!(await emailConfirmed(input.userId, tx))) return { ok: false, error: "unconfirmed" };
    const [site] = await tx
      .select({ organizationId: websites.organizationId })
      .from(websites)
      .innerJoin(member, and(eq(member.organizationId, websites.organizationId), eq(member.userId, input.userId)))
      .where(eq(websites.id, input.websiteId))
      .limit(1);
    if (!site) return { ok: false, error: "not_found" };
    const balance = await pointBalance(input.userId, tx);
    await lockGrants(tx);
    // "Already running" first: a second click on the same button is told that, not that points are missing.
    const block = await grantBlock({ websiteId: input.websiteId, organizationId: site.organizationId }, tx, now);
    if (block) return { ok: false, error: block };
    if (balance < reward.points) return { ok: false, error: "points" };
    const [used, limit] = [await growWeeksThisMonth(tx, now), await readGrowWeeksLimit(tx)];
    if (used.points + grantWeeks(reward.days) > limit) return { ok: false, error: "month" };
    const grant = await insertGrant(tx, { websiteId: input.websiteId, days: reward.days, source: "points", pointsSpent: reward.points, userId: input.userId, now });
    const spent = await addPoints(tx, { userId: input.userId, points: -reward.points, kind: "redeem", eventKey: `redeem:${grant.id}`, day: dayOf(now), grantId: grant.id, metadata: { reward: reward.id }, now });
    if (!spent) throw new Error("The points of a free Grow period could not be written");
    return { ok: true, grantId: grant.id, endsAt: grant.endsAt, balance: balance - reward.points };
  });
}
