import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import {
  clubMemberships,
  clubPosts,
  clubProfiles,
  clubPromoLedger,
  clubPromotions,
  clubPurchases,
  plans,
  platformControls,
  subscriptions,
  websites,
} from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The Network's paid side on a disposable database replayed from the real
 * migrations (0110 included): Pro included with Grow/Scale, the message
 * limit with Pro, checkout fulfilment replayed (one grant), promo credits
 * (idempotent grants, no overdraft), sponsored placement and expiry, a
 * bought dofollow -> the link's rel, the admin switch over purchases, and
 * the buy buttons hidden without a price id.
 */

const state = vi.hoisted(() => ({ db: null as unknown, sent: [] as { to: string; subject: string }[] }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("@/lib/email/send", () => ({
  sendEmail: async (input: { to: string; subject: string }) => {
    state.sent.push({ to: input.to, subject: input.subject });
    return { ok: true, id: `msg_${state.sent.length}` };
  },
}));

import { forceNofollowEnabled, syncDofollow } from "./dofollow";
import { fulfilClubPurchase } from "./fulfil";
import { isDofollow, profileLinkRel } from "./links";
import { messageLimitFor, messageQuota } from "./messages";
import { creditsPrice } from "./pay-config";
import { payMethodsFor, stripePriceFor } from "./pay-prices";
import { proState } from "./pro";
import { resolvePro } from "./pro-rules";
import { grantProAllowance, grantPromoCredits, promoBalance, spendPromoCredits } from "./promo-credits";
import { placeSponsored, promotionWindow } from "./promotion-rules";
import { sponsoredPosts, sponsoredProfiles } from "./promotions";
import { ensureClubProfileForWebsite } from "./profiles";
import { buyWithPromoCredits, createPendingPurchase } from "./purchases";

let test: TestDb;
const DAY = 24 * 60 * 60 * 1000;
const tag = () => randomUUID().slice(0, 8);
const planIds: Record<string, string> = {};

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club-pay");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com");
  test = await createTestDb();
  state.db = test.db;
  for (const tier of ["starter", "grow", "scale", "grow_visibility", "launch"]) {
    const [plan] = await test.db
      .insert(plans)
      .values({ name: tier, tier, priceCents: 9900, articleLimit: 30, keywordLimit: 100, siteLimit: 1, monthlyCredits: 0 })
      .returning({ id: plans.id });
    planIds[tier] = plan.id;
  }
}, 120_000);

