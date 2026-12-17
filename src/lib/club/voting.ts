import "server-only";

import { and, eq, isNull, or, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import type { Executor } from "@/lib/db/types";

import { defaultActing } from "./acting";
import { ownedProfiles } from "./ownership";

/**
 * Who a vote belongs to (18 Dec 2026, docs/network.md "One account, several
 * profiles"): the profile the member acts as, one vote per profile. A member
 * without a profile votes as the account. The votes written as the account
 * (voter_profile_id null: from before, or before the member's first profile)
 * are their first profile's, so nothing can be voted for twice.
 */
export type Voter = {
  userId: string;
  /** The profile that votes; null: the account itself. */
  profileId: string | null;
  /** Whether the account's own votes (voter_profile_id null) are this voter's. */
  account: boolean;
};

/** The voter behind this request. `as`: a profile asked for; used only when it is the member's. */
export async function voterFor(userId: string, as?: string | null, executor: Executor = db): Promise<Voter> {
  const owned = await ownedProfiles(userId, executor);
  if (owned.length === 0) return { userId, profileId: null, account: true };
  const asked = as ? owned.find((profile) => profile.id === as) : undefined;
  const acting = asked ?? (await defaultActing(owned)) ?? owned[0];
  return { userId, profileId: acting.id, account: acting.id === owned[0].id };
}

/** This voter's rows of a votes table. */
export function votesOf(voter: Voter, columns: { userId: AnyPgColumn; voterProfileId: AnyPgColumn }): SQL {
  const account = and(eq(columns.userId, voter.userId), isNull(columns.voterProfileId))!;
  if (!voter.profileId) return account;
  const profile = eq(columns.voterProfileId, voter.profileId);
  return voter.account ? or(profile, account)! : profile;
}
