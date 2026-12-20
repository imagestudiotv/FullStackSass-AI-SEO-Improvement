import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { clubProfiles, member, networkRegistrations, organization, planGrants, plans, platformControls, subscriptions, user, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

const state = vi.hoisted(() => ({ userId: null as string | null, path: null as string | null }));
let current: TestDb;
vi.mock("@/lib/db", () => ({
  isDatabaseConfigured: () => true,
  get db() {
    return current.db;
  },
}));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => (state.userId ? { user: { id: state.userId } } : null) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(state.path ? { "x-repget-path": state.path } : {}),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
vi.mock("@/lib/auth/next", async (original) => ({ ...(await original<object>()), REQUEST_PATH_HEADER: "x-repget-path" }));
const checkout = vi.hoisted(() => vi.fn());
vi.mock("@/lib/club/pay-actions", () => ({ startClubCheckoutAction: checkout }));

import { isEntitledToSpend } from "@/lib/billing/entitled";
import { requirePlan } from "@/lib/billing/require-plan";
import { joinNetworkAction } from "@/lib/club/registration-actions";
import { POINTS_CONTROL_KEY } from "@/lib/points/config";
import { planSql } from "@/lib/opportunities/service";
import { socialAccess } from "@/lib/social/accounts";
import { checkLimit } from "@/lib/usage";
import { videoAccess } from "@/lib/video/settings";

import { keepsLockedDashboard, planLockFor } from "./locked-dashboard";
import { LOCKED_TOOLS, lockedToolHref, toolHref, toolOfNavItem, toolOfPath } from "./locked-tools";

/**
 * The Network's own sign-up and the dashboard without a plan (19 December
 * 2026 ticket). The lock people see is drawn from the same answer the server
 * gives; every spend stays refused whatever the screen shows.
 */

async function account() {
  const userId = `u_${randomUUID()}`;
  const orgId = `o_${randomUUID()}`;
  const now = new Date("2026-12-01T00:00:00Z");
  await current.db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.example`, emailVerified: true, createdAt: now, updatedAt: now });
  await current.db.insert(organization).values({ id: orgId, name: "Test", slug: orgId, createdAt: now });
  await current.db.insert(member).values({ id: randomUUID(), userId, organizationId: orgId, role: "owner", createdAt: now });
  const domain = `w${randomUUID().slice(0, 12)}.example`;
  const [site] = await current.db.insert(websites).values({ organizationId: orgId, url: `https://${domain}`, domain, status: "ready" }).returning({ id: websites.id });
  await current.db.insert(clubProfiles).values({ websiteId: site.id, organizationId: orgId, handle: `h${randomUUID().slice(0, 12)}`, businessName: domain, websiteUrl: `https://${domain}`, visibility: "visible" });
  return { userId, orgId, siteId: site.id };
}

const setSwitch = (enabled: boolean) =>
  current.db.insert(platformControls).values({ key: POINTS_CONTROL_KEY, enabled }).onConflictDoUpdate({ target: platformControls.key, set: { enabled } });

let growId: string;
beforeAll(async () => {
  current = await createTestDb();
  const [row] = await current.db
    .insert(plans)
    .values({ name: "Grow", tier: "grow", interval: "month", priceCents: 8900, articleLimit: 30, keywordLimit: 400, siteLimit: 1, monthlyCredits: 250, isActive: true })
    .returning({ id: plans.id });
  growId = row.id;
}, 120_000);

beforeEach(async () => {
  await setSwitch(true);
  state.path = null;
  checkout.mockReset();
});

describe("joining the Network", () => {
  it("writes the choice for one's own website and goes on to the profile", async () => {
    const a = await account();
    state.userId = a.userId;
    expect(await joinNetworkAction({ websiteId: a.siteId, choice: "free" })).toEqual({ ok: true, url: `/onboarding/profile?site=${a.siteId}` });
    expect(await joinNetworkAction({ websiteId: a.siteId, choice: "free" })).toMatchObject({ ok: true });
    const rows = (await current.db.select().from(networkRegistrations)).filter((row) => row.websiteId === a.siteId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ choice: "free", userId: a.userId, organizationId: a.orgId });
    // No plan, no subscription, nothing to spend: the choice is a fact, not a permission.
    expect((await checkLimit(a.siteId, "articles")).allowed).toBe(false);
  });

  it("refuses somebody else's website, a signed-out caller, and everybody while the switch is off", async () => {
    const [a, b] = [await account(), await account()];
    state.userId = b.userId;
    expect(await joinNetworkAction({ websiteId: a.siteId, choice: "free" })).toEqual({ ok: false, error: "not_found" });
    expect(await joinNetworkAction({ websiteId: "x' or 1=1", choice: "free" })).toEqual({ ok: false, error: "not_found" });
    state.userId = null;
    expect(await joinNetworkAction({ websiteId: a.siteId, choice: "free" })).toEqual({ ok: false, error: "signin" });
    state.userId = a.userId;
    await setSwitch(false);
    expect(await joinNetworkAction({ websiteId: a.siteId, choice: "free" })).toEqual({ ok: false, error: "not_found" });
    expect(await keepsLockedDashboard(a.siteId)).toBe(false);
  });

  it("sends Business Pro to the Network's checkout, and says so while it has no price", async () => {
    const a = await account();
    state.userId = a.userId;
    checkout.mockResolvedValueOnce({ ok: false, error: "unavailable" });
    expect(await joinNetworkAction({ websiteId: a.siteId, choice: "pro" })).toEqual({ ok: false, error: "unavailable" });
    checkout.mockResolvedValueOnce({ ok: true, url: "https://checkout.example/1" });
    expect(await joinNetworkAction({ websiteId: a.siteId, choice: "pro", yearly: true })).toEqual({ ok: true, url: "https://checkout.example/1" });
    expect(checkout).toHaveBeenLastCalledWith(expect.objectContaining({ product: "pro_year", joining: true, method: "card" }));
    // Choosing it is not having it.
    expect((await isEntitledToSpend(a.siteId, { free: true, freeArticles: true })).ok).toBe(false);
  });
});

