import "server-only";

import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, notInArray, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubCollectionItems, clubCollections, clubProfiles, clubReports, clubSaves } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { checkCollection, COLLECTION_ITEMS_MAX, COLLECTIONS_PER_DAY, COLLECTIONS_PER_PROFILE, type CollectionError, type CollectionVisibility } from "./collection-rules";
import { listedProfileSql } from "./listing";
import { canActAs } from "./ownership";
import { REPORT_CONTEXT_MAX, REPORT_REASONS } from "./post-rules";
import { utcDay } from "./upvotes";

/**
 * Business Collections (16 Dec 2026 design, #discovery): a member's named
 * list of businesses. A public one is listed on Business Discovery once it
 * holds a business, and can be opened, saved and reported by others; a
 * private one only its owner sees. One an administrator removed is gone for
 * everyone until it is restored. Profiles hidden, removed or unlisted since
 * are left out of every list, and so is a collection whose owner is.
 *
 * Every change checks that the member may act as the collection's profile.
 */

export type CollectionBusiness = { id: string; handle: string; businessName: string; logoUrl: string | null; category: string | null };
export type CollectionCard = {
  id: string;
  name: string;
  description: string | null;
  visibility: CollectionVisibility;
  createdAt: Date;
  owner: { id: string; handle: string; businessName: string; logoUrl: string | null };
  businesses: CollectionBusiness[];
};

const visibleProfile = and(eq(clubProfiles.visibility, "visible"), listedProfileSql);
const live = and(isNull(clubCollections.removedAt), isNull(clubCollections.deletedAt));
const listed = and(
  live,
  visibleProfile,
  eq(clubCollections.visibility, "public"),
  sql`exists (select 1 from club_collection_items i join club_profiles on "club_profiles"."id" = i.profile_id where i.collection_id = "club_collections"."id" and "club_profiles"."visibility" = 'visible' and ${listedProfileSql})`,
);

const columns = {
  id: clubCollections.id,
  name: clubCollections.name,
  description: clubCollections.description,
  visibility: clubCollections.visibility,
  createdAt: clubCollections.createdAt,
  ownerId: clubProfiles.id,
  handle: clubProfiles.handle,
  businessName: clubProfiles.businessName,
  logoUrl: clubProfiles.logoUrl,
};
type Row = { id: string; name: string; description: string | null; visibility: string; createdAt: Date; ownerId: string; handle: string; businessName: string; logoUrl: string | null };

/** Each collection with its visible businesses, in the order they were added. */
async function withBusinesses(rows: Row[], executor: Executor): Promise<CollectionCard[]> {
  if (rows.length === 0) return [];
  const items = await executor
    .select({
      collectionId: clubCollectionItems.collectionId,
      id: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      logoUrl: clubProfiles.logoUrl,
      category: clubProfiles.category,
    })
    .from(clubCollectionItems)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubCollectionItems.profileId))
    .where(
      and(
        inArray(
          clubCollectionItems.collectionId,
          rows.map((row) => row.id),
        ),
        visibleProfile,
      ),
    )
    .orderBy(asc(clubCollectionItems.createdAt), asc(clubCollectionItems.id))
    .limit(rows.length * COLLECTION_ITEMS_MAX);
  const byCollection = new Map<string, CollectionBusiness[]>();
  for (const { collectionId, ...business } of items) byCollection.set(collectionId, [...(byCollection.get(collectionId) ?? []), business]);
  return rows.map(({ ownerId, handle, businessName, logoUrl, ...row }) => ({
    ...row,
    visibility: row.visibility === "private" ? "private" : "public",
    owner: { id: ownerId, handle, businessName, logoUrl },
    businesses: byCollection.get(row.id) ?? [],
  }));
}

