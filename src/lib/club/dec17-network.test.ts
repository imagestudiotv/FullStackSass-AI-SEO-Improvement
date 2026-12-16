import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubConnections, clubMemberships, clubNotifications, clubProfiles, clubRpEvents, clubWeeklyPicks, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The Network redesign's base (16 Dec 2026 ticket, migration 0125) on the
 * migrations' own database: business connections, Business of the week, the
 * month's ranking and the side boxes.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { connectionCount, connectionMarks, listConnections, removeConnection, requestConnection, respondConnection } from "./business-connections";
import { ensureClubProfileForWebsite } from "./profiles";
import { discoverToday, loadSideBoxes, monthStartDay, reputationRanking } from "./rankings";
import { clearWeeklyPick, currentWeeklyPick, setWeeklyPick } from "./weekly-picks";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);
const NOW = new Date("2026-12-16T10:00:00Z");

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  await test.db.delete(clubConnections);
  await test.db.delete(clubRpEvents);
  await test.db.delete(clubWeeklyPicks);
  await test.db.delete(clubProfiles);
});

async function business() {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things.", industry: "Photography", country: "Italy", status: "ready" })
    .returning({ id: websites.id });
  const profile = await ensureClubProfileForWebsite(site.id, "sync");
  const [row] = await test.db.select({ handle: clubProfiles.handle }).from(clubProfiles).where(eq(clubProfiles.id, profile!.id));
  return { userId, id: profile!.id, handle: row.handle };
}
type Business = Awaited<ReturnType<typeof business>>;

const ask = (from: Business, to: Business, now = NOW) => requestConnection({ userId: from.userId, fromProfileId: from.id, toProfileId: to.id, now });
const hide = (one: Business) => test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, one.id));
const pro = (one: Business) => test.db.insert(clubMemberships).values({ profileId: one.id, product: "pro", provider: "stripe", status: "active", interval: "month" });
const points = (one: Business, amount: number, day: string) => test.db.insert(clubRpEvents).values({ profileId: one.id, amount, day, eventKey: randomUUID(), kind: "vote", reason: "post_upvote" });

describe("business connections", () => {
  it("are asked for, accepted and removed, with a notification each way", async () => {
    const [a, b] = [await business(), await business()];
    const asked = await ask(a, b);
    expect(asked).toMatchObject({ ok: true, mark: { state: "sent" } });
    // A second click changes nothing.
    expect(await ask(a, b)).toEqual(asked);
    expect((await connectionMarks(b.id, [a.id])).get(a.id)?.state).toBe("received");
    expect((await listConnections(b.id, "received")).map((row) => row.handle)).toEqual([a.handle]);
    const notices = await test.db.select({ kind: clubNotifications.kind }).from(clubNotifications).where(and(eq(clubNotifications.profileId, b.id), eq(clubNotifications.actorProfileId, a.id)));
    expect(notices).toEqual([{ kind: "connection_request" }]);

    const id = (asked as { mark: { id: string } }).mark.id;
    // Only the business that was asked answers.
    expect(await respondConnection({ userId: a.userId, connectionId: id, accept: true })).toEqual({ ok: false, error: "not_found" });
    expect(await respondConnection({ userId: b.userId, connectionId: id, accept: true })).toMatchObject({ ok: true, mark: { state: "connected" } });
    expect([await connectionCount(a.id), await connectionCount(b.id)]).toEqual([1, 1]);
    expect((await listConnections(a.id, "connected")).map((row) => row.handle)).toEqual([b.handle]);

    const stranger = await business();
    expect(await removeConnection({ userId: stranger.userId, connectionId: id })).toEqual({ ok: false, error: "not_found" });
    expect(await removeConnection({ userId: b.userId, connectionId: id })).toEqual({ ok: true, mark: { id: null, state: "none" } });
    expect(await connectionCount(a.id)).toBe(0);
  });

  it("let the declined side not ask again, while the other may", async () => {
    const [a, b] = [await business(), await business()];
    const asked = await ask(a, b);
    await respondConnection({ userId: b.userId, connectionId: (asked as { mark: { id: string } }).mark.id, accept: false });
    expect(await ask(a, b)).toEqual({ ok: false, error: "declined" });
    expect(await ask(b, a)).toMatchObject({ ok: true, mark: { state: "sent" } });
    expect(await ask(a, b)).toMatchObject({ ok: true, mark: { state: "connected" } });
  });

  it("refuse oneself, somebody else's profile and a hidden business", async () => {
    const [a, b] = [await business(), await business()];
    expect(await requestConnection({ userId: a.userId, fromProfileId: a.id, toProfileId: a.id })).toEqual({ ok: false, error: "self" });
    expect(await requestConnection({ userId: a.userId, fromProfileId: b.id, toProfileId: a.id })).toEqual({ ok: false, error: "no_profile" });
    await hide(b);
    expect(await ask(a, b)).toEqual({ ok: false, error: "not_found" });
  });

  it("leave a business hidden since out of the list", async () => {
    const [a, b] = [await business(), await business()];
    await ask(a, b);
    await ask(b, a);
    expect(await listConnections(a.id, "connected")).toHaveLength(1);
    await hide(b);
    expect(await listConnections(a.id, "connected")).toEqual([]);
  });
});

