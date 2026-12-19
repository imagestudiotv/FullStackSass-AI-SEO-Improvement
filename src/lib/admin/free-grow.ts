"use server";

import { and, desc, eq, gt, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { creditSettings, organization, planGrants, platformControls, pointLedger, user, websites } from "@/lib/db/schema";
import { planFirstIfDue } from "@/lib/keywords/first-plan";
import { GIFT_DAYS_MAX, GROW_WEEKS_KEY, GROW_WEEKS_MAX, grantDaysLeft } from "@/lib/plans/grant-rules";
import { grantBlock, growWeeksThisMonth, insertGrant, lockGrants, readGrowWeeksLimit, stopGrant, type GrantBlock } from "@/lib/plans/grants";
import { POINTS_CONTROL_KEY, REWARDS } from "@/lib/points/config";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Free Grow (19 December 2026 ticket; docs/points.md): Grow given
 * to a chosen business for a number of days, the periods running and ended,
 * the month's limit for points, the switch of the Network's points, and
 * their totals. Every change is audited with it; every call asks for an
 * administrator again.
 */

const PATH = "/admin/free-grow";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Why a website cannot have it, in an administrator's words. */
const BLOCKED: Record<GrantBlock, string> = {
  not_found: "This website no longer exists.",
  agency: "This is one of RepGet's own workspaces. It already has every tool.",
  paid: "This website pays for a plan.",
  trial: "This website's free trial is running.",
  running: "Grow is already on for this website. Stop that period first, or wait for its end.",
  domain: "The same domain has a plan or a free period in another account.",
  unavailable: "There is no Grow plan to give.",
};

export type GrantRow = {
  id: string;
  websiteId: string | null;
  domain: string;
  source: "points" | "admin";
  days: number;
  daysLeft: number;
  startsAt: Date;
  endsAt: Date;
  stoppedAt: Date | null;
  stoppedBy: string | null;
  givenBy: string | null;
  note: string | null;
  pointsSpent: number;
};

const ENDED_SHOWN = 50;

export async function getFreeGrowAdmin() {
  await requireAdmin();
  const now = new Date();
  const columns = {
    id: planGrants.id,
    websiteId: planGrants.websiteId,
    domain: planGrants.domain,
    source: planGrants.source,
    days: planGrants.days,
    startsAt: planGrants.startsAt,
    endsAt: planGrants.endsAt,
    stoppedAt: planGrants.stoppedAt,
    stoppedBy: planGrants.stoppedBy,
    grantedBy: planGrants.grantedBy,
    member: user.email,
    note: planGrants.note,
    pointsSpent: planGrants.pointsSpent,
  };
  const isRunning = and(isNull(planGrants.stoppedAt), gt(planGrants.endsAt, now));
  const [[control], limit, used, running, ended, [totals], [holders]] = await Promise.all([
    db.select().from(platformControls).where(eq(platformControls.key, POINTS_CONTROL_KEY)).limit(1),
    readGrowWeeksLimit(),
    growWeeksThisMonth(db, now),
    db.select(columns).from(planGrants).leftJoin(user, eq(user.id, planGrants.userId)).where(isRunning).orderBy(planGrants.endsAt).limit(200),
    db
      .select(columns)
      .from(planGrants)
      .leftJoin(user, eq(user.id, planGrants.userId))
      .where(or(isNotNull(planGrants.stoppedAt), lte(planGrants.endsAt, now)))
      .orderBy(desc(sql`coalesce(${planGrants.stoppedAt}, ${planGrants.endsAt})`))
      .limit(ENDED_SHOWN),
    db
      .select({
        earned: sql<number>`coalesce(sum(${pointLedger.points}) filter (where ${pointLedger.kind} <> 'redeem'), 0)::int`,
        spent: sql<number>`coalesce(-sum(${pointLedger.points}) filter (where ${pointLedger.kind} = 'redeem'), 0)::int`,
        today: sql<number>`coalesce(sum(${pointLedger.points}) filter (where ${pointLedger.kind} <> 'redeem' and ${pointLedger.day} = ${now.toISOString().slice(0, 10)}), 0)::int`,
        invites: sql<number>`(count(*) filter (where ${pointLedger.kind} = 'invite'))::int`,
      })
      .from(pointLedger),
    db.select({ members: sql<number>`count(*)::int`, ready: sql<number>`(count(*) filter (where b.balance >= ${REWARDS[0].points}))::int` }).from(
      sql`(select sum(points) as balance from point_ledger group by user_id having sum(points) > 0) b`,
    ),
  ]);
  const view = (row: (typeof running)[number]): GrantRow => ({
    id: row.id,
    websiteId: row.websiteId,
    domain: row.domain,
    source: row.source === "admin" ? "admin" : "points",
    days: row.days,
    daysLeft: row.stoppedAt ? 0 : grantDaysLeft(row.endsAt, now),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    stoppedAt: row.stoppedAt,
    stoppedBy: row.stoppedBy,
    givenBy: row.source === "admin" ? row.grantedBy : row.member,
    note: row.note,
    pointsSpent: row.pointsSpent,
  });
  return {
    switch: { enabled: control?.enabled ?? false, updatedBy: control?.updatedBy ?? null, updatedAt: control?.updatedAt ?? null },
    limit,
    used,
    running: running.map(view),
    ended: ended.map(view),
    points: { ...totals, members: holders?.members ?? 0, ready: holders?.ready ?? 0 },
  };
}

export type GrantCandidate = { id: string; domain: string; name: string | null; workspace: string; blocked: string | null };

/** Websites by their address, business name or owner's workspace, each with the reason when it cannot have a free period. */
export async function searchFreeGrow(query: string): Promise<ActionResult<GrantCandidate[]>> {
  await requireAdmin();
  const text = String(query ?? "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/.*$/, "")
    .slice(0, 100);
  if (text.length < 2) return { ok: false, error: "Write at least 2 letters of the website or the business." };
  const like = `%${text.replace(/[\\%_]/g, (sign) => `\\${sign}`)}%`;
  const rows = await db
    .select({ id: websites.id, domain: websites.domain, name: websites.brandName, workspace: organization.name })
    .from(websites)
    .innerJoin(organization, eq(organization.id, websites.organizationId))
    .where(or(sql`${websites.domain} ilike ${like}`, sql`${websites.brandName} ilike ${like}`, sql`${organization.name} ilike ${like}`))
    .orderBy(sql`length(${websites.domain})`, websites.domain)
    .limit(8);
  const found: GrantCandidate[] = [];
  for (const row of rows) {
    const block = await grantBlock({ websiteId: row.id });
    found.push({ ...row, blocked: block ? BLOCKED[block] : null });
  }
  return { ok: true, data: found };
}

/** Gives Grow to one website from now, for the days chosen. Not counted in the month's limit for points. */
export async function giveFreeGrow(input: { websiteId: string; days: number; note?: string }): Promise<ActionResult<{ domain: string; endsAt: string }>> {
  const admin = await requireAdmin();
  const websiteId = String(input?.websiteId ?? "");
  const days = Number(input?.days);
  if (!UUID.test(websiteId)) return { ok: false, error: "Choose a website first." };
  if (!Number.isInteger(days) || days < 1 || days > GIFT_DAYS_MAX) return { ok: false, error: `The days must be a whole number from 1 to ${GIFT_DAYS_MAX}.` };
  const note = String(input?.note ?? "").trim().slice(0, 300) || null;
  const outcome = await db.transaction(async (tx) => {
    await lockGrants(tx);
    const block = await grantBlock({ websiteId }, tx);
    if (block) return { error: BLOCKED[block] };
    const [site] = await tx.select({ domain: websites.domain, organizationId: websites.organizationId }).from(websites).where(eq(websites.id, websiteId)).limit(1);
    const grant = await insertGrant(tx, { websiteId, days, source: "admin", grantedBy: admin.email, note });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "free_grow.given",
        targetType: "website",
        targetId: websiteId,
        organizationId: site.organizationId,
        summary: `Grow free for ${days} ${days === 1 ? "day" : "days"}: ${site.domain}`,
        detail: { grantId: grant.id, days, endsAt: grant.endsAt.toISOString(), note },
      },
      tx,
    );
    return { domain: site.domain, endsAt: grant.endsAt };
  });
  if ("error" in outcome) return { ok: false, error: outcome.error ?? "This website cannot have it." };
  // A website that never had a content plan gets its first one, as after a purchase (lib/points/actions.ts does the same).
  after(async () => {
    await planFirstIfDue(websiteId).catch((error: unknown) => console.error("[free-grow] the content plan could not be started", error));
  });
  revalidatePath(PATH);
  return { ok: true, data: { domain: outcome.domain, endsAt: outcome.endsAt.toISOString() } };
}

