import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubMemberships, clubPromoLedger, clubPurchases, payments, subscriptions, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Network purchases through RepGet's real Stripe event handler
 * (lib/billing/stripe-events.ts processStripeEvent), Stripe itself stubbed:
 * a completed checkout carrying clubPurchaseId is granted once however
 * often it is delivered; a Network Pro subscription's events and invoices
 * update its membership and are never taken for a plan.
 */

const state = vi.hoisted(() => ({ db: null as unknown, subscription: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));
vi.mock("@/lib/email/send", () => ({ sendEmail: async () => ({ ok: true, id: "msg" }) }));
vi.mock("@/lib/partners/presentation/webhooks", () => ({ recordPartnerPlatformWork: vi.fn() }));
vi.mock("@/lib/stripe/client", () => ({
  isStripeConfigured: () => true,
  stripe: { subscriptions: { retrieve: async () => state.subscription }, checkout: { sessions: {} } },
}));

import { processStripeEvent } from "@/lib/billing/stripe-events";

import { promoBalance } from "./promo-credits";
import { ensureClubProfileForWebsite } from "./profiles";
import { createPendingPurchase } from "./purchases";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club-webhook");
  test = await createTestDb();
  state.db = test.db;
}, 120_000);

async function buyer() {
  const ownerId = `u_${tag()}`;
  await test.db.insert(user).values({ id: ownerId, name: "Owner", email: `${ownerId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db.insert(websites).values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, status: "ready" }).returning({ id: websites.id });
  const profileId = (await ensureClubProfileForWebsite(site.id, "sync"))!.id;
  return { ownerId, orgId, profileId };
}

const event = (type: string, object: unknown) => ({ id: `evt_${tag()}`, type, data: { object } }) as unknown as Stripe.Event;

describe("Network purchases in the Stripe webhook", () => {
  it("grants a credit pack once when the completed checkout is delivered again", async () => {
    const who = await buyer();
    const purchaseId = await createPendingPurchase({ product: "credits_5", provider: "stripe", target: { profileId: who.profileId, organizationId: who.orgId, businessName: "B" }, userId: who.ownerId, details: {} });
    const session = { id: `cs_${tag()}`, mode: "payment", payment_status: "paid", amount_total: 500, currency: "eur", metadata: { clubPurchaseId: purchaseId } };
    await processStripeEvent(event("checkout.session.completed", session));
    await processStripeEvent(event("checkout.session.completed", session));
    await processStripeEvent(event("checkout.session.async_payment_succeeded", session));
    expect(await promoBalance(who.profileId)).toBe(5);
    expect(await test.db.select().from(clubPromoLedger).where(eq(clubPromoLedger.profileId, who.profileId))).toHaveLength(1);
  });

  it("waits for a delayed payment, and marks a failed one failed with nothing granted", async () => {
    const who = await buyer();
    const purchaseId = await createPendingPurchase({ product: "credits_10", provider: "stripe", target: { profileId: who.profileId, organizationId: who.orgId, businessName: "B" }, userId: who.ownerId, details: {} });
    const session = { id: `cs_${tag()}`, mode: "payment", payment_status: "unpaid", amount_total: 1000, currency: "eur", metadata: { clubPurchaseId: purchaseId } };
    await processStripeEvent(event("checkout.session.completed", session));
    expect(await promoBalance(who.profileId)).toBe(0);
    await processStripeEvent(event("checkout.session.async_payment_failed", session));
    const [purchase] = await test.db.select().from(clubPurchases).where(eq(clubPurchases.id, purchaseId));
    expect(purchase.status).toBe("failed");
    expect(await promoBalance(who.profileId)).toBe(0);
  });

  it("keeps a Network Pro subscription out of the plans: membership follows it, its invoice is recorded once", async () => {
    const who = await buyer();
    const purchaseId = await createPendingPurchase({ product: "pro_month", provider: "stripe", target: { profileId: who.profileId, organizationId: who.orgId, businessName: "B" }, userId: who.ownerId, details: {} });
    const subId = `sub_${tag()}`;
    const periodEnd = Math.floor(Date.now() / 1000) + 30 * 86400;
    state.subscription = { id: subId, status: "active", cancel_at_period_end: false, cancel_at: null, canceled_at: null, metadata: { clubPurchaseId: purchaseId }, items: { data: [{ current_period_end: periodEnd }] } };
    await processStripeEvent(event("checkout.session.completed", { id: `cs_${tag()}`, mode: "subscription", subscription: subId, payment_status: "paid", amount_total: 900, currency: "eur", metadata: { clubPurchaseId: purchaseId } }));
    let [membership] = await test.db.select().from(clubMemberships).where(eq(clubMemberships.stripeSubscriptionId, subId));
    expect(membership).toMatchObject({ product: "pro", status: "active", profileId: who.profileId });

    state.subscription = { ...(state.subscription as object), cancel_at_period_end: true };
    await processStripeEvent(event("customer.subscription.updated", state.subscription));
    [membership] = await test.db.select().from(clubMemberships).where(eq(clubMemberships.stripeSubscriptionId, subId));
    expect(membership.cancelAtPeriodEnd).toBe(true);

    const invoice = { id: `in_${tag()}`, amount_paid: 900, amount_due: 900, currency: "eur", subtotal: 900, total_discount_amounts: [], status_transitions: { paid_at: Math.floor(Date.now() / 1000) }, lines: { data: [] }, parent: { subscription_details: { subscription: subId, metadata: { clubPurchaseId: purchaseId } } } };
    await processStripeEvent(event("invoice.paid", invoice));
    await processStripeEvent(event("invoice.paid", invoice));
    const recorded = await test.db.select().from(payments).where(eq(payments.externalId, invoice.id));
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({ organizationId: who.orgId, amountCents: 900, status: "paid" });
    // Never a plan subscription row for it.
    expect(await test.db.select().from(subscriptions).where(eq(subscriptions.organizationId, who.orgId))).toHaveLength(0);
  });
});
