import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { seedOpportunitySite } from "@/test/opportunity-sites";
import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

/**
 * Who the daily job picks, on a REAL Postgres (15 Dec: the query compared
 * each plan, crawl and run with its OWN id, so nobody was ever picked).
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { creditSettings, websiteOpportunityRuns } from "@/lib/db/schema";
import { candidates } from "@/lib/opportunities/run";
import { optOutKey } from "@/lib/opportunities/settings";

describe.skipIf(!testPostgresUrl())("today's websites on PostgreSQL", () => {
  type Db = typeof import("@/lib/db").db;
  let db: Db;
  let dispose: () => Promise<void>;

  beforeAll(async () => {
    const created = await createPostgresTestDb(1, { prefix: "opportunities_test" });
    db = created.dbs[0] as unknown as Db;
    state.db = db;
    dispose = created.dispose;
  }, 600_000);
  afterAll(async () => {
    await dispose?.();
  }, 180_000);

  it("picks a Free website with a finished Website Health check, and one without", async () => {
    const now = new Date();
    const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
    const crawled = await seedOpportunitySite(db, { plan: "free", crawl: "completed" });
    const uncrawled = await seedOpportunitySite(db, { plan: "free", ageDays: 9 });
    const trial = await seedOpportunitySite(db, { plan: "trial", ageDays: 8 });
    const paid = await seedOpportunitySite(db, { plan: "paid", ageDays: 7 });
    const seenLongAgo = await seedOpportunitySite(db, { plan: "paid", ageDays: 60 });
    // Never picked: no plan, too new, opted out, a Free website looked at once, a paid one looked at this week.
    await seedOpportunitySite(db, { plan: "none" });
    const newest = await seedOpportunitySite(db, { plan: "free", ageDays: 1 });
    const optedOut = await seedOpportunitySite(db, { plan: "free" });
    await db.insert(creditSettings).values({ key: optOutKey(optedOut.websiteId), value: 1 });
    const freeDone = await seedOpportunitySite(db, { plan: "free", ageDays: 90 });
    const recent = await seedOpportunitySite(db, { plan: "paid" });
    await db.insert(websiteOpportunityRuns).values([
      { websiteId: seenLongAgo.websiteId, organizationId: seenLongAgo.orgId, status: "done", startedAt: ago(20) },
      { websiteId: freeDone.websiteId, organizationId: freeDone.orgId, status: "done", startedAt: ago(60) },
      { websiteId: recent.websiteId, organizationId: recent.orgId, status: "done", startedAt: ago(3) },
    ]);

    const picked = await candidates(now);
    expect(picked.map((row) => [row.websiteId, row.plan])).toEqual([
      [crawled.websiteId, "free"],
      [uncrawled.websiteId, "free"],
      [trial.websiteId, "trial"],
      [paid.websiteId, "paid"],
      [seenLongAgo.websiteId, "paid"],
    ]);
    expect(picked.at(-1)?.lastRunAt).toBeInstanceOf(Date);
    // The administrators' number of days.
    expect((await candidates(now, 0)).map((row) => row.websiteId)).toContain(newest.websiteId);
    expect((await candidates(now, 30)).map((row) => row.websiteId)).toEqual([seenLongAgo.websiteId]);
  });
});