describe("who keeps the dashboard without a plan", () => {
  it("is a website that joined, or whose plan or free period ended; never one still choosing a plan", async () => {
    const [joined, ended, given, choosing] = [await account(), await account(), await account(), await account()];
    state.userId = joined.userId;
    await joinNetworkAction({ websiteId: joined.siteId, choice: "free" });
    await current.db.insert(subscriptions).values({ organizationId: ended.orgId, websiteId: ended.siteId, planId: growId, status: "canceled" });
    await current.db.insert(planGrants).values({ organizationId: given.orgId, websiteId: given.siteId, domain: "x.example", tier: "grow", source: "admin", days: 7, startsAt: new Date("2026-11-01"), endsAt: new Date("2026-11-08") });
    for (const a of [joined, ended, given]) {
      expect(await keepsLockedDashboard(a.siteId)).toBe(true);
      expect(await planLockFor(a.orgId, a.siteId, "it")).toMatchObject({ websiteId: a.siteId });
    }
    expect(await keepsLockedDashboard(choosing.siteId)).toBe(false);
    await expect(requirePlan(choosing.orgId, choosing.siteId)).rejects.toThrow(`redirect:/onboarding/plan?site=${choosing.siteId}`);
  });

  it("opens the tool's locked view instead of the page, and the dashboard from anywhere else", async () => {
    const a = await account();
    state.userId = a.userId;
    await joinNetworkAction({ websiteId: a.siteId, choice: "free" });
    state.path = `/websites/${a.siteId}/google?range=7`;
    await expect(requirePlan(a.orgId, a.siteId)).rejects.toThrow(`redirect:/locked/google?site=${a.siteId}`);
    state.path = "/tasks";
    await expect(requirePlan(a.orgId)).rejects.toThrow(`redirect:/locked/tasks?site=${a.siteId}`);
    state.path = "/somewhere";
    await expect(requirePlan(a.orgId, a.siteId)).rejects.toThrow(`redirect:/dashboard?site=${a.siteId}`);
  });

  it("locks nothing while a plan or a free period runs", async () => {
    const a = await account();
    state.userId = a.userId;
    await joinNetworkAction({ websiteId: a.siteId, choice: "free" });
    await current.db.insert(planGrants).values({ organizationId: a.orgId, websiteId: a.siteId, domain: "y.example", tier: "grow", source: "points", pointsSpent: 250, days: 7, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 86_400_000) });
    expect(await planLockFor(a.orgId, a.siteId, "en")).toBeNull();
    await expect(requirePlan(a.orgId, a.siteId)).resolves.toMatchObject({ hasPlan: true });
  });
});

