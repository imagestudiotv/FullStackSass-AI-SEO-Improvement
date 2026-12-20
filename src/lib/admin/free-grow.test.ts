import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, creditSettings, organization, planGrants, plans, pointLedger, subscriptions, user, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/** Admin -> Free Grow (19 Dec 2026 ticket; docs/points.md). */

let current: TestDb;
vi.mock("@/lib/db", () => ({
  isDatabaseConfigured: () => true,
  get db() {
    return current.db;
  },
}));
const guard = vi.hoisted(() => ({ requireAdmin: vi.fn(async () => ({ email: "ops@test.example" })) }));
vi.mock("@/lib/admin/guard", () => guard);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: (work: () => Promise<void>) => void work() }));
const first = vi.hoisted(() => ({ planFirstIfDue: vi.fn(async () => undefined) }));
vi.mock("@/lib/keywords/first-plan", () => first);

import { activeGrant, readGrowWeeksLimit } from "@/lib/plans/grants";
import { readPointsSwitch } from "@/lib/points/switch";
import { checkLimit } from "@/lib/usage";

import * as actions from "./free-grow";
import { getFreeGrowAdmin, giveFreeGrow, searchFreeGrow, setGrowWeeksLimit, setNetworkPoints, stopFreeGrow } from "./free-grow";

let growId: string;
async function website(name = "Test", status?: "active" | "trialing") {
  const orgId = `o_${randomUUID()}`;
  await current.db.insert(organization).values({ id: orgId, name, slug: orgId, createdAt: new Date() });
  const domain = `w${randomUUID().slice(0, 12)}.example`;
  const [site] = await current.db.insert(websites).values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: name, status: "ready" }).returning({ id: websites.id });
  if (status) await current.db.insert(subscriptions).values({ organizationId: orgId, websiteId: site.id, planId: growId, status });
  return { id: site.id, orgId, domain };
}
const audited = async () => (await current.db.select().from(adminAuditLog)).map((row) => row.action).sort();

beforeAll(async () => {
  current = await createTestDb();
  [{ id: growId }] = await current.db
    .insert(plans)
    .values({ name: "Grow", tier: "grow", interval: "month", priceCents: 8900, articleLimit: 30, keywordLimit: 400, siteLimit: 1, monthlyCredits: 250, isActive: true })
    .returning({ id: plans.id });
}, 120_000);

beforeEach(async () => {
  await current.client.exec("delete from point_ledger; delete from plan_grants; delete from admin_audit_log; delete from credit_settings; delete from platform_controls;");
  guard.requireAdmin.mockClear();
  guard.requireAdmin.mockResolvedValue({ email: "ops@test.example" });
  first.planFirstIfDue.mockClear();
});

describe("giving Grow", () => {
  it("starts it at once for the days chosen, starts the content plan, and is on record", async () => {
    const site = await website();
    const result = await giveFreeGrow({ websiteId: site.id, days: 14, note: "  A launch partner " });
    expect(result).toMatchObject({ ok: true, data: { domain: site.domain } });
    expect(await activeGrant(site.id)).toMatchObject({ source: "admin", days: 14 });
    // 14 of the month's 30 days: 14 of its 30 articles.
    expect(await checkLimit(site.id, "articles")).toMatchObject({ allowed: true, limit: 14 });
    expect(first.planFirstIfDue).toHaveBeenCalledWith(site.id);
    const [log] = await current.db.select().from(adminAuditLog);
    expect(log).toMatchObject({ action: "free_grow.given", actorEmail: "ops@test.example", targetId: site.id, organizationId: site.orgId });
    const data = await getFreeGrowAdmin();
    expect(data.running).toMatchObject([{ domain: site.domain, givenBy: "ops@test.example", note: "A launch partner", daysLeft: 14 }]);
    // A gift is not counted in the limit for points.
    expect(data.used).toEqual({ points: 0, admin: 2 });
  });

  it("refuses a website that pays, is in its trial, or already has a period, and wrong days", async () => {
    for (const status of ["active", "trialing"] as const) {
      const site = await website("Paying", status);
      expect((await giveFreeGrow({ websiteId: site.id, days: 7 })).ok).toBe(false);
    }
    const site = await website();
    for (const days of [0, -1, 1.5, 367, Number.NaN]) expect((await giveFreeGrow({ websiteId: site.id, days })).ok).toBe(false);
    expect((await giveFreeGrow({ websiteId: "nobody", days: 7 })).ok).toBe(false);
    expect((await giveFreeGrow({ websiteId: randomUUID(), days: 7 })).ok).toBe(false);
    const both = [await giveFreeGrow({ websiteId: site.id, days: 7 }), await giveFreeGrow({ websiteId: site.id, days: 7 })];
    expect(both.filter((result) => result.ok)).toHaveLength(1);
    expect(await current.db.select().from(planGrants)).toHaveLength(1);
    expect(await audited()).toEqual(["free_grow.given"]);
  });

  it("stops one, once", async () => {
    const site = await website();
    await giveFreeGrow({ websiteId: site.id, days: 30 });
    const [{ id }] = (await getFreeGrowAdmin()).running;
    expect(await stopFreeGrow(id)).toEqual({ ok: true, data: { domain: site.domain } });
    expect((await stopFreeGrow(id)).ok).toBe(false);
    expect((await stopFreeGrow("x")).ok).toBe(false);
    expect((await checkLimit(site.id, "articles")).allowed).toBe(false);
    const data = await getFreeGrowAdmin();
    expect(data.running).toEqual([]);
    expect(data.ended).toMatchObject([{ domain: site.domain, stoppedBy: "ops@test.example", daysLeft: 0 }]);
    expect(await audited()).toEqual(["free_grow.given", "free_grow.stopped"]);
  });
});

