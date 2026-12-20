import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { clubProfiles, member, organization, planGrants, plans, platformControls, subscriptions, user, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

const signed = vi.hoisted(() => ({ userId: null as string | null }));
let current: TestDb;
vi.mock("@/lib/db", () => ({
  isDatabaseConfigured: () => true,
  get db() {
    return current.db;
  },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => (signed.userId ? { user: { id: signed.userId } } : null) }));
vi.mock("@/lib/admin/guard", () => ({ isAdmin: async () => false }));

import { IMPACT_CONTROL_KEY } from "@/lib/impact/config";

import { benefitsAction, redeemAction, visitAction } from "./actions";
import { proBenefits } from "./benefits";
import { POINTS_CONTROL_KEY } from "./config";

async function member_(status?: "active" | "trialing") {
  const [userId, orgId] = [`u_${randomUUID()}`, `o_${randomUUID()}`];
  const now = new Date();
  await current.db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.example`, emailVerified: true, createdAt: now, updatedAt: now });
  await current.db.insert(organization).values({ id: orgId, name: "Test", slug: orgId, createdAt: now });
  await current.db.insert(member).values({ id: randomUUID(), userId, organizationId: orgId, role: "owner", createdAt: now });
  const domain = `w${randomUUID().slice(0, 12)}.example`;
  const [site] = await current.db.insert(websites).values({ organizationId: orgId, url: `https://${domain}`, domain, status: "ready" }).returning({ id: websites.id });
  await current.db.insert(clubProfiles).values({ websiteId: site.id, organizationId: orgId, handle: `h${randomUUID().slice(0, 12)}`, businessName: domain, websiteUrl: `https://${domain}`, visibility: "visible" });
  if (status) await current.db.insert(subscriptions).values({ organizationId: orgId, websiteId: site.id, planId: growId, status });
  return { userId, orgId, siteId: site.id, domain };
}
const control = (key: string, enabled: boolean) => current.db.insert(platformControls).values({ key, enabled }).onConflictDoUpdate({ target: platformControls.key, set: { enabled } });

let growId: string;
beforeAll(async () => {
  current = await createTestDb();
  [{ id: growId }] = await current.db
    .insert(plans)
    .values({ name: "Grow", tier: "grow", interval: "month", priceCents: 8900, articleLimit: 30, socialPostLimit: 90, keywordLimit: 400, siteLimit: 1, monthlyCredits: 250, isActive: true })
    .returning({ id: plans.id });
}, 120_000);
beforeEach(async () => {
  await control(POINTS_CONTROL_KEY, true);
  await control(IMPACT_CONTROL_KEY, false);
  signed.userId = null;
});

describe("what Pro gives", () => {
  it("reads Grow's price and amounts from the live plan row", async () => {
    const a = await member_();
    const first = await proBenefits(a.userId, "en");
    expect(first.grow).toMatchObject({ name: "Grow", price: "€89", state: "open", href: `/onboarding/plan?site=${a.siteId}&plan=grow` });
    expect(first.lines.find((line) => line.key === "articles")?.title).toBe("30 articles a month");
    await current.db.update(plans).set({ priceCents: 9900, articleLimit: 31 }).where(eq(plans.id, growId));
    const then = await proBenefits(a.userId, "en");
    expect(then.grow?.price).toBe("€99");
    expect(then.lines[0].title).toBe("31 articles a month");
    await current.db.update(plans).set({ priceCents: 8900, articleLimit: 30 }).where(eq(plans.id, growId));
  });

  it("names Impact only while its pages are on", async () => {
    const a = await member_();
    expect((await proBenefits(a.userId, "en")).lines.some((line) => line.key === "impact")).toBe(false);
    await control(IMPACT_CONTROL_KEY, true);
    expect((await proBenefits(a.userId, "en")).lines.some((line) => line.key === "impact")).toBe(true);
  });

  it("shows Business Pro as soon to come without its price, and as had when it is", async () => {
    expect((await proBenefits((await member_()).userId, "en")).business).toMatchObject({ month: "€9", state: "soon", href: "/network/pro" });
    expect((await proBenefits((await member_("active")).userId, "en")).business.state).toBe("active");
  });

  it("offers Grow to nobody who has it", async () => {
    const paid = await member_("active");
    expect((await proBenefits(paid.userId, "en")).grow).toMatchObject({ state: "paid", href: "/billing" });
    const given = await member_();
    await current.db.insert(planGrants).values({ organizationId: given.orgId, websiteId: given.siteId, domain: given.domain, tier: "grow", source: "admin", days: 7, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 6 * 86_400_000) });
    const view = await proBenefits(given.userId, "de");
    expect(view.grow?.state).toBe("running");
    expect(view.grow?.note).toContain(given.domain);
  });
});

describe("the box's actions", () => {
  it("answer nobody who is signed out, and nobody while the points are off", async () => {
    const a = await member_();
    expect(await visitAction()).toBeNull();
    expect(await benefitsAction("en")).toBeNull();
    expect(await redeemAction("week", a.siteId)).toMatchObject({ ok: false, error: "signin" });
    signed.userId = a.userId;
    await control(POINTS_CONTROL_KEY, false);
    expect(await visitAction()).toBeNull();
    expect(await benefitsAction("en")).toBeNull();
    expect(await redeemAction("week", a.siteId)).toMatchObject({ ok: false, error: "off" });
  });

  it("take a language they know, or English", async () => {
    signed.userId = (await member_()).userId;
    expect((await benefitsAction("ro"))?.lines[0].title).toBe("30 de articole pe lună");
    expect((await benefitsAction("<script>"))?.lines[0].title).toBe("30 articles a month");
  });
});