describe("the improvement scan", () => {
  it("looks at a Network website like a free one, at one with a free period like a trial, and at nobody else's", async () => {
    const planOf = async (id: string) => (await current.db.select({ plan: planSql(websites.id) }).from(websites).where(eq(websites.id, id)))[0].plan;
    const a = await account();
    expect(await planOf(a.siteId)).toBe("none");
    await current.db.insert(networkRegistrations).values({ websiteId: a.siteId, organizationId: a.orgId, userId: a.userId });
    expect(await planOf(a.siteId)).toBe("free");
    const [startsAt, endsAt] = [new Date(Date.now() - 60_000), new Date(Date.now() + 6 * 86_400_000)];
    const [grant] = await current.db.insert(planGrants).values({ organizationId: a.orgId, websiteId: a.siteId, domain: "x.example", source: "admin", days: 7, startsAt, endsAt }).returning({ id: planGrants.id });
    expect(await planOf(a.siteId)).toBe("trial");
    await current.db.update(planGrants).set({ stoppedAt: new Date() }).where(eq(planGrants.id, grant.id));
    expect(await planOf(a.siteId)).toBe("free");
  });
});

describe("the server behind the locks", () => {
  it("refuses every paid tool to a website that joined without a plan", async () => {
    const a = await account();
    state.userId = a.userId;
    await joinNetworkAction({ websiteId: a.siteId, choice: "free" });
    for (const options of [{}, { free: true }, { freeArticles: true }, { free: true, freeArticles: true, internalTesting: true }]) {
      expect((await isEntitledToSpend(a.siteId, options)).ok).toBe(false);
    }
    for (const kind of ["articles", "keywords"] as const) expect(await checkLimit(a.siteId, kind)).toMatchObject({ allowed: false, reason: "no_active_plan" });
    expect((await socialAccess(a.siteId)).level).toBe("none");
    expect(await videoAccess(a.siteId)).toBe("none");
  });

  it("asks for the plan in every module that starts paid work for a locked tool", () => {
    const gates: Record<string, RegExp> = {
      "src/lib/audit/actions.ts": /isEntitledToSpend\(/,
      "src/lib/geo/actions.ts": /isEntitledToSpend\(/,
      "src/lib/keywords/actions.ts": /isEntitledToSpend\(|checkLimit\(/,
      "src/lib/articles/image-actions.ts": /isEntitledToSpend\(/,
      "src/lib/articles/refresh-actions.ts": /checkLimit\(/,
      "src/lib/chat/actions.ts": /isEntitledToSpend\(/,
      "src/lib/social/actions.ts": /socialAccess\(/,
      "src/lib/video/actions.ts": /videoAccess\(/,
      "src/inngest/functions/generate-article.ts": /articleAllowanceRule|reserveArticle|checkLimit\(|requireEntitled/,
    };
    for (const [file, gate] of Object.entries(gates)) expect(readFileSync(file, "utf8"), file).toMatch(gate);
  });
});

describe("the addresses of the locked tools", () => {
  it("know a tool by its page and by its menu item, and lead back to it", () => {
    for (const tool of LOCKED_TOOLS) {
      expect(toolOfPath(toolHref(tool, "w1"))).toBe(tool);
      expect(lockedToolHref(tool, "w1")).toBe(`/locked/${tool}?site=w1`);
    }
    expect(toolOfPath("/websites/w1/articles/a1?x=1")).toBe("articles");
    for (const open of ["/dashboard", "/websites/new", "/websites/w1/improvements", "/earn-credits", "/website-projects", "/network", "", null]) expect(toolOfPath(open)).toBeNull();
    expect(toolOfNavItem({ segment: "improvements", href: "/x" } as never)).toBeNull();
    expect(toolOfNavItem({ href: "/earn-credits" } as never)).toBeNull();
  });
});
