import "server-only";

import { and, desc, eq, gte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import { clubCollaborations, clubEditorialAwards, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { cleanCollabReview, cleanCollabTitle, collabComplete, collabEventKey, collabSide, type CollabSide, type CollabStatus } from "./collab-rules";
import { awardWeek, COLLAB_REQUESTS_PER_DAY } from "./engage-config";
import { dayOf } from "./engage-rules";
import { notify } from "./notifications";
import { canActAs, ownedProfiles } from "./ownership";
import { awardRp } from "./reputation";

/**
 * "Complete a collaboration" (+150 Reputation, design rpTaskList: "Mutual
 * confirmation and review required.") and "Contributor of the week" (+250,
 * an administrator's editorial award). See lib/db/club-growth-tables.ts.
 *
 * A collaboration: a member asks another visible profile (by @handle) to
 * confirm a project they did together; the partner's members confirm or
 * decline; once confirmed, each side writes a review of the other; when both
 * reviews are in, the collaboration is complete and both profiles earn the
 * award - once per pair of profiles (the event key), so repeating projects
 * with the same partner earns nothing more. Every write checks the member
 * may act as the side it speaks for.
 */

export type CollabError = "no_profile" | "partner" | "self" | "title" | "open" | "not_found" | "review" | "state" | "rate";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: CollabError };

export async function requestCollaboration(
  input: { userId: string; profileId: string; partnerHandle: string; title: string; now?: Date },
  executor: Executor = db,
): Promise<Result<{ id: string; partnerName: string }>> {
  const now = input.now ?? new Date();
  if (!(await canActAs(input.userId, input.profileId, executor))) return { ok: false, error: "no_profile" };
  const title = cleanCollabTitle(input.title);
  if (!title) return { ok: false, error: "title" };
  const handle = String(input.partnerHandle ?? "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
  const [partner] = handle
    ? await executor
        .select({ id: clubProfiles.id, businessName: clubProfiles.businessName })
        .from(clubProfiles)
        .where(and(eq(clubProfiles.handle, handle), eq(clubProfiles.visibility, "visible")))
        .limit(1)
    : [];
  if (!partner) return { ok: false, error: "partner" };
  // Not with one of the member's own profiles (that would reward a member twice for nothing).
  if (partner.id === input.profileId || (await canActAs(input.userId, partner.id, executor))) return { ok: false, error: "self" };
  const pair = or(
    and(eq(clubCollaborations.requesterProfileId, input.profileId), eq(clubCollaborations.partnerProfileId, partner.id)),
    and(eq(clubCollaborations.requesterProfileId, partner.id), eq(clubCollaborations.partnerProfileId, input.profileId)),
  );
  const [open] = await executor
    .select({ id: clubCollaborations.id })
    .from(clubCollaborations)
    .where(and(pair, eq(clubCollaborations.status, "pending")))
    .limit(1);
  if (open) return { ok: false, error: "open" };
  const since = new Date(`${dayOf(now)}T00:00:00Z`);
  const [today] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubCollaborations)
    .where(and(eq(clubCollaborations.requesterProfileId, input.profileId), gte(clubCollaborations.createdAt, since)));
  if (Number(today?.n ?? 0) >= COLLAB_REQUESTS_PER_DAY) return { ok: false, error: "rate" };
  const inserted = await executor
    .insert(clubCollaborations)
    .values({ requesterProfileId: input.profileId, partnerProfileId: partner.id, title, status: "pending", requestedByUserId: input.userId, createdAt: now })
    .onConflictDoNothing()
    .returning({ id: clubCollaborations.id });
  if (inserted.length === 0) return { ok: false, error: "open" };
  await notify({ profileId: partner.id, kind: "collab_request", actorProfileId: input.profileId, data: { title }, dedupeKey: `collab_request:${inserted[0].id}`, now }, executor);
  return { ok: true, id: inserted[0].id, partnerName: partner.businessName };
}

async function loadFor(userId: string, id: string, executor: Executor) {
  const [row] = await executor.select().from(clubCollaborations).where(eq(clubCollaborations.id, id)).limit(1);
  if (!row) return null;
  const own = (await ownedProfiles(userId, executor)).map((profile) => profile.id);
  const side = collabSide(row, own);
  return side ? { row, side } : null;
}

/** The partner's members confirm or decline a waiting request (a confirmation notifies the requester). */
export async function respondCollaboration(input: { userId: string; id: string; accept: boolean; now?: Date }, executor: Executor = db): Promise<Result> {
  const found = await loadFor(input.userId, input.id, executor);
  if (!found || found.side !== "partner") return { ok: false, error: "not_found" };
  const updated = await executor
    .update(clubCollaborations)
    .set({ status: input.accept ? "confirmed" : "declined", respondedByUserId: input.userId, respondedAt: input.now ?? new Date() })
    .where(and(eq(clubCollaborations.id, input.id), eq(clubCollaborations.status, "pending")))
    .returning({ id: clubCollaborations.id });
  if (updated.length === 0) return { ok: false, error: "state" };
  if (input.accept) {
    const { row } = found;
    await notify({ profileId: row.requesterProfileId, kind: "collab_confirmed", actorProfileId: row.partnerProfileId, data: { title: row.title }, dedupeKey: `collab_confirmed:${row.id}`, now: input.now }, executor);
  }
  return { ok: true };
}

/** The requester withdraws a request nobody answered yet. */
export async function withdrawCollaboration(input: { userId: string; id: string }, executor: Executor = db): Promise<Result> {
  const found = await loadFor(input.userId, input.id, executor);
  if (!found || found.side !== "requester") return { ok: false, error: "not_found" };
  const updated = await executor
    .update(clubCollaborations)
    .set({ status: "cancelled" })
    .where(and(eq(clubCollaborations.id, input.id), eq(clubCollaborations.status, "pending")))
    .returning({ id: clubCollaborations.id });
  return updated.length ? { ok: true } : { ok: false, error: "state" };
}

/**
 * One side's review of the other (editable until the collaboration is
 * complete). The second review completes it: completed_at is set once (the
 * guard) and both profiles earn the award, each with the other as source.
 */
export async function reviewCollaboration(input: { userId: string; id: string; review: string; now?: Date }, executor: Executor = db): Promise<Result<{ completed: boolean }>> {
  const now = input.now ?? new Date();
  const review = cleanCollabReview(input.review);
  if (!review) return { ok: false, error: "review" };
  const found = await loadFor(input.userId, input.id, executor);
  if (!found) return { ok: false, error: "not_found" };
  if (found.row.status !== "confirmed" || found.row.completedAt) return { ok: false, error: "state" };
  const set = found.side === "requester" ? { requesterReview: review, requesterReviewedAt: now } : { partnerReview: review, partnerReviewedAt: now };
  const [row] = await executor
    .update(clubCollaborations)
    .set(set)
    .where(and(eq(clubCollaborations.id, input.id), eq(clubCollaborations.status, "confirmed"), sql`${clubCollaborations.completedAt} is null`))
    .returning();
  if (!row) return { ok: false, error: "state" };
  if (!collabComplete(row)) return { ok: true, completed: false };
  const done = await executor
    .update(clubCollaborations)
    .set({ completedAt: now })
    .where(and(eq(clubCollaborations.id, row.id), sql`${clubCollaborations.completedAt} is null`))
    .returning({ id: clubCollaborations.id });
  if (done.length === 0) return { ok: true, completed: true };
  await awardRp({ profileId: row.requesterProfileId, reason: "collaboration", eventKey: collabEventKey(row.partnerProfileId), sourceProfileId: row.partnerProfileId, now }, executor);
  await awardRp({ profileId: row.partnerProfileId, reason: "collaboration", eventKey: collabEventKey(row.requesterProfileId), sourceProfileId: row.requesterProfileId, now }, executor);
  return { ok: true, completed: true };
}

export type CollabView = {
  id: string;
  side: CollabSide;
  status: CollabStatus;
  title: string;
  other: { id: string; handle: string; businessName: string; logoUrl: string | null };
  myReview: string | null;
  theirReview: string | null;
  completedAt: Date | null;
  createdAt: Date;
};

/** A profile's collaborations, newest first, from its point of view. */
export async function listCollaborations(profileId: string, limit = 100, executor: Executor = db): Promise<CollabView[]> {
  const requester = alias(clubProfiles, "collab_requester");
  const partner = alias(clubProfiles, "collab_partner");
  const rows = await executor
    .select({
      row: clubCollaborations,
      requester: { id: requester.id, handle: requester.handle, businessName: requester.businessName, logoUrl: requester.logoUrl },
      partner: { id: partner.id, handle: partner.handle, businessName: partner.businessName, logoUrl: partner.logoUrl },
    })
    .from(clubCollaborations)
    .innerJoin(requester, eq(requester.id, clubCollaborations.requesterProfileId))
    .innerJoin(partner, eq(partner.id, clubCollaborations.partnerProfileId))
    .where(or(eq(clubCollaborations.requesterProfileId, profileId), eq(clubCollaborations.partnerProfileId, profileId)))
    .orderBy(desc(clubCollaborations.createdAt))
    .limit(limit);
  return rows.map(({ row, requester: from, partner: to }) => {
    const side: CollabSide = row.requesterProfileId === profileId ? "requester" : "partner";
    return {
      id: row.id,
      side,
      status: row.status as CollabStatus,
      title: row.title,
      other: side === "requester" ? to : from,
      myReview: side === "requester" ? row.requesterReview : row.partnerReview,
      theirReview: side === "requester" ? row.partnerReview : row.requesterReview,
      completedAt: row.completedAt,
      createdAt: row.createdAt,
    };
  });
}

/** Requests waiting for this profile's confirmation (the reputation page's task line). */
export async function waitingCollaborations(profileId: string, executor: Executor = db): Promise<number> {
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubCollaborations)
    .where(and(eq(clubCollaborations.partnerProfileId, profileId), eq(clubCollaborations.status, "pending")));
  return Number(row?.n ?? 0);
}

