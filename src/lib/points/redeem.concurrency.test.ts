import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

/**
 * Points on REAL Postgres, every click on its own connection (PGlite has one,
 * so it can only run them in turn). Skipped unless TEST_POSTGRES_URL names a
 * disposable server (src/test/postgres.ts).
 */

vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: () => { throw new Error("the shared db is not used here"); } }), isDatabaseConfigured: () => true }));

import { eq } from "drizzle-orm";

import { creditSettings, member, organization, planGrants, platformControls, plans, pointLedger, user, websites } from "@/lib/db/schema";
import { GROW_WEEKS_KEY } from "@/lib/plans/grant-rules";

import { POINTS_CONTROL_KEY } from "./config";
import { recordVisit } from "./earn";
import { pointBalance } from "./ledger";
import { redeemPoints } from "./redeem";

const available = Boolean(testPostgresUrl());

describe.skipIf(!available)("points on real Postgres", () => {
  type Created = Awaited<ReturnType<typeof createPostgresTestDb>>;
  let dbs: Created["dbs"];
  let dispose: () => Promise<void>;

  beforeAll(async () => {
    const created = await createPostgresTestDb(4, { prefix: "points_test" });
    dbs = created.dbs;
    dispose = created.dispose;
    await dbs[0].insert(platformControls).values({ key: POINTS_CONTROL_KEY, enabled: true }).onConflictDoUpdate({ target: platformControls.key, set: { enabled: true } });
    await dbs[0].insert(plans).values({ name: "Grow", tier: "grow", interval: "month", priceCents: 8900, articleLimit: 30, keywordLimit: 400, siteLimit: 1, monthlyCredits: 250, isActive: true });
  }, 120_000);

  afterAll(async () => {
    await dispose?.();
  });

  async function account(points: number, sites = 1) {
    const userId = `u_${randomUUID()}`;
    const now = new Date("2026-12-01T00:00:00Z");
    await dbs[0].insert(user).values({ id: userId, name: "Test", email: `${userId}@test.example`, emailVerified: true, createdAt: now, updatedAt: now });
    const ids: string[] = [];
    for (let i = 0; i < sites; i++) {
      const orgId = `org_${randomUUID()}`;
      await dbs[0].insert(organization).values({ id: orgId, name: "Test", slug: orgId, createdAt: now });
      await dbs[0].insert(member).values({ id: randomUUID(), userId, organizationId: orgId, role: "owner", createdAt: now });
      const [row] = await dbs[0].insert(websites).values({ organizationId: orgId, url: `https://${orgId}.example`, domain: `${orgId}.example`, status: "ready" }).returning({ id: websites.id });
      ids.push(row.id);
    }
    if (points) await dbs[0].insert(pointLedger).values({ userId, points, kind: "invite", eventKey: `start:${userId}`, day: "2026-12-01" });
    return { userId, sites: ids };
  }

  it("spends once when the button is pressed in several tabs at the same moment", async () => {
    const one = await account(600, 3);
    const results = await Promise.all([
      redeemPoints({ userId: one.userId, websiteId: one.sites[0], reward: "week" }, dbs[1] as never),
      redeemPoints({ userId: one.userId, websiteId: one.sites[0], reward: "week" }, dbs[2] as never),
      redeemPoints({ userId: one.userId, websiteId: one.sites[0], reward: "week" }, dbs[3] as never),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await pointBalance(one.userId, dbs[0] as never)).toBe(350);
    // 350 points are one week more, on another website: of two at once, one.
    const more = await Promise.all([1, 2].map((n) => redeemPoints({ userId: one.userId, websiteId: one.sites[n], reward: "week" }, dbs[n] as never)));
    expect(more.filter((result) => result.ok)).toHaveLength(1);
    expect(await pointBalance(one.userId, dbs[0] as never)).toBe(100);
  });

  it("gives the month's last free week to one of two members", async () => {
    const used = await dbs[0].select().from(planGrants);
    await dbs[0].insert(creditSettings).values({ key: GROW_WEEKS_KEY, value: used.length + 1 });
    const [a, b] = [await account(300), await account(300)];
    const results = await Promise.all([a, b].map((one, n) => redeemPoints({ userId: one.userId, websiteId: one.sites[0], reward: "week" }, dbs[n + 1] as never)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toMatchObject([{ error: "month" }]);
    expect([await pointBalance(a.userId, dbs[0] as never), await pointBalance(b.userId, dbs[0] as never)].sort((x, y) => x - y)).toEqual([50, 300]);
  });

  it("counts one visit a day, however many tabs open", async () => {
    const one = await account(0);
    await Promise.all(dbs.map((db) => recordVisit(one.userId, null, { now: new Date("2026-12-20T10:00:00Z") }, db as never)));
    expect(await dbs[0].select().from(pointLedger).where(eq(pointLedger.userId, one.userId))).toHaveLength(1);
  });
});
