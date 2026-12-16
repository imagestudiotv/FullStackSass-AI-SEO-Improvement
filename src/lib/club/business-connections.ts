import "server-only";

import { and, count, desc, eq, gte, inArray, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubConnections, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { connectionStateOf, type ConnectionMark, type ConnectionState } from "./connection-rules";
import { listedProfileSql } from "./listing";
import { notify } from "./notifications";
import { canActAs } from "./ownership";
import { utcDay } from "./upvotes";

/**
 * Business connections (the redesign's "Connect"; club_connections): one
 * business asks, the other accepts or declines, either side may remove the
 * connection later. One row per pair, whoever asked.
 *
 *  - Asking a business that already asked you accepts its request.
 *  - The business that declined may ask later itself; the one that was
 *    declined cannot ask again.
 *  - Hidden, removed and unlisted profiles can neither be asked nor listed.
 */

/** New requests one profile may send per UTC day. */
export const CONNECTION_REQUESTS_PER_DAY = 30;

export type ConnectionError = "no_profile" | "not_found" | "self" | "declined" | "limit";

const columns = { id: clubConnections.id, requesterProfileId: clubConnections.requesterProfileId, addresseeProfileId: clubConnections.addresseeProfileId, status: clubConnections.status };

function pairOf(a: string, b: string) {
  return or(and(eq(clubConnections.requesterProfileId, a), eq(clubConnections.addresseeProfileId, b)), and(eq(clubConnections.requesterProfileId, b), eq(clubConnections.addresseeProfileId, a)));
}

async function connectable(profileId: string, executor: Executor): Promise<boolean> {
  const [row] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.id, profileId), eq(clubProfiles.visibility, "visible"), listedProfileSql))
    .limit(1);
  return Boolean(row);
}

