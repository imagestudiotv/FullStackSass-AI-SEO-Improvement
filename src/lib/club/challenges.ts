import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubChallengeProgress } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { CHALLENGES, type ChallengeId } from "./engage-config";
import { canActAs } from "./ownership";

/**
 * Challenges (/network/challenges; design challengesPage): small growth
 * experiments a profile joins and marks complete. Progress is stored per
 * profile; self-reported completion grants no reputation.
 */

export type ChallengeStatus = "joined" | "complete";

export async function challengeProgress(profileId: string, executor: Executor = db): Promise<Map<ChallengeId, ChallengeStatus>> {
  const rows = await executor
    .select({ id: clubChallengeProgress.challengeId, status: clubChallengeProgress.status })
    .from(clubChallengeProgress)
    .where(eq(clubChallengeProgress.profileId, profileId));
  return new Map(rows.filter((row) => CHALLENGES.some((c) => c.id === row.id)).map((row) => [row.id as ChallengeId, row.status === "complete" ? "complete" : "joined"]));
}

/** Joins (`complete` false) or completes a challenge as one of the member's profiles; completing needs joining first. */
export async function setChallenge(
  input: { userId: string; profileId: string; challengeId: string; complete: boolean; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; status: ChallengeStatus } | { ok: false; error: "no_profile" | "unknown" | "not_joined" }> {
  if (!CHALLENGES.some((c) => c.id === input.challengeId)) return { ok: false, error: "unknown" };
  if (!(await canActAs(input.userId, input.profileId, executor))) return { ok: false, error: "no_profile" };
  const now = input.now ?? new Date();
  if (!input.complete) {
    await executor.insert(clubChallengeProgress).values({ profileId: input.profileId, challengeId: input.challengeId, joinedAt: now }).onConflictDoNothing();
    const status = (await challengeProgress(input.profileId, executor)).get(input.challengeId as ChallengeId) ?? "joined";
    return { ok: true, status };
  }
  const rows = await executor
    .update(clubChallengeProgress)
    .set({ status: "complete", completedAt: now })
    .where(and(eq(clubChallengeProgress.profileId, input.profileId), eq(clubChallengeProgress.challengeId, input.challengeId)))
    .returning({ id: clubChallengeProgress.id });
  return rows.length > 0 ? { ok: true, status: "complete" } : { ok: false, error: "not_joined" };
}
