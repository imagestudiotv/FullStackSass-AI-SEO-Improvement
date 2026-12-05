import "server-only";

import { and, desc, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubMemberships, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { LIVE_MEMBERSHIP_STATUSES } from "./pro-rules";

/**
 * Reads of the recurring Network memberships (Pro, yearly dofollow) for
 * the pages and Admin -> Growth Club. Writes are fulfil.ts's.
 */

export type MembershipView = {
  id: string;
  product: string;
  interval: string;
  provider: string;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

/** The profile's running membership of a product with the furthest end, if any. */
export async function currentMembership(profileId: string, product: "pro" | "dofollow", executor: Executor = db): Promise<MembershipView | null> {
  const [row] = await executor
    .select({
      id: clubMemberships.id,
      product: clubMemberships.product,
      interval: clubMemberships.interval,
      provider: clubMemberships.provider,
      status: clubMemberships.status,
      currentPeriodEnd: clubMemberships.currentPeriodEnd,
      cancelAtPeriodEnd: clubMemberships.cancelAtPeriodEnd,
    })
    .from(clubMemberships)
    .where(and(eq(clubMemberships.profileId, profileId), eq(clubMemberships.product, product), inArray(clubMemberships.status, [...LIVE_MEMBERSHIP_STATUSES])))
    .orderBy(desc(clubMemberships.currentPeriodEnd))
    .limit(1);
  return row ?? null;
}

/** Admin: the latest memberships with their profile. */
export async function listMembershipsAdmin(limit = 100, executor: Executor = db) {
  return executor
    .select({
      id: clubMemberships.id,
      product: clubMemberships.product,
      interval: clubMemberships.interval,
      provider: clubMemberships.provider,
      status: clubMemberships.status,
      currentPeriodEnd: clubMemberships.currentPeriodEnd,
      cancelAtPeriodEnd: clubMemberships.cancelAtPeriodEnd,
      createdAt: clubMemberships.createdAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubMemberships)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubMemberships.profileId))
    .orderBy(desc(clubMemberships.createdAt))
    .limit(limit);
}
