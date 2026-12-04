import "server-only";

import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { member, user } from "@/lib/db/auth-tables";
import { clubProfiles, clubReferrals, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { NETWORK_REF_COOKIE, REFERRAL_PROMO_CREDITS } from "./engage-config";
import { parseNetworkRefCookie, referralOutcome } from "./engage-rules";
import { notify } from "./notifications";
import { awardRp } from "./reputation";
import { grantReward } from "./reward-grants";

/**
 * Network referrals (design inviteFriendsPanel; decisions 2026-12-04): each
 * profile shares /network/join/<handle>, which sets a first-party cookie
 * (NETWORK_REF_COOKIE) and sends the visitor to sign-up. A NEW account
 * created while the cookie is set is recorded once (club_referrals, one per
 * referred account). It is validated when that account has verified its
 * email AND added a website (and is not in the referrer's own workspace):
 * then the referrer earns +100 reputation and 5 promo credits (through the
 * promo-credit wallet: reward-grants.ts records and applies it once), and five
 * validated referrals unlock the one-time "7 days of Network Pro" milestone.
 *
 * Separate from the legacy credit referrals ("ref" cookie, lib/referrals)
 * and the partner program (?ref= links): neither is touched.
 */

type HookContext = { headers?: HeadersInit | Headers; request?: Request; getCookie?: (key: string) => string | null } | null;

function readCookie(context: HookContext): string | null {
  const direct = context?.getCookie?.(NETWORK_REF_COOKIE);
  if (direct) return direct;
  const headers = new Headers((context?.headers as HeadersInit | undefined) ?? context?.request?.headers ?? undefined);
  for (const part of (headers.get("cookie") ?? "").split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === NETWORK_REF_COOKIE) return decodeURIComponent(value.join("="));
  }
  return null;
}

/** Records a referral for a new account (from the invitation cookie); false when there is nothing to record. */
export async function recordClubReferral(
  input: { referredUserId: string; cookie: string | null; userCreatedAt?: Date },
  executor: Executor = db,
): Promise<boolean> {
  const parsed = parseNetworkRefCookie(input.cookie);
  if (!parsed) return false;
  // The link must have been opened before the account was made (an existing account never becomes "referred").
  if (input.userCreatedAt && parsed.clickedAt.getTime() > input.userCreatedAt.getTime() + 60_000) return false;
  const [profile] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.id, parsed.profileId), eq(clubProfiles.visibility, "visible")))
    .limit(1);
  if (!profile) return false;
  const rows = await executor
    .insert(clubReferrals)
    .values({ referrerProfileId: profile.id, referredUserId: input.referredUserId })
    .onConflictDoNothing()
    .returning({ id: clubReferrals.id });
  return rows.length > 0;
}

/** Called by Better Auth's user-create hook (lib/auth.ts) for every new account. Never throws. */
export async function captureClubReferral(newUser: { id: string; createdAt?: Date | string | null }, context: HookContext): Promise<void> {
  try {
    await recordClubReferral({ referredUserId: newUser.id, cookie: readCookie(context), userCreatedAt: newUser.createdAt ? new Date(newUser.createdAt) : new Date() });
  } catch (error) {
    console.error("[club] the Network referral could not be recorded", error);
  }
}

/**
 * Checks pending referrals and validates those that qualify (the daily job,
 * and after a website's profile is created). Each reward is keyed by the
 * referred account, so a run twice (or two runs at once) rewards once.
 */
export async function validateClubReferrals(options: { now?: Date; limit?: number; referredUserId?: string } = {}, executor: Executor = db): Promise<{ checked: number; validated: number; rejected: number }> {
  const now = options.now ?? new Date();
  const pending = await executor
    .select({
      id: clubReferrals.id,
      referrerProfileId: clubReferrals.referrerProfileId,
      referredUserId: clubReferrals.referredUserId,
      referrerOrg: clubProfiles.organizationId,
      emailVerified: user.emailVerified,
      hasWebsite: sql<boolean>`exists (select 1 from ${websites} w join ${member} m on m.organization_id = w.organization_id where m.user_id = ${clubReferrals.referredUserId})`,
      sameWorkspace: sql<boolean>`exists (select 1 from ${member} m where m.user_id = ${clubReferrals.referredUserId} and m.organization_id = ${clubProfiles.organizationId})`,
    })
    .from(clubReferrals)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubReferrals.referrerProfileId))
    .innerJoin(user, eq(user.id, clubReferrals.referredUserId))
    .where(and(isNull(clubReferrals.validatedAt), isNull(clubReferrals.rejectedReason), options.referredUserId ? eq(clubReferrals.referredUserId, options.referredUserId) : undefined))
    .orderBy(asc(clubReferrals.createdAt))
    .limit(options.limit ?? 500);
  let validated = 0;
  let rejected = 0;
  for (const row of pending) {
    const outcome = referralOutcome({ emailVerified: Boolean(row.emailVerified), hasWebsite: Boolean(row.hasWebsite), sameWorkspace: Boolean(row.sameWorkspace) });
    if (outcome === "pending") continue;
    if (outcome === "self") {
      await executor.update(clubReferrals).set({ rejectedReason: "self" }).where(and(eq(clubReferrals.id, row.id), isNull(clubReferrals.validatedAt)));
      rejected += 1;
      continue;
    }
    const won = await executor
      .update(clubReferrals)
      .set({ validatedAt: now })
      .where(and(eq(clubReferrals.id, row.id), isNull(clubReferrals.validatedAt), isNull(clubReferrals.rejectedReason)))
      .returning({ id: clubReferrals.id });
    if (won.length === 0) continue;
    validated += 1;
    await awardRp({ profileId: row.referrerProfileId, reason: "referral", eventKey: `referral:${row.referredUserId}`, sourceUserId: row.referredUserId, now }, executor);
    await grantReward({
      kind: "promo_credits",
      profileId: row.referrerProfileId,
      organizationId: row.referrerOrg ?? null,
      amount: REFERRAL_PROMO_CREDITS,
      reason: "network_referral",
      idempotencyKey: `club-referral:${row.id}`,
    });
    await notify({ profileId: row.referrerProfileId, kind: "referral", data: { amount: REFERRAL_PROMO_CREDITS }, dedupeKey: `referral:${row.id}`, now }, executor);
  }
  return { checked: pending.length, validated, rejected };
}

/** A profile's referral counts (the invite panel). */
export async function referralCounts(profileId: string, executor: Executor = db): Promise<{ validated: number; pending: number }> {
  const [row] = await executor
    .select({
      validated: sql<number>`count(*) filter (where ${clubReferrals.validatedAt} is not null)::int`,
      pending: sql<number>`count(*) filter (where ${clubReferrals.validatedAt} is null and ${clubReferrals.rejectedReason} is null)::int`,
    })
    .from(clubReferrals)
    .where(eq(clubReferrals.referrerProfileId, profileId));
  return { validated: Number(row?.validated ?? 0), pending: Number(row?.pending ?? 0) };
}