/** The public collections, newest first, without the member's own (they have their own list); with how many there are. */
export async function listPublicCollections(options: { limit: number; withoutProfileIds?: string[] }, executor: Executor = db): Promise<{ total: number; entries: CollectionCard[] }> {
  const where = and(listed, options.withoutProfileIds?.length ? notInArray(clubCollections.profileId, options.withoutProfileIds) : undefined);
  const [[total], rows] = await Promise.all([
    executor.select({ n: count() }).from(clubCollections).innerJoin(clubProfiles, eq(clubProfiles.id, clubCollections.profileId)).where(where),
    executor
      .select(columns)
      .from(clubCollections)
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubCollections.profileId))
      .where(where)
      .orderBy(desc(clubCollections.createdAt), desc(clubCollections.id))
      .limit(options.limit),
  ]);
  return { total: Number(total?.n ?? 0), entries: await withBusinesses(rows, executor) };
}

/** A profile's own collections, public and private, newest first; its owner's page only. */
export async function listOwnCollections(profileId: string, executor: Executor = db): Promise<CollectionCard[]> {
  const rows = await executor
    .select(columns)
    .from(clubCollections)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubCollections.profileId))
    .where(and(live, eq(clubCollections.profileId, profileId)))
    .orderBy(desc(clubCollections.createdAt), desc(clubCollections.id))
    .limit(COLLECTIONS_PER_PROFILE);
  return withBusinesses(rows, executor);
}

/** One collection: a listed public one for anyone, any live one for a member who may act as its profile. Null otherwise. */
export async function getCollection(id: string, viewerProfileIds: string[], executor: Executor = db): Promise<CollectionCard | null> {
  const mine = viewerProfileIds.length ? and(live, inArray(clubCollections.profileId, viewerProfileIds)) : undefined;
  const rows = await executor
    .select(columns)
    .from(clubCollections)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubCollections.profileId))
    .where(and(eq(clubCollections.id, id), or(listed, mine)))
    .limit(1);
  return (await withBusinesses(rows, executor))[0] ?? null;
}

/** The live collection, when this member may change it. */
async function ownCollection(userId: string, collectionId: string, executor: Executor) {
  const [row] = await executor
    .select({ id: clubCollections.id, profileId: clubCollections.profileId })
    .from(clubCollections)
    .where(and(eq(clubCollections.id, collectionId), live))
    .limit(1);
  return row && (await canActAs(userId, row.profileId, executor)) ? row : null;
}

async function listedBusiness(handle: unknown, executor: Executor): Promise<string | null> {
  const clean = String(handle ?? "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
  if (!clean) return null;
  const [row] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.handle, clean), visibleProfile))
    .limit(1);
  return row?.id ?? null;
}

type Done = { ok: true } | { ok: false; error: CollectionError };