/** A workspace, its owner, one website and its Network profile; optionally on a plan tier. */
async function member_(tier?: string) {
  const ownerId = `u_${tag()}`;
  await test.db.insert(user).values({ id: ownerId, name: "Owner", email: `${ownerId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, status: "ready" })
    .returning({ id: websites.id });
  if (tier) {
    await test.db.insert(subscriptions).values({ organizationId: orgId, websiteId: site.id, planId: planIds[tier], status: "active", currentPeriodEnd: new Date(Date.now() + 20 * DAY) });
  }
  const profileId = (await ensureClubProfileForWebsite(site.id, "sync"))!.id;
  return { ownerId, orgId, websiteId: site.id, profileId };
}

async function pending(product: Parameters<typeof createPendingPurchase>[0]["product"], who: Awaited<ReturnType<typeof member_>>, provider: "stripe" | "paypal" = "stripe", details = {}) {
  return createPendingPurchase({ product, provider, target: { profileId: who.profileId, organizationId: who.orgId, businessName: "B" }, userId: who.ownerId, details });
}

describe("Network Pro", () => {
  it("is included with Starter, Grow, Scale and Grow + Visibility, not with other paid tiers or Free", async () => {
    for (const tier of ["starter", "grow", "scale", "grow_visibility"]) {
      const who = await member_(tier);
      expect(await proState(who.profileId)).toMatchObject({ pro: true, source: "plan" });
    }
    expect((await proState((await member_("launch")).profileId)).pro).toBe(false);
    expect((await proState((await member_()).profileId)).pro).toBe(false);
  });

  it("comes from a running membership and ends after its period plus the grace", () => {
    const now = new Date("2026-12-04T10:00:00Z");
    const end = new Date("2026-12-10T00:00:00Z");
    expect(resolvePro({ team: false, paidPlanTier: null, memberships: [{ status: "active", currentPeriodEnd: end }] }, now)).toEqual({ pro: true, source: "membership", until: end, business: true });
    expect(resolvePro({ team: false, paidPlanTier: null, memberships: [{ status: "active", currentPeriodEnd: end }] }, new Date("2026-12-14T00:00:00Z")).pro).toBe(false);
    expect(resolvePro({ team: false, paidPlanTier: null, memberships: [{ status: "canceled", currentPeriodEnd: end }] }, now).pro).toBe(false);
    expect(resolvePro({ team: true, paidPlanTier: null, memberships: [] }, now).source).toBe("team");
  });

  it("gives a Free profile the paid message limit (30) once Pro", async () => {
    expect(messageLimitFor(false)).toBe(10);
    expect(messageLimitFor(false, true)).toBe(30);
    expect(messageLimitFor(true)).toBe(30);
    const who = await member_();
    expect((await messageQuota(who.profileId)).limit).toBe(10);
    const purchaseId = await pending("pro_month", who, "paypal");
    await fulfilClubPurchase(purchaseId, { provider: "paypal", reference: null, amountCents: 900, currency: "eur" });
    expect((await proState(who.profileId)).pro).toBe(true);
    expect((await messageQuota(who.profileId)).limit).toBe(30);
  });
});

describe("checkout fulfilment", () => {
  it("grants a credit pack once however often the webhook is replayed", async () => {
    const who = await member_();
    const purchaseId = await pending("credits_10", who);
    const payment = { provider: "stripe" as const, reference: "cs_test_replay", amountCents: 1000, currency: "eur" };
    const first = await fulfilClubPurchase(purchaseId, payment);
    const second = await fulfilClubPurchase(purchaseId, payment);
    const third = await fulfilClubPurchase(purchaseId, payment);
    expect(first.granted).toBe(true);
    expect([second.reason, third.reason]).toEqual(["already", "already"]);
    expect(await promoBalance(who.profileId)).toBe(10);
    const rows = await test.db.select().from(clubPromoLedger).where(eq(clubPromoLedger.profileId, who.profileId));
    expect(rows).toHaveLength(1);
    const [purchase] = await test.db.select().from(clubPurchases).where(eq(clubPurchases.id, purchaseId));
    expect(purchase).toMatchObject({ status: "paid", stripeSessionId: "cs_test_replay", amountCents: 1000 });
  });

  it("starts one Pro membership for a card subscription, replay or not, and refuses another checkout's session", async () => {
    const who = await member_();
    const purchaseId = await pending("pro_year", who);
    await test.db.update(clubPurchases).set({ stripeSessionId: "cs_pro_1" }).where(eq(clubPurchases.id, purchaseId));
    const subscription = { id: "sub_pro_1", status: "active", currentPeriodEnd: new Date(Date.now() + 365 * DAY), cancelAtPeriodEnd: false, canceledAt: null };
    expect((await fulfilClubPurchase(purchaseId, { provider: "stripe", reference: "cs_other", amountCents: 7900, currency: "eur", subscription })).reason).toBe("mismatch");
    await fulfilClubPurchase(purchaseId, { provider: "stripe", reference: "cs_pro_1", amountCents: 7900, currency: "eur", subscription });
    await fulfilClubPurchase(purchaseId, { provider: "stripe", reference: "cs_pro_1", amountCents: 7900, currency: "eur", subscription });
    const memberships = await test.db.select().from(clubMemberships).where(eq(clubMemberships.profileId, who.profileId));
    expect(memberships).toHaveLength(1);
    expect(memberships[0]).toMatchObject({ product: "pro", interval: "year", provider: "stripe", stripeSubscriptionId: "sub_pro_1" });
    // Pro's first monthly allowance, once.
    expect(await promoBalance(who.profileId)).toBe(5);
    expect(await grantProAllowance(who.profileId)).toBe(false);
  });
});

describe("promo credits", () => {
  it("grants once per key, to a profile or a workspace's first profile, and never spends below zero", async () => {
    const who = await member_();
    const grant = { organizationId: who.orgId, amount: 4, reason: "7-day streak", idempotencyKey: `streak:${who.profileId}:2026-12-04` };
    expect(await grantPromoCredits(grant)).toMatchObject({ ok: true, granted: true, profileId: who.profileId, balance: 4 });
    expect(await grantPromoCredits(grant)).toMatchObject({ ok: true, granted: false, balance: 4 });
    expect(await grantPromoCredits({ ...grant, amount: 0, idempotencyKey: "x:1" })).toEqual({ ok: false, error: "amount" });
    expect(await grantPromoCredits({ profileId: randomUUID(), amount: 1, reason: "r", idempotencyKey: "x:2" })).toEqual({ ok: false, error: "no_profile" });
    const refused = await test.db.transaction((tx) => spendPromoCredits(tx, { profileId: who.profileId, amount: 5, idempotencyKey: `s:${tag()}`, reason: "test" }));
    expect(refused).toEqual({ ok: false, price: 5, balance: 4 });
    const key = `s:${tag()}`;
    expect(await test.db.transaction((tx) => spendPromoCredits(tx, { profileId: who.profileId, amount: 3, idempotencyKey: key, reason: "test" }))).toEqual({ ok: true, spent: true, balance: 1 });
    expect(await test.db.transaction((tx) => spendPromoCredits(tx, { profileId: who.profileId, amount: 3, idempotencyKey: key, reason: "test" }))).toEqual({ ok: true, spent: false, balance: 1 });
    expect(await promoBalance(who.profileId)).toBe(1);
  });
});

describe("sponsored places", () => {
  it("fills at most the slots, labelled, apart from the organic order and without duplicates", () => {
    const organic = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const sponsored = [
      { item: "x", label: "sponsored" as const },
      { item: "c", label: "featured" as const },
      { item: "y", label: "sponsored" as const },
    ];
    const placed = placeSponsored(organic, sponsored, [0, 6], (item) => item);
    expect(placed.map((entry) => entry.item)).toEqual(["x", "a", "b", "d", "e", "f", "c", "g", "h"]);
    expect(placed.filter((entry) => entry.label !== null)).toEqual([
      { item: "x", label: "sponsored" },
      { item: "c", label: "featured" },
    ]);
    // A short list: the second slot is its end; nothing sponsored, nothing changes.
    expect(placeSponsored(["a"], sponsored, [0, 6], (item) => item).map((entry) => entry.item)).toEqual(["x", "a", "c"]);
    expect(placeSponsored(organic, [], [0, 6], (item) => item).every((entry) => entry.label === null)).toBe(true);
  });

  it("queues a second purchase after the first and expires by itself", async () => {
    const now = new Date("2026-12-04T10:00:00Z");
    expect(promotionWindow(1, null, now)).toEqual({ startsAt: now, endsAt: new Date("2026-12-05T10:00:00Z") });
    expect(promotionWindow(7, new Date("2026-12-05T10:00:00Z"), now).endsAt).toEqual(new Date("2026-12-12T10:00:00Z"));
    const who = await member_();
    await grantPromoCredits({ profileId: who.profileId, amount: 20, reason: "test", idempotencyKey: `g:${tag()}` });
    const bought = await buyWithPromoCredits({ userId: who.ownerId, profileId: who.profileId, product: "quick_boost", key: `k-${tag()}` });
    expect(bought.ok).toBe(true);
    expect(await promoBalance(who.profileId)).toBe(20 - creditsPrice("quick_boost"));
    const in1h = new Date(Date.now() + 60 * 60 * 1000);
    expect((await sponsoredProfiles(50, test.db, in1h)).map((entry) => entry.item.id)).toContain(who.profileId);
    const [promotion] = await test.db.select().from(clubPromotions).where(eq(clubPromotions.profileId, who.profileId));
    expect(promotion).toMatchObject({ kind: "quick_boost", label: "sponsored" });
    expect((await sponsoredProfiles(50, test.db, new Date(promotion.endsAt.getTime() + 1000))).map((entry) => entry.item.id)).not.toContain(who.profileId);
  });

  it("promotes only a live post of the buyer's own profile, and refuses when credits are short", async () => {
    const who = await member_();
    const other = await member_();
    const [post] = await test.db.insert(clubPosts).values({ profileId: who.profileId, userId: who.ownerId, body: "Our new studio is open" }).returning({ id: clubPosts.id });
    const [foreign] = await test.db.insert(clubPosts).values({ profileId: other.profileId, userId: other.ownerId, body: "Not yours" }).returning({ id: clubPosts.id });
    expect(await buyWithPromoCredits({ userId: who.ownerId, profileId: who.profileId, product: "promote_post", key: `k-${tag()}`, postId: post.id })).toMatchObject({ ok: false, error: "credits", price: 5, balance: 0 });
    await grantPromoCredits({ profileId: who.profileId, amount: 10, reason: "test", idempotencyKey: `g:${tag()}` });
    expect(await buyWithPromoCredits({ userId: who.ownerId, profileId: who.profileId, product: "promote_post", key: `k-${tag()}`, postId: foreign.id })).toMatchObject({ ok: false, error: "post" });
    expect(await buyWithPromoCredits({ userId: other.ownerId, profileId: who.profileId, product: "promote_post", key: `k-${tag()}`, postId: post.id })).toMatchObject({ ok: false, error: "no_profile" });
    expect((await buyWithPromoCredits({ userId: who.ownerId, profileId: who.profileId, product: "promote_post", key: `k-${tag()}`, postId: post.id })).ok).toBe(true);
    const soon = new Date(Date.now() + 60 * 1000);
    expect((await sponsoredPosts(5, test.db, soon)).map((entry) => entry.item.id)).toContain(post.id);
    expect((await sponsoredPosts(5, test.db, new Date(Date.now() + 4 * DAY))).map((entry) => entry.item.id)).not.toContain(post.id);
    // Never a purchase without its spend: the refused attempts left no row.
    const [{ n }] = await test.db.select({ n: sql<number>`count(*)::int` }).from(clubPurchases).where(eq(clubPurchases.profileId, who.profileId));
    expect(Number(n)).toBe(1);
  });
});

describe("the bought dofollow", () => {
  it("makes a Free profile's website link dofollow (no rel), and the admin switch makes it nofollow again", async () => {
    const forever = await member_();
    const yearly = await member_();
    expect(profileLinkRel(isDofollow({ source: "none", until: null }, false))).toBe("nofollow ugc noopener");
    await fulfilClubPurchase(await pending("dofollow_forever", forever), { provider: "stripe", reference: `cs_${tag()}`, amountCents: 2499, currency: "eur" });
    await fulfilClubPurchase(await pending("dofollow_year", yearly, "paypal"), { provider: "paypal", reference: null, amountCents: 499, currency: "eur" });
    const [a] = await test.db.select().from(clubProfiles).where(eq(clubProfiles.id, forever.profileId));
    const [b] = await test.db.select().from(clubProfiles).where(eq(clubProfiles.id, yearly.profileId));
    expect(a).toMatchObject({ purchasedDofollowForever: true, dofollowSource: "purchase", dofollowUntil: null });
    expect(b.dofollowSource).toBe("purchase");
    expect(b.purchasedDofollowUntil!.getTime()).toBeGreaterThan(Date.now() + 364 * DAY);
    const off = await forceNofollowEnabled();
    expect(off).toBe(false);
    expect(profileLinkRel(isDofollow({ source: a.dofollowSource as "purchase", until: a.dofollowUntil }, off))).toBeUndefined();
    expect(profileLinkRel(isDofollow({ source: b.dofollowSource as "purchase", until: b.dofollowUntil }, off))).toBeUndefined();
    // Admin -> Growth Club: every link nofollow, bought ones included.
    await test.db.insert(platformControls).values({ key: "network_force_nofollow", enabled: true, updatedBy: "admin@test", updatedAt: new Date() });
    const forced = await forceNofollowEnabled();
    expect(forced).toBe(true);
    expect(profileLinkRel(isDofollow({ source: a.dofollowSource as "purchase", until: a.dofollowUntil }, forced))).toBe("nofollow ugc noopener");
    expect(profileLinkRel(isDofollow({ source: b.dofollowSource as "purchase", until: b.dofollowUntil }, forced))).toBe("nofollow ugc noopener");
    await test.db.delete(platformControls).where(eq(platformControls.key, "network_force_nofollow"));
    // The bought year ends: the next sync drops it.
    await syncDofollow([yearly.profileId], test.db, new Date(Date.now() + 400 * DAY));
    const [later] = await test.db.select().from(clubProfiles).where(eq(clubProfiles.id, yearly.profileId));
    expect(later.dofollowSource).toBe("none");
  });
});

describe("buy buttons and prices", () => {
  const providers = { stripe: true, paypal: true };
  it("offers no card or PayPal payment until the product's Stripe price id is set", () => {
    expect(stripePriceFor("pro_month", {})).toBeNull();
    expect(stripePriceFor("pro_month", { STRIPE_PRICE_NETWORK_PRO_MONTHLY: "not-a-price" })).toBeNull();
    expect(payMethodsFor("pro_month", {}, providers)).toEqual({ card: false, paypal: false, credits: false });
    expect(payMethodsFor("quick_boost", {}, providers)).toEqual({ card: false, paypal: false, credits: true });
    expect(payMethodsFor("pro_month", { STRIPE_PRICE_NETWORK_PRO_MONTHLY: "price_123abc" }, providers)).toEqual({ card: true, paypal: true, credits: false });
    expect(payMethodsFor("pro_month", { STRIPE_PRICE_NETWORK_PRO_MONTHLY: "price_123abc" }, { stripe: false, paypal: true })).toEqual({ card: false, paypal: true, credits: false });
  });

  it("prices promotions in credits rounded up", () => {
    expect([creditsPrice("quick_boost"), creditsPrice("featured_profile"), creditsPrice("visibility_plus"), creditsPrice("promote_post"), creditsPrice("newsletter_spotlight")]).toEqual([3, 10, 25, 5, 19]);
  });
});
