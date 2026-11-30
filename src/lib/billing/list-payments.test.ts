import { beforeAll, describe, expect, it, vi } from "vitest";

import { organization, payments, plans, subscriptions } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The billing history carries the plan of each payment's subscription, from
 * our own rows, so the line can be written in the page's language (live test
 * 2026-11-29: Stripe's Italian invoice lines on an English page).
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { listPayments } from "@/lib/billing";

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  await test.db.insert(organization).values([
    { id: "org_a", name: "Example", slug: "example", createdAt: new Date() },
    { id: "org_b", name: "Other", slug: "other", createdAt: new Date() },
  ]);
  const row = { articleLimit: 30, keywordLimit: 100, siteLimit: 1, monthlyCredits: 0, currency: "eur", tier: "grow" };
  const [monthly, yearly] = await test.db
    .insert(plans)
    .values([
      { ...row, name: "Grow", interval: "month", priceCents: 14900, stripePriceId: "price_grow" },
      { ...row, name: "Grow (Annual)", interval: "year", priceCents: 149000, stripePriceId: "price_grow_year" },
    ])
    .returning();
  const [card] = await test.db
    .insert(subscriptions)
    .values([
      { organizationId: "org_a", provider: "stripe", stripeSubscriptionId: "sub_card", planId: monthly.id, status: "active" },
      { organizationId: "org_a", provider: "stripe", stripeSubscriptionId: "sub_older", planId: yearly.id, status: "active" },
      { organizationId: "org_b", provider: "stripe", stripeSubscriptionId: "sub_other_org", planId: yearly.id, status: "active" },
    ])
    .returning();
  const pay = (externalId: string, paidAt: string, extra: Partial<typeof payments.$inferInsert>) => ({
    organizationId: "org_a",
    provider: "stripe",
    externalId,
    amountCents: 8900,
    currency: "eur",
    status: "paid",
    paidAt: new Date(paidAt),
    ...extra,
  });
  await test.db.insert(payments).values([
    pay("in_trial", "2026-11-01T10:00:00Z", { amountCents: 0, description: "Prova gratuita per 1 × Grow", subscriptionId: card.id, providerSubscriptionId: "sub_card" }),
    pay("in_month", "2026-11-04T10:00:00Z", { description: "1 × Grow (a €149.00/mese)", subscriptionId: card.id, providerSubscriptionId: "sub_card" }),
    // Recorded before subscription_id was kept: matched by Stripe's id.
    pay("in_older", "2026-11-02T10:00:00Z", { description: "1 × Grow (Annual)", providerSubscriptionId: "sub_older" }),
    // Another workspace's subscription id is never matched.
    pay("in_stray", "2026-11-03T10:00:00Z", { description: "Stored line", providerSubscriptionId: "sub_other_org" }),
    pay("cap_addon", "2026-11-05T10:00:00Z", { provider: "paypal", description: "Top-up: 50 credits" }),
  ]);
});

describe("listPayments", () => {
  it("names each payment's plan and period, without (Annual), and keeps the stored line for the rest", async () => {
    const rows = await listPayments("org_a");
    const by = Object.fromEntries(rows.map((row) => [row.description, { planName: row.planName, planInterval: row.planInterval }]));
    expect(rows).toHaveLength(5);
    expect(by["Prova gratuita per 1 × Grow"]).toEqual({ planName: "Grow", planInterval: "month" });
    expect(by["1 × Grow (a €149.00/mese)"]).toEqual({ planName: "Grow", planInterval: "month" });
    expect(by["1 × Grow (Annual)"]).toEqual({ planName: "Grow", planInterval: "year" });
    expect(by["Stored line"]).toEqual({ planName: null, planInterval: null });
    expect(by["Top-up: 50 credits"]).toEqual({ planName: null, planInterval: null });
    // Newest first, as before.
    expect(rows.map((row) => row.paidAt.toISOString())).toEqual([...rows.map((row) => row.paidAt.toISOString())].sort().reverse());
  });
});