/** Creates a collection with its first business (design "Create a collection"). */
export async function createCollection(
  input: { userId: string; profileId: string; name: unknown; description: unknown; visibility: unknown; handle: unknown; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; id: string } | { ok: false; error: CollectionError }> {
  const { userId, profileId } = input;
  if (!(await canActAs(userId, profileId, executor))) return { ok: false, error: "no_profile" };
  const checked = checkCollection(input);
  if (!checked.ok) return checked;
  const businessId = await listedBusiness(input.handle, executor);
  if (!businessId) return { ok: false, error: "business" };
  const now = input.now ?? new Date();
  const dayStart = new Date(`${utcDay(now)}T00:00:00Z`);
  return executor.transaction(async (tx) => {
    // One at a time per profile, so two at once cannot both slip under a limit.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`club_collections:${profileId}`}))`);
    // Deleted ones count for the day too: creating and deleting is not a way around it.
    const [today] = await tx
      .select({ n: count() })
      .from(clubCollections)
      .where(and(eq(clubCollections.profileId, profileId), gte(clubCollections.createdAt, dayStart)));
    if (Number(today?.n ?? 0) >= COLLECTIONS_PER_DAY) return { ok: false, error: "rate" } as const;
    const [all] = await tx
      .select({ n: count() })
      .from(clubCollections)
      .where(and(eq(clubCollections.profileId, profileId), live));
    if (Number(all?.n ?? 0) >= COLLECTIONS_PER_PROFILE) return { ok: false, error: "limit" } as const;
    const [created] = await tx
      .insert(clubCollections)
      .values({ profileId, createdByUserId: userId, ...checked.fields, createdAt: now, updatedAt: now })
      .returning({ id: clubCollections.id });
    await tx.insert(clubCollectionItems).values({ collectionId: created.id, profileId: businessId, createdAt: now });
    return { ok: true, id: created.id } as const;
  });
}

export async function updateCollection(input: { userId: string; collectionId: string; name: unknown; description: unknown; visibility: unknown }, executor: Executor = db): Promise<Done> {
  const own = await ownCollection(input.userId, input.collectionId, executor);
  if (!own) return { ok: false, error: "not_found" };
  const checked = checkCollection(input);
  if (!checked.ok) return checked;
  await executor.update(clubCollections).set(checked.fields).where(eq(clubCollections.id, own.id));
  return { ok: true };
}

export async function deleteCollection(input: { userId: string; collectionId: string }, executor: Executor = db): Promise<Done> {
  const own = await ownCollection(input.userId, input.collectionId, executor);
  if (!own) return { ok: false, error: "not_found" };
  await executor.update(clubCollections).set({ deletedAt: new Date() }).where(eq(clubCollections.id, own.id));
  return { ok: true };
}

export async function addToCollection(input: { userId: string; collectionId: string; handle: unknown; now?: Date }, executor: Executor = db): Promise<Done> {
  const own = await ownCollection(input.userId, input.collectionId, executor);
  if (!own) return { ok: false, error: "not_found" };
  const businessId = await listedBusiness(input.handle, executor);
  if (!businessId) return { ok: false, error: "business" };
  return executor.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`club_collection:${own.id}`}))`);
    const [held] = await tx.select({ n: count() }).from(clubCollectionItems).where(eq(clubCollectionItems.collectionId, own.id));
    if (Number(held?.n ?? 0) >= COLLECTION_ITEMS_MAX) return { ok: false, error: "full" } as const;
    const added = await tx
      .insert(clubCollectionItems)
      .values({ collectionId: own.id, profileId: businessId, createdAt: input.now ?? new Date() })
      .onConflictDoNothing()
      .returning({ id: clubCollectionItems.id });
    return added.length > 0 ? ({ ok: true } as const) : ({ ok: false, error: "already" } as const);
  });
}

export async function removeFromCollection(input: { userId: string; collectionId: string; profileId: string }, executor: Executor = db): Promise<Done> {
  const own = await ownCollection(input.userId, input.collectionId, executor);
  if (!own) return { ok: false, error: "not_found" };
  const removed = await executor
    .delete(clubCollectionItems)
    .where(and(eq(clubCollectionItems.collectionId, own.id), eq(clubCollectionItems.profileId, input.profileId)))
    .returning({ id: clubCollectionItems.id });
  return removed.length > 0 ? { ok: true } : { ok: false, error: "not_found" };
}

/** The collection when anyone may open it, with its owner; null when it is private, empty, deleted or removed. */
async function listedCollection(collectionId: string, executor: Executor) {
  const [row] = await executor
    .select({ id: clubCollections.id, profileId: clubCollections.profileId })
    .from(clubCollections)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubCollections.profileId))
    .where(and(eq(clubCollections.id, collectionId), listed))
    .limit(1);
  return row ?? null;
}

/** Saves a public collection for this member, or takes the save back (also once it is no longer public). */
export async function toggleCollectionSave(userId: string, collectionId: string, executor: Executor = db): Promise<{ ok: true; on: boolean } | { ok: false; error: "not_found" }> {
  const removed = await executor
    .delete(clubSaves)
    .where(and(eq(clubSaves.userId, userId), eq(clubSaves.targetType, "collection"), eq(clubSaves.targetId, collectionId)))
    .returning({ id: clubSaves.id });
  if (removed.length > 0) return { ok: true, on: false };
  if (!(await listedCollection(collectionId, executor))) return { ok: false, error: "not_found" };
  await executor.insert(clubSaves).values({ userId, targetType: "collection", targetId: collectionId }).onConflictDoNothing();
  return { ok: true, on: true };
}

/** The member's saved collections that are still public, newest save first. */
export async function listSavedCollections(userId: string, limit = 50, executor: Executor = db): Promise<CollectionCard[]> {
  const rows = await executor
    .select(columns)
    .from(clubSaves)
    .innerJoin(clubCollections, eq(clubCollections.id, clubSaves.targetId))
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubCollections.profileId))
    .where(and(eq(clubSaves.userId, userId), eq(clubSaves.targetType, "collection"), listed))
    .orderBy(desc(clubSaves.createdAt))
    .limit(limit);
  return withBusinesses(rows, executor);
}

/** Reports a public collection, once per member, never one's own; it stays live and is listed for the administrators. */
export async function reportCollection(
  input: { userId: string; collectionId: string; reason: string; context?: string | null },
  executor: Executor = db,
): Promise<{ ok: true; state: "reported" | "already" } | { ok: false; error: "not_found" | "own" }> {
  const collection = await listedCollection(input.collectionId, executor);
  if (!collection) return { ok: false, error: "not_found" };
  if (await canActAs(input.userId, collection.profileId, executor)) return { ok: false, error: "own" };
  const reason = (REPORT_REASONS as readonly string[]).includes(input.reason) ? input.reason : "other";
  const inserted = await executor
    .insert(clubReports)
    .values({ targetType: "collection", targetId: collection.id, reporterUserId: input.userId, reason, context: input.context?.trim().slice(0, REPORT_CONTEXT_MAX) || null })
    .onConflictDoNothing()
    .returning({ id: clubReports.id });
  if (inserted.length === 0) return { ok: true, state: "already" };
  await executor
    .update(clubCollections)
    .set({ reportCount: sql`${clubCollections.reportCount} + 1`, reportedAt: sql`coalesce(${clubCollections.reportedAt}, now())` })
    .where(eq(clubCollections.id, collection.id));
  return { ok: true, state: "reported" };
}

/** Admin: reported or removed collections, newest report first, each with its reports. */
export async function listReportedCollections(limit = 100, executor: Executor = db) {
  const rows = await executor
    .select({
      id: clubCollections.id,
      name: clubCollections.name,
      description: clubCollections.description,
      visibility: clubCollections.visibility,
      reportCount: clubCollections.reportCount,
      reportedAt: clubCollections.reportedAt,
      removedAt: clubCollections.removedAt,
      removedBy: clubCollections.removedBy,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubCollections)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubCollections.profileId))
    .where(and(or(isNotNull(clubCollections.reportedAt), isNotNull(clubCollections.removedAt)), isNull(clubCollections.deletedAt)))
    .orderBy(desc(sql`coalesce(${clubCollections.reportedAt}, ${clubCollections.removedAt})`))
    .limit(limit);
  if (rows.length === 0) return [];
  const reports = await executor
    .select({ targetId: clubReports.targetId, reason: clubReports.reason, context: clubReports.context, createdAt: clubReports.createdAt })
    .from(clubReports)
    .where(
      and(
        eq(clubReports.targetType, "collection"),
        inArray(
          clubReports.targetId,
          rows.map((row) => row.id),
        ),
      ),
    )
    .orderBy(desc(clubReports.createdAt));
  return rows.map((row) => ({ ...row, reports: reports.filter((report) => report.targetId === row.id).map(({ reason, context, createdAt }) => ({ reason, context, createdAt })) }));
}

/** Admin: the newest public collections nobody reported, to remove one anyway. */
export async function listNewestCollections(limit = 20, executor: Executor = db) {
  return executor
    .select({
      id: clubCollections.id,
      name: clubCollections.name,
      description: clubCollections.description,
      createdAt: clubCollections.createdAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubCollections)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubCollections.profileId))
    .where(and(live, eq(clubCollections.visibility, "public"), isNull(clubCollections.reportedAt)))
    .orderBy(desc(clubCollections.createdAt))
    .limit(limit);
}

/** An administrator removes (or restores) a collection. */
export async function setCollectionRemoved(collectionId: string, removed: boolean, adminEmail: string, executor: Executor = db): Promise<boolean> {
  const rows = await executor
    .update(clubCollections)
    .set(removed ? { removedAt: new Date(), removedBy: adminEmail } : { removedAt: null, removedBy: null })
    .where(and(eq(clubCollections.id, collectionId), isNull(clubCollections.deletedAt)))
    .returning({ id: clubCollections.id });
  return rows.length > 0;
}
