import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { organization, plans, subscriptions, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Live test 2026-11-29: a card subscription moved by hand in Stripe's
 * dashboard (Grow EUR 149 with the LP40_GROW_M coupon), whose checkout never
 * carried the offer.
 *  - Its launch price is recorded by the webhook sync from the coupon Stripe
 *    has on it, and the plan screen reads it without asking Stripe.
 *  - A price no plan row has is said loudly, not kept silently.
 * Stripe and email are replaced at their boundary, against a disposable PGlite.
 */

const state = vi.hoisted(() => ({ db: null as unknown, subscription: null as unknown, retrieve: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
vi.mock("@/lib/stripe/client", () => ({
  stripe: { subscriptions: { retrieve: state.retrieve, cancel: vi.fn() } },
}));
const mail = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email/send", () => mail);

import { launchPriceOf } from "@/lib/billing/launch-price";
import { hasLaunchPrice } from "@/lib/billing/repget-subscription";
import { syncStripeSubscription } from "@/lib/billing/stripe-events";

let test: TestDb;
let siteId: string;
let growId: string;
let oldGrowId: string;
const SUB = "sub_fixture_1";

function stripeSubscription(fields: { price?: string; metadata?: Record<string, string>; discounts?: unknown[]; status?: string } = {}) {
  return {
    id: SUB,
    status: fields.status ?? "active",
    customer: "cus_fixture",
    metadata: { organizationId: "org_a", websiteId: siteId, ...fields.metadata },
    cancel_at_period_end: false,
    cancel_at: null,
    discounts: fields.discounts ?? [],
    items: { data: [{ price: { id: fields.price ?? "price_grow" }, current_period_start: 1_790_000_000, current_period_end: 1_792_600_000 }] },
  };
}

const coupon = (id: string) => ({ id: "di_fixture", source: { coupon: { id } } });

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  await test.db.insert(organization).values({ id: "org_a", name: "Example", slug: "example", createdAt: new Date() });
  const [site] = await test.db.insert(websites).values({ organizationId: "org_a", url: "https://example.org", domain: "example.org" }).returning();
  siteId = site.id;
  const row = { articleLimit: 30, keywordLimit: 100, siteLimit: 1, monthlyCredits: 0, currency: "eur", tier: "grow", interval: "month" };
  const [grow, old] = await test.db
    .insert(plans)
    .values([
      { ...row, name: "Grow", priceCents: 14900, stripePriceId: "price_grow", catalogVersion: 2 },
      { ...row, name: "Grow", priceCents: 9900, stripePriceId: "price_grow_old", catalogVersion: 1, isActive: false },
    ])
    .returning();
  growId = grow.id;
  oldGrowId = old.id;
});

beforeEach(() => {
  state.retrieve.mockReset();
  mail.sendEmail.mockReset();
  mail.sendEmail.mockResolvedValue(undefined);
  process.env.ADMIN_EMAILS = "staff@example.org";
});

async function sync(subscription: ReturnType<typeof stripeSubscription>) {
  state.retrieve.mockResolvedValue(subscription);
  return syncStripeSubscription(SUB);
}

describe("the launch price, as Stripe has it", () => {
  it("reads the coupon: discounts are expanded when the subscription is read", async () => {
    await sync(stripeSubscription());
    expect(state.retrieve).toHaveBeenCalledWith(SUB, { expand: ["discounts"] });
  });

  it("an LP40 coupon put on by hand: its payments are at the launch price, a plan change does not keep it", async () => {
    await sync(stripeSubscription({ discounts: [coupon("LP40_GROW_M")] }));
    expect(await launchPriceOf(test.db, siteId)).toEqual({ kept: false, own: true });
    // The portal still offers its plan changes, as for a promotion code's coupon.
    expect(await hasLaunchPrice("org_a")).toBe(false);
  });

  it("the offer in Stripe's metadata, as after setting repget_offer by hand: kept through a plan change, the portal offers none", async () => {
    await sync(stripeSubscription({ metadata: { repget_offer: "REPGET" }, discounts: [coupon("LP40_GROW_M")] }));
    expect(await launchPriceOf(test.db, siteId)).toEqual({ kept: true, own: true });
    expect(await hasLaunchPrice("org_a")).toBe(true);
  });

  it("another coupon, a bare discount id, or none: no launch price, and the record goes", async () => {
    await sync(stripeSubscription({ discounts: [coupon("LP40_GROW_M")] }));
    await sync(stripeSubscription({ discounts: [coupon("PARTNER10"), "di_not_expanded"] }));
    expect(await launchPriceOf(test.db, siteId)).toEqual({ kept: false, own: false });
    await sync(stripeSubscription({ discounts: [coupon("LP40_GROW_M")] }));
    await sync(stripeSubscription());
    expect(await launchPriceOf(test.db, siteId)).toEqual({ kept: false, own: false });
  });

  it("an ended subscription's record does not count", async () => {
    await sync(stripeSubscription({ discounts: [coupon("LP40_GROW_M")], status: "canceled" }));
    expect(await launchPriceOf(test.db, siteId)).toEqual({ kept: false, own: false });
  });
});

describe("a price no plan row has", () => {
  it("keeps the earlier plan, and says so to the log and to staff with the subscription and the price", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await sync(stripeSubscription({ price: "price_grow_old" }));
    const [before] = await test.db.select().from(subscriptions).where(eq(subscriptions.stripeSubscriptionId, SUB));
    expect(before.planId).toBe(oldGrowId);
    expect(log).not.toHaveBeenCalled();
    expect(mail.sendEmail).not.toHaveBeenCalled();

    await sync(stripeSubscription({ price: "price_adhoc_149" }));
    const [after] = await test.db.select().from(subscriptions).where(eq(subscriptions.stripeSubscriptionId, SUB));
    expect(after.planId).toBe(oldGrowId);
    const said = log.mock.calls.map((call) => String(call[0])).join("\n");
    expect(said).toContain(SUB);
    expect(said).toContain("price_adhoc_149");
    expect(mail.sendEmail).toHaveBeenCalledTimes(1);
    expect(mail.sendEmail.mock.calls[0][0]).toMatchObject({ to: "staff@example.org" });
    expect(mail.sendEmail.mock.calls[0][0].text).toContain("price_adhoc_149");

    // On the plan's own price again: the row follows, nothing more is said.
    log.mockClear();
    mail.sendEmail.mockClear();
    await sync(stripeSubscription({ price: "price_grow" }));
    const [fixed] = await test.db.select().from(subscriptions).where(eq(subscriptions.stripeSubscriptionId, SUB));
    expect(fixed.planId).toBe(growId);
    expect(log).not.toHaveBeenCalled();
    expect(mail.sendEmail).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("an ended subscription is not worth an alert", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await sync(stripeSubscription({ price: "price_adhoc_149", status: "canceled" }));
    expect(mail.sendEmail).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