describe("the monthly ranking", () => {
  it("counts the points earned since the 1st, of visible Network businesses that earned some", async () => {
    const [a, b, c, hidden, listing] = [await business(), await business(), await business(), await business(), await business()];
    for (const one of [a, b, c, hidden]) await pro(one);
    await points(listing, 700, "2026-12-15");
    await points(a, 500, "2026-11-30");
    await points(a, 10, "2026-12-01");
    await points(b, 40, "2026-12-15");
    await points(hidden, 900, "2026-12-15");
    await hide(hidden);
    const month = await reputationRanking({ period: "month", limit: 10, now: NOW });
    expect(month.total).toBe(2);
    expect(month.entries.map((row) => [row.handle, row.points, row.position])).toEqual([[b.handle, 40, 1], [a.handle, 10, 2]]);
    const all = await reputationRanking({ period: "all", limit: 1, offset: 1, now: NOW });
    expect(all.total).toBe(2);
    expect(all.entries.map((row) => [row.handle, row.points, row.position])).toEqual([[b.handle, 40, 2]]);
    expect(month.entries.some((row) => row.handle === c.handle)).toBe(false);
    // "Top businesses this month" is the same list: no website listing, whatever it earned.
    expect((await loadSideBoxes([], NOW)).top.map((row) => row.handle)).toEqual([b.handle, a.handle]);
  });

  it("starts on the 1st in UTC", () => {
    expect(monthStartDay(new Date("2027-01-01T00:30:00+02:00"))).toBe("2026-12-01");
    expect(monthStartDay(new Date("2026-12-31T23:59:59Z"))).toBe("2026-12-01");
  });
});

describe("the side boxes", () => {
  it("offer visible businesses that are not the viewer's, the same all day", async () => {
    const [mine, b, hidden] = [await business(), await business(), await business()];
    await hide(hidden);
    const boxes = await loadSideBoxes([mine.id], NOW);
    expect(boxes.discover.map((row) => row.handle)).toEqual([b.handle]);
    expect(boxes.top).toEqual([]);
    expect(await discoverToday(3, [], NOW)).toEqual(await discoverToday(3, [], new Date("2026-12-16T22:00:00Z")));
  });
});

describe("Business of the week", () => {
  it("is the administrator's choice for the week, replaced and taken away", async () => {
    const [a, b] = [await business(), await business()];
    expect(await currentWeeklyPick(NOW)).toBeNull();
    expect(await setWeeklyPick({ handle: "nobody-here", adminEmail: "admin@mail.test", now: NOW })).toEqual({ ok: false, error: "profile" });
    expect(await setWeeklyPick({ handle: `@${a.handle}`, note: "  Great  work ", adminEmail: "admin@mail.test", now: NOW })).toMatchObject({ ok: true, replaced: false });
    expect(await currentWeeklyPick(NOW)).toMatchObject({ note: "Great work", business: { handle: a.handle } });
    const again = await setWeeklyPick({ handle: b.handle, adminEmail: "admin@mail.test", now: NOW });
    expect(again).toMatchObject({ ok: true, replaced: true });
    expect((await currentWeeklyPick(NOW))?.business.handle).toBe(b.handle);
    // Next week has its own; a business hidden since is not shown.
    expect(await currentWeeklyPick(new Date(NOW.getTime() + 7 * 86_400_000))).toBeNull();
    await hide(b);
    expect(await currentWeeklyPick(NOW)).toBeNull();
    expect(await clearWeeklyPick((again as { week: string }).week)).toBe(true);
    expect(await clearWeeklyPick((again as { week: string }).week)).toBe(false);
  });
});
