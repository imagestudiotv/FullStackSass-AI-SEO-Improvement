import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

/**
 * The daily Backlink Exchange matching on REAL Postgres, several runs at
 * once on their own connections - what PGlite (one connection) cannot show.
 * Now that the exchange is ON for every website, Free plan included
 * (client, 2026-12-04), a retried or overlapping daily run must still:
 *
 *   - give each waiting request ONE host (compare-and-set on the request);
 *   - never take a host past its monthly cap - FREE_EXCHANGE_MONTHLY_CAP on
 *     Free - even when two runs pick the same host at once (the cap is
 *     checked again under a per-host lock);
 *   - leave nothing for a later run to duplicate.
 */

const route = vi.hoisted(() => ({ store: null as unknown as AsyncLocalStorage<unknown>, fallback: null as unknown }));
vi.mock("@/lib/db", async () => {
  const { AsyncLocalStorage: Als } = await import("node:async_hooks");
  route.store = new Als();
  return {
    db: new Proxy({}, { get: (_t, p) => Reflect.get((route.store.getStore() ?? route.fallback) as object, p) }),
  };
});
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));

import { backlinkRequests, freePlanAccounts, networkSites, organization, placements, websites } from "@/lib/db/schema";

import { writeBacklinkExchange } from "./exchange-switch";
import { FREE_EXCHANGE_MONTHLY_CAP } from "./network-defaults";
import { matchWaitingRequests } from "./stalled";

const available = Boolean(testPostgresUrl());
const NICHE = "dental clinic";

describe.skipIf(!available)("Backlink Exchange matching on real Postgres", () => {
  type Db = typeof import("@/lib/db").db;
  let dbs: Db[];
  let dispose: () => Promise<void>;
  const on = <T>(i: number, fn: () => Promise<T>) => (route.store as AsyncLocalStorage<unknown>).run(dbs[i], fn);

  beforeAll(async () => {
    const created = await createPostgresTestDb(4, { prefix: "exchange_test" });
    dbs = created.dbs as unknown as Db[];
    dispose = created.dispose;
    route.fallback = dbs[0];
  }, 180_000);
  afterAll(async () => {
    await dispose?.();
  });
  beforeEach(async () => {
    for (const table of ["placements", "backlink_requests", "credit_settings", "network_sites", "free_plan_accounts", "websites", "organization"]) {
      await dbs[0].execute(sql.raw(`delete from ${table}`));
    }
  });

  async function site(options: { free?: boolean; cap?: number; exchange?: boolean; network?: boolean } = {}) {
    const orgId = `org_${randomUUID().slice(0, 8)}`;
    await dbs[0].insert(organization).values({ id: orgId, name: orgId, slug: orgId, createdAt: new Date() });
    const domain = `${orgId}.test`;
    const [row] = await dbs[0]
      .insert(websites)
      .values({ organizationId: orgId, url: `https://${domain}`, domain, status: "ready", industry: NICHE })
      .returning({ id: websites.id });
    if (options.free) await dbs[0].insert(freePlanAccounts).values({ organizationId: orgId, websiteId: row.id, domain, userId: null });
    if (options.network ?? true) await dbs[0].insert(networkSites).values({ websiteId: row.id, acceptingLinks: true, monthlyCap: options.cap ?? 10, niche: NICHE });
    if (options.exchange !== undefined) await writeBacklinkExchange(row.id, options.exchange, null, dbs[0]);
    return row.id;
  }

  async function waiting(websiteId: string, n: number) {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const at = new Date(Date.now() - (n - i) * 60_000);
      const [row] = await dbs[0]
        .insert(backlinkRequests)
        .values({ websiteId, targetUrl: `https://example.test/${randomUUID().slice(0, 6)}`, status: "pending", creditsReserved: 10, createdAt: at, updatedAt: at })
        .returning({ id: backlinkRequests.id });
      ids.push(row.id);
    }
    return ids;
  }

  const perHost = async () => {
    const rows = await dbs[0].select({ host: placements.hostWebsiteId, request: placements.requestId }).from(placements);
    const hosts = new Map<string, number>();
    for (const row of rows) hosts.set(row.host!, (hosts.get(row.host!) ?? 0) + 1);
    return { rows, hosts };
  };

  it("runs at once give each request one host and never take a host past its cap (Free: FREE_EXCHANGE_MONTHLY_CAP)", async () => {
    // Free requesters and a paid one, all in the same field - not hosts themselves, so the capacity is the two hosts'.
    const requesters = [await site({ free: true, network: false }), await site({ free: true, network: false }), await site({ network: false })];
    const freeHost = await site({ free: true, cap: 10 });
    const paidHost = await site({ cap: 4 });
    // Switched off: never chosen, Free or not.
    const offHost = await site({ free: true, exchange: false });
    const requests = (await Promise.all(requesters.map((id) => waiting(id, 4)))).flat();
    const capacity = FREE_EXCHANGE_MONTHLY_CAP + 4;
    expect(requests.length).toBeGreaterThan(capacity);

    let said = 0;
    for (let round = 0; round < 3; round++) {
      const results = await Promise.all([1, 2, 3].map((i) => on(i, () => matchWaitingRequests())));
      said += results.reduce((a, b) => a + b, 0);
      const { rows, hosts } = await perHost();
      // What the runs said they matched is exactly what was written.
      expect(said).toBe(rows.length);
      // One placement per request.
      expect(new Set(rows.map((row) => row.request)).size).toBe(rows.length);
      expect(hosts.get(freeHost) ?? 0).toBeLessThanOrEqual(FREE_EXCHANGE_MONTHLY_CAP);
      expect(hosts.get(paidHost) ?? 0).toBeLessThanOrEqual(4);
      expect(hosts.has(offHost)).toBe(false);
    }

    // Settled: every place taken, the rest still waiting, and another run changes nothing.
    const { rows, hosts } = await perHost();
    expect(rows).toHaveLength(capacity);
    expect(hosts.get(freeHost)).toBe(FREE_EXCHANGE_MONTHLY_CAP);
    expect(hosts.get(paidHost)).toBe(4);
    expect(await Promise.all([1, 2].map((i) => on(i, () => matchWaitingRequests())))).toEqual([0, 0]);
    expect((await perHost()).rows).toHaveLength(capacity);
    const statuses = await dbs[0].select({ status: backlinkRequests.status }).from(backlinkRequests);
    expect(statuses.filter((row) => row.status === "matched")).toHaveLength(capacity);
    expect(statuses.filter((row) => row.status === "pending")).toHaveLength(requests.length - capacity);
  });

  it("the same run repeated (an Inngest retry) on one request at once matches it once", async () => {
    const requester = await site({ free: true });
    await site({ free: true });
    await site();
    const [only] = await waiting(requester, 1);
    const results = await Promise.all([1, 2, 3].map((i) => on(i, () => matchWaitingRequests())));
    expect(results.reduce((a, b) => a + b, 0)).toBe(1);
    expect(await dbs[0].select().from(placements).where(eq(placements.requestId, only))).toHaveLength(1);
  });
});