/** Ends a period now. What the website made stays; points spent on it do not come back. */
export async function stopFreeGrow(grantId: string): Promise<ActionResult<{ domain: string }>> {
  const admin = await requireAdmin();
  if (!UUID.test(String(grantId))) return { ok: false, error: "This period no longer exists." };
  const stopped = await db.transaction(async (tx) => {
    const row = await stopGrant(tx, grantId, admin.email);
    if (!row) return null;
    await recordAdminAction(
      { actorEmail: admin.email, action: "free_grow.stopped", targetType: "website", targetId: row.websiteId, summary: `Free Grow stopped: ${row.domain}`, detail: { grantId } },
      tx,
    );
    return row;
  });
  revalidatePath(PATH);
  return stopped ? { ok: true, data: { domain: stopped.domain } } : { ok: false, error: "This period had already ended." };
}

/** How many weeks of Grow points may start in a UTC month, all members together. 0 closes it. */
export async function setGrowWeeksLimit(value: number): Promise<ActionResult<{ limit: number }>> {
  const admin = await requireAdmin();
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 0 || limit > GROW_WEEKS_MAX) return { ok: false, error: `The limit must be a whole number from 0 to ${GROW_WEEKS_MAX}.` };
  await db.transaction(async (tx) => {
    const before = await readGrowWeeksLimit(tx);
    const now = new Date();
    await tx
      .insert(creditSettings)
      .values({ key: GROW_WEEKS_KEY, value: limit, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: creditSettings.key, set: { value: limit, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      { actorEmail: admin.email, action: "free_grow.limit_changed", targetType: "setting", targetId: GROW_WEEKS_KEY, summary: `Free Grow weeks a month for points: ${before} -> ${limit}`, detail: { before, after: limit } },
      tx,
    );
  });
  revalidatePath(PATH);
  return { ok: true, data: { limit } };
}

/** The switch of the points, the Network's own sign-up choice and the dashboard without a plan. */
export async function setNetworkPoints(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  if (typeof enabled !== "boolean") return { ok: false, error: "Choose on or off." };
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: POINTS_CONTROL_KEY, enabled, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: POINTS_CONTROL_KEY,
        summary: enabled ? "Network points and the Network's own sign-up are on" : "Network points and the Network's own sign-up are off",
        detail: { key: POINTS_CONTROL_KEY, enabled },
      },
      tx,
    );
  });
  revalidatePath(PATH);
  return { ok: true, data: { enabled } };
}
