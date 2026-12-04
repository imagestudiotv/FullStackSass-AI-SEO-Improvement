import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubMemberships, clubProfiles, plans, subscriptions } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { PAID_STATUSES } from "./config";
import { PRO_INCLUDED_TIERS } from "./pay-config";
import { resolvePro, type ProState } from "./pro-rules";

/**
 * Network Pro membership (docs/network.md, "Monetisation"), the resolver
 * beside isPaidWebsite: the facts read here, the rule in pro-rules.ts.
 * Read by the message limit (messages.ts), the ads (ad-free for Pro), the
 * analytics ranges, the showcase and contact options, and the monthly
 * promo-credit allowance.
 */

export const NOT_PRO: ProState = { pro: false, source: null, until: null };

/** The Pro state of each profile (missing ids are simply not Pro). */
export async function proStates(profileIds: string[], executor: Executor = db, now: Date = new Date()): Promise<Map<string, ProState>> {
  const ids = [...new Set(profileIds)].filter(Boolean);
  const result = new Map<string, ProState>();
  if (ids.length === 0) return result;
  const profiles = await executor
    .select({ id: clubProfiles.id, websiteId: clubProfiles.websiteId, blogProfileId: clubProfiles.blogProfileId })
    .from(clubProfiles)
    .where(inArray(clubProfiles.id, ids));
  const websiteIds = profiles.map((row) => row.websiteId).filter((id): id is string => Boolean(id));
  const tiers = new Map<string, string>();
  if (websiteIds.length > 0) {
    const rows = await executor
      .select({ websiteId: subscriptions.websiteId, tier: plans.tier })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(and(inArray(subscriptions.websiteId, websiteIds), inArray(subscriptions.status, [...PAID_STATUSES]), sql`${subscriptions.planId} is not null`));
    for (const row of rows) {
      if (!row.websiteId) continue;
      // Any Pro-including tier among the website's live subscriptions wins.
      const current = tiers.get(row.websiteId);
      if (!current || resolvePro({ team: false, paidPlanTier: row.tier, memberships: [] }, now).pro) tiers.set(row.websiteId, row.tier);
    }
  }
  const memberships = await executor
    .select({ profileId: clubMemberships.profileId, status: clubMemberships.status, currentPeriodEnd: clubMemberships.currentPeriodEnd })
    .from(clubMemberships)
    .where(and(inArray(clubMemberships.profileId, ids), eq(clubMemberships.product, "pro")));
  for (const profile of profiles) {
    result.set(
      profile.id,
      resolvePro(
        {
          team: profile.blogProfileId !== null,
          paidPlanTier: profile.websiteId ? (tiers.get(profile.websiteId) ?? null) : null,
          memberships: memberships.filter((row) => row.profileId === profile.id),
        },
        now,
      ),
    );
  }
  return result;
}

export async function proState(profileId: string, executor: Executor = db, now: Date = new Date()): Promise<ProState> {
  return (await proStates([profileId], executor, now)).get(profileId) ?? NOT_PRO;
}

export async function isProProfile(profileId: string, executor: Executor = db, now: Date = new Date()): Promise<boolean> {
  return (await proState(profileId, executor, now)).pro;
}

/** Whether any of these profiles (a member's own) is Pro: the person browses ad-free. */
export async function anyPro(profileIds: string[], executor: Executor = db, now: Date = new Date()): Promise<boolean> {
  if (profileIds.length === 0) return false;
  const states = await proStates(profileIds, executor, now);
  return [...states.values()].some((state) => state.pro);
}

/**
 * Profiles that may be Pro now (the daily allowance's candidates): a
 * membership of product "pro" that has not ended long ago, or a website on
 * a Pro-including tier. proStates decides; this only narrows the list.
 */
export async function proCandidates(executor: Executor = db, now: Date = new Date()): Promise<string[]> {
  const recent = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const members = await executor
    .selectDistinct({ id: clubMemberships.profileId })
    .from(clubMemberships)
    .where(and(eq(clubMemberships.product, "pro"), sql`(${clubMemberships.currentPeriodEnd} is null or ${clubMemberships.currentPeriodEnd} > ${recent.toISOString()})`));
  const planned = await executor
    .selectDistinct({ id: clubProfiles.id })
    .from(clubProfiles)
    .innerJoin(subscriptions, eq(subscriptions.websiteId, clubProfiles.websiteId))
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(and(inArray(subscriptions.status, [...PAID_STATUSES]), inArray(plans.tier, [...PRO_INCLUDED_TIERS])));
  return [...new Set([...members, ...planned].map((row) => row.id))];
}
