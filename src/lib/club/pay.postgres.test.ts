import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

/**
 * Promo credits and Network fulfilment on REAL Postgres, separate
 * connections at once (TEST_POSTGRES_URL; skipped without it) - PGlite has
 * one connection, so it cannot show a race:
 * - 12 spends of 3 credits fired at a wallet of 10 from 4 connections: 3 go
 *   through, the balance ends at 1, never below 0;
 * - the same checkout's webhook delivered 8 times at once: one grant.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));
vi.mock("@/lib/email/send", () => ({ sendEmail: async () => ({ ok: true, id: "msg" }) }));

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubPromoLedger, clubPurchases, websites } from "@/lib/db/schema";
import type { Database } from "@/lib/db/types";

import { fulfilClubPurchase } from "./fulfil";
import { ensureClubProfileForWebsite } from "./profiles";
import { grantPromoCredits, promoBalance, spendPromoCredits } from "./promo-credits";
import { createPendingPurchase } from "./purchases";

const tag = () => randomUUID().slice(0, 8);

describe.skipIf(!testPostgresUrl())("Network promo credits and fulfilment on independent PostgreSQL connections", () => {
  let dbs: Database[];
  let dispose: () => Promise<void>;

  beforeAll(async () => {
    const created = await createPostgresTestDb(4, { prefix: "club_pay_test" });
    dbs = created.dbs as unknown as Database[];
    dispose = created.dispose;
    state.db = dbs[0];
  }, 600_000);
  afterAll(async () => {
    await dispose?.();
  });

  async function profile() {
    const [one] = dbs;
    const ownerId = `u_${tag()}`;
    await one.insert(user).values({ id: ownerId, name: "Owner", email: `${ownerId}@mail.test`, emailVerified: true });
    const orgId = `org_${tag()}`;
    await one.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
    await one.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
    const domain = `biz-${tag()}.com`;
    const [site] = await one.insert(websites).values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, status: "ready" }).returning({ id: websites.id });
    const profileId = (await ensureClubProfileForWebsite(site.id, "sync", one))!.id;
    return { ownerId, orgId, profileId };
  }

  it("never lets concurrent spends take a wallet below zero", async () => {
    const who = await profile();
    await grantPromoCredits({ profileId: who.profileId, amount: 10, reason: "seed", idempotencyKey: `seed:${who.profileId}` }, dbs[0]);
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, n) =>
        dbs[n % dbs.length].transaction((tx) => spendPromoCredits(tx, { profileId: who.profileId, amount: 3, idempotencyKey: `race:${randomUUID()}`, reason: "race" })),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(3);
    expect(results.filter((result) => !result.ok)).toHaveLength(9);
    expect(await promoBalance(who.profileId, dbs[0])).toBe(1);
  });

  it("grants a checkout once when its webhook arrives many times at once", async () => {
    const who = await profile();
    const purchaseId = await createPendingPurchase(
      { product: "credits_25", provider: "stripe", target: { profileId: who.profileId, organizationId: who.orgId, businessName: "B" }, userId: who.ownerId, details: {} },
      dbs[0],
    );
    const payment = { provider: "stripe" as const, reference: `cs_${tag()}`, amountCents: 2500, currency: "eur" };
    const results = await Promise.all(Array.from({ length: 8 }, (_, n) => fulfilClubPurchase(purchaseId, payment, dbs[n % dbs.length])));
    expect(results.filter((result) => result.granted)).toHaveLength(1);
    expect(await promoBalance(who.profileId, dbs[0])).toBe(25);
    expect(await dbs[0].select().from(clubPromoLedger).where(eq(clubPromoLedger.profileId, who.profileId))).toHaveLength(1);
    const [purchase] = await dbs[0].select({ status: clubPurchases.status }).from(clubPurchases).where(eq(clubPurchases.id, purchaseId));
    expect(purchase.status).toBe("paid");
  });
});
