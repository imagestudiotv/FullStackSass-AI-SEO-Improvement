import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";

import { isAdminEmail } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { agencyWorkspaces, impactProjects, member, plans, subscriptions, user } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { GROW_VISIBILITY_TIER, STARTER_TIER } from "@/lib/plans/features";

import { hasFreeGrow } from "./free-grow";
import { createImpactProject, type NewProject } from "./projects";

/**
 * How many projects a workspace may have (docs/impact.md, "Plans"; Daniel,
 * 20 December 2026): Starter 1, Grow 5, Scale 20. Grow + Visibility counts as
 * Grow, a trial as the plan it tries, a free Grow period as Grow; every paid
 * website of the workspace adds its own. Without a paid plan there are none.
 * RepGet's own workspaces have no limit.
 *
 * Over the limit after a downgrade nothing is taken away: the projects stay
 * as they are, also public, and can be worked on. Only a new one waits.
 */
export const PROJECTS_PER_TIER: Readonly<Record<string, number>> = { [STARTER_TIER]: 1, launch: 1, grow: 5, [GROW_VISIBILITY_TIER]: 5, scale: 20 };

/** A paid plan this list does not know yet. */
const UNKNOWN_TIER = 1;

const ENTITLED = ["active", "trialing", "past_due"];

export type ImpactAllowance = {
  /** Null: no limit. */
  limit: number | null;
  used: number;
};

/** One of RepGet's own: an agency workspace, or one whose owner is an administrator. */
async function isOurs(organizationId: string, executor: Executor): Promise<boolean> {
  const [agency] = await executor.select({ id: agencyWorkspaces.organizationId }).from(agencyWorkspaces).where(eq(agencyWorkspaces.organizationId, organizationId)).limit(1);
  if (agency) return true;
  const owners = await executor
    .select({ email: user.email, verified: user.emailVerified })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(member.organizationId, organizationId), eq(member.role, "owner")));
  return owners.some((owner) => owner.verified === true && isAdminEmail(owner.email));
}

/** The projects this workspace's plans allow; null for no limit. */
export async function projectLimit(organizationId: string, executor: Executor = db, now: Date = new Date()): Promise<number | null> {
  if (await isOurs(organizationId, executor)) return null;
  const paid = await executor
    .select({ tier: plans.tier })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(and(eq(subscriptions.organizationId, organizationId), inArray(subscriptions.status, ENTITLED)));
  const limit = paid.reduce((sum, { tier }) => sum + (PROJECTS_PER_TIER[tier] ?? UNKNOWN_TIER), 0);
  if (limit >= PROJECTS_PER_TIER.grow) return limit;
  return (await hasFreeGrow(organizationId, executor, now)) ? PROJECTS_PER_TIER.grow : limit;
}

/** The limit and what is used of it. Samples are RepGet's and do not count. */
export async function impactAllowance(organizationId: string, executor: Executor = db, now: Date = new Date()): Promise<ImpactAllowance> {
  const limit = await projectLimit(organizationId, executor, now);
  const [row] = await executor.select({ used: sql<number>`count(*)::int` }).from(impactProjects).where(and(eq(impactProjects.organizationId, organizationId), eq(impactProjects.isSample, false)));
  return { limit, used: Number(row?.used ?? 0) };
}

export const hasRoom = ({ limit, used }: ImpactAllowance): boolean => limit === null || used < limit;

/**
 * createImpactProject within the plan. Counting and creating happen under
 * one lock per workspace, so two requests at the same moment cannot both
 * take the last place.
 */
export async function createProjectWithinPlan(
  input: { userId: string; organizationId: string; project: NewProject; now?: Date },
  executor: Executor = db,
): Promise<Awaited<ReturnType<typeof createImpactProject>> | { ok: false; error: "plan" | "limit" }> {
  return executor.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`impact:${input.organizationId}`}, 0))`);
    const allowance = await impactAllowance(input.organizationId, tx, input.now);
    if (!hasRoom(allowance)) return { ok: false, error: allowance.limit === 0 ? "plan" : "limit" };
    return createImpactProject(input, tx);
  });
}