/** Asks `toProfileId` to connect as `fromProfileId` (one the member may act as). */
export async function requestConnection(
  input: { userId: string; fromProfileId: string; toProfileId: string; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; mark: ConnectionMark } | { ok: false; error: ConnectionError }> {
  const { userId, fromProfileId, toProfileId } = input;
  if (!(await canActAs(userId, fromProfileId, executor))) return { ok: false, error: "no_profile" };
  if (fromProfileId === toProfileId) return { ok: false, error: "self" };
  if (!(await connectable(fromProfileId, executor))) return { ok: false, error: "no_profile" };
  if (!(await connectable(toProfileId, executor))) return { ok: false, error: "not_found" };
  const now = input.now ?? new Date();
  const [existing] = await executor.select(columns).from(clubConnections).where(pairOf(fromProfileId, toProfileId)).limit(1);
  const state = connectionStateOf(existing, fromProfileId);
  if (existing && (state === "connected" || state === "sent")) return { ok: true, mark: { id: existing.id, state } };
  if (state === "declined") return { ok: false, error: "declined" };
  if (existing && state === "received") {
    const accepted = await respondConnection({ userId, connectionId: existing.id, accept: true, now }, executor);
    return accepted.ok ? accepted : { ok: false, error: "not_found" };
  }
  const [today] = await executor
    .select({ n: count() })
    .from(clubConnections)
    .where(and(eq(clubConnections.requesterProfileId, fromProfileId), gte(clubConnections.createdAt, new Date(`${utcDay(now)}T00:00:00Z`))));
  if (Number(today?.n ?? 0) >= CONNECTION_REQUESTS_PER_DAY) return { ok: false, error: "limit" };
  // A request this business declined before: its own takes the pair's one row.
  if (existing) await executor.delete(clubConnections).where(and(eq(clubConnections.id, existing.id), eq(clubConnections.status, "declined")));
  const [inserted] = await executor
    .insert(clubConnections)
    .values({ requesterProfileId: fromProfileId, addresseeProfileId: toProfileId, requestedByUserId: userId, createdAt: now })
    .onConflictDoNothing()
    .returning({ id: clubConnections.id });
  if (!inserted) {
    // The other business asked at the same moment: read what is there.
    const [row] = await executor.select(columns).from(clubConnections).where(pairOf(fromProfileId, toProfileId)).limit(1);
    return { ok: true, mark: { id: row?.id ?? null, state: connectionStateOf(row, fromProfileId) } };
  }
  await notify({ profileId: toProfileId, kind: "connection_request", actorProfileId: fromProfileId, dedupeKey: `connection_request:${fromProfileId}:${utcDay(now)}`, now }, executor);
  return { ok: true, mark: { id: inserted.id, state: "sent" } };
}

/** The business that was asked accepts or declines an open request. */
export async function respondConnection(
  input: { userId: string; connectionId: string; accept: boolean; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; mark: ConnectionMark } | { ok: false; error: "not_found" }> {
  const [row] = await executor.select(columns).from(clubConnections).where(eq(clubConnections.id, input.connectionId)).limit(1);
  if (!row || row.status !== "pending" || !(await canActAs(input.userId, row.addresseeProfileId, executor))) return { ok: false, error: "not_found" };
  const now = input.now ?? new Date();
  const changed = await executor
    .update(clubConnections)
    .set({ status: input.accept ? "accepted" : "declined", respondedByUserId: input.userId, respondedAt: now })
    .where(and(eq(clubConnections.id, row.id), eq(clubConnections.status, "pending")))
    .returning({ id: clubConnections.id });
  if (changed.length === 0) return { ok: false, error: "not_found" };
  if (input.accept) await notify({ profileId: row.requesterProfileId, kind: "connection_accepted", actorProfileId: row.addresseeProfileId, dedupeKey: `connection_accepted:${row.id}`, now }, executor);
  return { ok: true, mark: input.accept ? { id: row.id, state: "connected" } : { id: null, state: "none" } };
}

/** Either side ends a connection; the side that asked takes its open request back. */
export async function removeConnection(input: { userId: string; connectionId: string }, executor: Executor = db): Promise<{ ok: true; mark: ConnectionMark } | { ok: false; error: "not_found" }> {
  const [row] = await executor.select(columns).from(clubConnections).where(eq(clubConnections.id, input.connectionId)).limit(1);
  if (!row || row.status === "declined") return { ok: false, error: "not_found" };
  const asked = await canActAs(input.userId, row.requesterProfileId, executor);
  const allowed = asked || (row.status === "accepted" && (await canActAs(input.userId, row.addresseeProfileId, executor)));
  if (!allowed) return { ok: false, error: "not_found" };
  const removed = await executor
    .delete(clubConnections)
    .where(and(eq(clubConnections.id, row.id), eq(clubConnections.status, row.status)))
    .returning({ id: clubConnections.id });
  return removed.length > 0 ? { ok: true, mark: { id: null, state: "none" } } : { ok: false, error: "not_found" };
}

/** How `profileId` stands with each of these profiles; missing: nothing between them. */
export async function connectionMarks(profileId: string | null, otherIds: string[], executor: Executor = db): Promise<Map<string, ConnectionMark>> {
  const out = new Map<string, ConnectionMark>();
  const ids = [...new Set(otherIds)].filter((id) => id !== profileId);
  if (!profileId || ids.length === 0) return out;
  const rows = await executor
    .select(columns)
    .from(clubConnections)
    .where(
      or(
        and(eq(clubConnections.requesterProfileId, profileId), inArray(clubConnections.addresseeProfileId, ids)),
        and(eq(clubConnections.addresseeProfileId, profileId), inArray(clubConnections.requesterProfileId, ids)),
      ),
    );
  for (const row of rows) {
    const other = row.requesterProfileId === profileId ? row.addresseeProfileId : row.requesterProfileId;
    out.set(other, { id: row.id, state: connectionStateOf(row, profileId) });
  }
  return out;
}

export type ConnectedBusiness = {
  connectionId: string;
  id: string;
  handle: string;
  businessName: string;
  logoUrl: string | null;
  category: string | null;
  description: string | null;
  since: Date;
};

/** Which of a profile's rows to list: its connections, the requests it has to answer, the ones it waits for. */
export type ConnectionList = Extract<ConnectionState, "connected" | "received" | "sent">;

/**
 * A profile's connections or open requests, newest first. Profiles hidden,
 * removed or unlisted since are left out.
 */
export async function listConnections(profileId: string, list: ConnectionList, limit = 100, executor: Executor = db): Promise<ConnectedBusiness[]> {
  const asRequester = eq(clubConnections.requesterProfileId, profileId);
  const asAddressee = eq(clubConnections.addresseeProfileId, profileId);
  const mine = list === "connected" ? or(asRequester, asAddressee) : list === "received" ? asAddressee : asRequester;
  // The other side's profile.
  const joined = or(and(asRequester, eq(clubProfiles.id, clubConnections.addresseeProfileId)), and(asAddressee, eq(clubProfiles.id, clubConnections.requesterProfileId)));
  const rows = await executor
    .select({
      connectionId: clubConnections.id,
      id: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      logoUrl: clubProfiles.logoUrl,
      category: clubProfiles.category,
      description: clubProfiles.description,
      createdAt: clubConnections.createdAt,
      respondedAt: clubConnections.respondedAt,
    })
    .from(clubConnections)
    .innerJoin(clubProfiles, joined)
    .where(and(mine, eq(clubConnections.status, list === "connected" ? "accepted" : "pending"), eq(clubProfiles.visibility, "visible"), listedProfileSql))
    .orderBy(desc(sql`coalesce(${clubConnections.respondedAt}, ${clubConnections.createdAt})`))
    .limit(limit);
  return rows.map(({ createdAt, respondedAt, ...row }) => ({ ...row, since: respondedAt ?? createdAt }));
}

/** How many accepted connections a profile has. */
export async function connectionCount(profileId: string, executor: Executor = db): Promise<number> {
  const [row] = await executor
    .select({ n: count() })
    .from(clubConnections)
    .where(and(eq(clubConnections.status, "accepted"), or(eq(clubConnections.requesterProfileId, profileId), eq(clubConnections.addresseeProfileId, profileId))));
  return Number(row?.n ?? 0);
}