describe("the search", () => {
  it("finds by address and by name, says why one cannot have it, and takes signs as letters", async () => {
    const [free, paying] = [await website("Blue Bakery"), await website("Blue Bakery Two", "active")];
    const byName = await searchFreeGrow("blue bak");
    expect(byName.ok && byName.data.map((row) => [row.domain, row.blocked !== null]).sort()).toEqual([[free.domain, false], [paying.domain, true]].sort());
    const byAddress = await searchFreeGrow(`https://www.${free.domain}/about`);
    expect(byAddress.ok && byAddress.data.map((row) => row.id)).toEqual([free.id]);
    const signs = await searchFreeGrow("%%");
    expect(signs.ok && signs.data).toEqual([]);
    expect((await searchFreeGrow("a")).ok).toBe(false);
  });
});

describe("the limit, the switch and the totals", () => {
  it("saves a whole number of weeks, 20 until then", async () => {
    expect(await readGrowWeeksLimit()).toBe(20);
    expect(await setGrowWeeksLimit(8)).toEqual({ ok: true, data: { limit: 8 } });
    expect(await readGrowWeeksLimit()).toBe(8);
    for (const bad of [-1, 2.5, 5001, Number.NaN]) expect((await setGrowWeeksLimit(bad)).ok).toBe(false);
    expect(await current.db.select().from(creditSettings)).toHaveLength(1);
    expect(await audited()).toEqual(["free_grow.limit_changed"]);
  });

  it("turns the points on and off, off until then", async () => {
    expect(await readPointsSwitch()).toBe(false);
    await setNetworkPoints(true);
    expect(await readPointsSwitch()).toBe(true);
    await setNetworkPoints(false);
    expect(await readPointsSwitch()).toBe(false);
    expect((await setNetworkPoints("yes" as never)).ok).toBe(false);
    expect(await audited()).toEqual(["platform.control_changed", "platform.control_changed"]);
  });

  it("adds the points up", async () => {
    const userId = `u_${randomUUID()}`;
    await current.db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.example`, emailVerified: true, createdAt: new Date(), updatedAt: new Date() });
    const today = new Date().toISOString().slice(0, 10);
    await current.db.insert(pointLedger).values([
      { userId, points: 300, kind: "invite", eventKey: "a", day: "2026-12-01" },
      { userId, points: 3, kind: "visit", eventKey: "b", day: today },
    ]);
    expect((await getFreeGrowAdmin()).points).toEqual({ earned: 303, spent: 0, today: 3, invites: 1, members: 1, ready: 1 });
  });
});

describe("who may", () => {
  it("is asked again by every call, and nothing happens for anybody else", async () => {
    const site = await website();
    guard.requireAdmin.mockRejectedValue(new Error("not an administrator"));
    const calls: Record<string, () => Promise<unknown>> = {
      getFreeGrowAdmin: () => getFreeGrowAdmin(),
      searchFreeGrow: () => searchFreeGrow(site.domain),
      giveFreeGrow: () => giveFreeGrow({ websiteId: site.id, days: 7 }),
      stopFreeGrow: () => stopFreeGrow(randomUUID()),
      setGrowWeeksLimit: () => setGrowWeeksLimit(1),
      setNetworkPoints: () => setNetworkPoints(true),
    };
    // Every export of the module is callable from a browser: none may be left out here.
    expect(Object.keys(calls).sort()).toEqual(Object.keys(actions).sort());
    for (const call of Object.values(calls)) await expect(call()).rejects.toThrow("not an administrator");
    expect(await current.db.select().from(planGrants)).toEqual([]);
    expect(await audited()).toEqual([]);
    expect(readFileSync("src/lib/admin/free-grow.ts", "utf8").startsWith('"use server"')).toBe(true);
  });
});