/* ------------------------------------------------------------------------- */
/* Contributor of the week                                                    */
/* ------------------------------------------------------------------------- */

export type AwardError = "partner" | "duplicate";

/**
 * An administrator's "Contributor of the week" for a visible profile: one
 * row per profile and week (the week's UTC Monday), and +250 Reputation
 * (event key "weekly:<week>"), which also unlocks Top Contributor.
 */
export async function grantEditorialAward(
  input: { handle: string; note?: string | null; adminEmail: string; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; profileId: string; week: string } | { ok: false; error: AwardError }> {
  const now = input.now ?? new Date();
  const handle = String(input.handle ?? "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
  const [profile] = handle
    ? await executor
        .select({ id: clubProfiles.id })
        .from(clubProfiles)
        .where(and(eq(clubProfiles.handle, handle), eq(clubProfiles.visibility, "visible")))
        .limit(1)
    : [];
  if (!profile) return { ok: false, error: "partner" };
  const week = awardWeek(now);
  const inserted = await executor
    .insert(clubEditorialAwards)
    .values({ profileId: profile.id, week, note: String(input.note ?? "").trim().slice(0, 500) || null, awardedBy: input.adminEmail, createdAt: now })
    .onConflictDoNothing()
    .returning({ id: clubEditorialAwards.id });
  if (inserted.length === 0) return { ok: false, error: "duplicate" };
  await awardRp({ profileId: profile.id, reason: "weekly", eventKey: `weekly:${week}`, now }, executor);
  await notify({ profileId: profile.id, kind: "weekly_award", data: { week }, dedupeKey: `weekly_award:${week}`, now }, executor);
  return { ok: true, profileId: profile.id, week };
}

/** Admin: the latest awards with their profile. */
export async function recentEditorialAwards(limit = 20, executor: Executor = db) {
  return executor
    .select({
      id: clubEditorialAwards.id,
      week: clubEditorialAwards.week,
      note: clubEditorialAwards.note,
      awardedBy: clubEditorialAwards.awardedBy,
      createdAt: clubEditorialAwards.createdAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubEditorialAwards)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubEditorialAwards.profileId))
    .orderBy(desc(clubEditorialAwards.createdAt))
    .limit(limit);
}

