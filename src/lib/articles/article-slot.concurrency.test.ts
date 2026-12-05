import { AsyncLocalStorage } from "node:async_hooks";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

/**
 * An article's monthly slot under contention, on REAL Postgres with each
 * party on its own connection (PGlite has one, so it can only run them in
 * turn). The slot is held from admission, used up only when the article is
 * delivered, and given back if the run fails for good (lib/articles/
 * spending.ts; owner, 5 Dec 2026). Whatever arrives at once, a website never
 * has more live slots than its allowance, and one article uses at most one.
 */

const route = vi.hoisted(() => ({ store: null as unknown as AsyncLocalStorage<unknown>, fallback: null as unknown }));
vi.mock("@/lib/articles/format", async (original) => ({
  ...(await original<object>()),
  classifyArticleFormat: async () => ({ format: "guide", minItems: null, basis: "keyword", results: 0 }),
}));
vi.mock("@/lib/db", async () => {
  const { AsyncLocalStorage: Als } = await import("node:async_hooks");
  route.store = new Als();
  return { db: new Proxy({}, { get: (_t, p) => Reflect.get((route.store.getStore() ?? route.fallback) as object, p) }) };
});
const queue = vi.hoisted(() => ({ send: vi.fn(async () => ({ ids: [] })), createFunction: vi.fn() }));
vi.mock("@/inngest/client", () => ({ inngest: queue }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));

import { queueArticleForCalendarItem, requeueArticle } from "@/inngest/functions/generate-article";
import { articleSpending, returnUndelivered } from "@/lib/articles/spending";
import { db } from "@/lib/db";
import type { Reservation } from "@/lib/billing/spend-quota";
import { articles, calendarItems, spendReservations } from "@/lib/db/schema";
import type { TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";
import { checkLimit } from "@/lib/usage";

const available = Boolean(testPostgresUrl());
const ROUNDS = 5;

describe.skipIf(!available)("article slots, racing on real Postgres", () => {
  type Db = typeof import("@/lib/db").db;
  let dbs: Db[];
  let dispose: () => Promise<void>;
  const on = <T>(i: number, fn: () => Promise<T>) => (route.store as AsyncLocalStorage<unknown>).run(dbs[i], fn);

  beforeAll(async () => {
    const created = await createPostgresTestDb(4);
    dbs = created.dbs as unknown as Db[];
    dispose = created.dispose;
    route.fallback = dbs[0];
  }, 180_000);
  afterAll(async () => {
    await dispose?.();
  }, 180_000);

  async function site(articleLimit: number) {
    const seeded = await seedWebsite({ db: dbs[0] } as unknown as TestDb, { articleLimit });
    const items = await dbs[0]
      .insert(calendarItems)
      .values(Array.from({ length: 6 }, (_, i) => ({ websiteId: seeded.websiteId, title: `Topic ${i}`, status: "planned" })))
      .returning({ id: calendarItems.id });
    return { ...seeded, items: items.map((item) => item.id) };
  }

  /** The reservations of the last queued generation job. */
  const lastJob = () => (queue.send.mock.calls.at(-1) as unknown as [{ data: { articleId: string; reservations: Reservation[] } }])[0].data;

  async function admit(websiteId: string, item: string) {
    const outcome = await on(0, () => queueArticleForCalendarItem(websiteId, item));
    if (!outcome.ok) throw new Error(outcome.error);
    return lastJob();
  }

  /** What save-article does: hold, then use the slot inside the transaction that saves the article. */
  const deliver = (websiteId: string, reservations: Reservation[]) => async () => {
    const spending = articleSpending(websiteId, reservations);
    await spending.holdSlots();
    await db.transaction(async (tx) => spending.deliver(tx));
  };

  const live = async (websiteId: string) =>
    (await dbs[0].select({ state: spendReservations.state }).from(spendReservations).where(eq(spendReservations.key, `articles:${websiteId}`)))
      .filter((row) => row.state !== "released").length;

  it("deliveries, failures and new requests at once never exceed the allowance", async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { websiteId, items } = await site(2);
      const delivering = await admit(websiteId, items[0]);
      const failing = await admit(websiteId, items[1]);

      const [, , ...requests] = await Promise.allSettled([
        on(0, deliver(websiteId, delivering.reservations)),
        on(1, () => returnUndelivered(failing.reservations)),
        on(2, () => queueArticleForCalendarItem(websiteId, items[2])),
        on(3, () => queueArticleForCalendarItem(websiteId, items[3])),
      ]);
      const accepted = requests.filter((r) => r.status === "fulfilled" && r.value.ok).length;

      // At most the one slot the failure gave back went to a new request.
      expect(accepted).toBeLessThanOrEqual(1);
      expect(await live(websiteId)).toBe(1 + accepted);
      expect((await on(0, () => checkLimit(websiteId, "articles"))).used).toBeLessThanOrEqual(2);
    }
  }, 120_000);

  it("one slot delivered several times at once, and racing onFailure, ends once", async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { websiteId, items } = await site(1);
      const job = await admit(websiteId, items[0]);

      const outcomes = await Promise.allSettled([
        on(0, deliver(websiteId, job.reservations)),
        on(1, deliver(websiteId, job.reservations)),
        on(2, deliver(websiteId, job.reservations)),
        on(3, () => returnUndelivered(job.reservations)),
      ]);

      /*
        Delivered if any delivery committed - once, whichever won; a release
        after that changes nothing, and one before it is re-taken by the next
        hold. Given back only if every delivery was refused (released between
        its hold and its transaction).
      */
      const [row] = await dbs[0].select().from(spendReservations).where(eq(spendReservations.id, job.reservations[0].id));
      const deliveredOnce = outcomes.slice(0, 3).some((outcome) => outcome.status === "fulfilled");
      expect(row.state).toBe(deliveredOnce ? "consumed" : "released");
      if (deliveredOnce) expect(row.spendOutcome).toBe("delivered");
      expect(await live(websiteId)).toBeLessThanOrEqual(1);
      const rows = await dbs[0].select().from(spendReservations).where(eq(spendReservations.key, `articles:${websiteId}`));
      expect(rows).toHaveLength(1);
    }
  }, 120_000);

  it("presses retrying one failed article at once queue one job and take one monthly slot", async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { websiteId, items } = await site(5);
      const failed = await admit(websiteId, items[0]);
      await on(0, () => returnUndelivered(failed.reservations));
      await dbs[0].update(articles).set({ status: "failed" }).where(eq(articles.id, failed.articleId));

      const outcomes = await Promise.all(
        [0, 1, 2, 3].map((i) => on(i, () => requeueArticle({ websiteId, articleId: failed.articleId, status: "queued" }))),
      );

      expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1);
      // The failed run's slot (released) and the winner's: the losers gave theirs back.
      expect(await live(websiteId)).toBe(1);
    }
  }, 120_000);
});
