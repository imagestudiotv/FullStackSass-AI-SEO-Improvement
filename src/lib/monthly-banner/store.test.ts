import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { freePlanAccounts, lifecycleEmails, platformControls, plans, subscriptions, websiteMonthlyBanners, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The monthly banner on a disposable database (docs/monthly-banner.md): who gets one, once per website and month
 * whoever runs it, nothing while switched off, and the email - once, only to someone who did not turn tips off,
 * and again later when it could not go because Admin -> Emails was off. The email sender is mocked.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const sent = vi.hoisted(() => ({
  sendEmail: vi.fn(async (options: { to: string; subject: string; text: string; html: string; headers?: Record<string, string> }) => ({ ok: true as const, id: `msg_${options.to.length}_${Math.random().toString(36).slice(2)}` })),
}));
vi.mock("@/lib/email/send", () => sent);
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));

process.env.BETTER_AUTH_SECRET = "test-secret-for-monthly-banners";

import { GET as imageRoute } from "@/app/api/monthly-banners/[bannerId]/route";
import { LIFECYCLE_CONTROL_KEY, setTips } from "@/lib/email/lifecycle";

import { monthlyBannerEvents, owedEmailEvents } from "./events";
import { emailMonthlyBanner, makeMonthlyBanner, monthlyCandidates, owedEmails, type SourceDeps } from "./store";
import { MONTHLY_BANNER_CONTROL_KEY } from "./switch";
import { bannerImageToken } from "./token";

const MONTH = "2027-01";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  sent.sendEmail.mockClear();
  state.session = null;
  await control(MONTHLY_BANNER_CONTROL_KEY, true);
  await control(LIFECYCLE_CONTROL_KEY, true);
});

async function control(key: string, enabled: boolean) {
  await test.db.insert(platformControls).values({ key, enabled }).onConflictDoUpdate({ target: platformControls.key, set: { enabled } });
}

/** A made-up owner, workspace and website on a plan. */
async function site(options: { plan?: "paid" | "trial" | "free" | "none"; verified?: boolean; domain?: string; brandName?: string | null; language?: string } = {}) {
  const userId = `user_${randomUUID()}`;
  const orgId = `org_${randomUUID()}`;
  const domain = options.domain ?? `${orgId.replace("_", "-")}.test`;
  await test.db.insert(user).values({ id: userId, name: "Ada", email: `${userId}@example.test`, emailVerified: options.verified ?? false });
  await test.db.insert(organization).values({ id: orgId, name: "Workspace", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: randomUUID(), organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const [row] = await test.db
    .insert(websites)
    .values({
      organizationId: orgId,
      url: `https://${domain}`,
      domain,
      status: "ready",
      brandName: options.brandName === undefined ? "Brightframe Studio" : options.brandName,
      language: options.language ?? "English",
      description: "Brightframe Studio makes product photographs for small brands.",
      brandColor: "#e4572e",
    })
    .returning({ id: websites.id });
  const plan = options.plan ?? "paid";
  if (plan === "free") await test.db.insert(freePlanAccounts).values({ organizationId: orgId, websiteId: row.id, domain, userId });
  else if (plan !== "none") {
    const [p] = await test.db
      .insert(plans)
      .values({ name: "Test plan", tier: `test_${randomUUID()}`, priceCents: 1000, articleLimit: 30, keywordLimit: 100, siteLimit: 1, monthlyCredits: 0 })
      .returning({ id: plans.id });
    await test.db.insert(subscriptions).values({ organizationId: orgId, websiteId: row.id, planId: p.id, status: plan === "paid" ? "active" : "trialing", currentPeriodStart: new Date() });
  }
  return { userId, orgId, websiteId: row.id, domain };
}

let logo: Buffer;
const deps = (overrides: SourceDeps = {}): SourceDeps => ({
  homepage: async () => ({ h1: "Product photography for small brands", title: "Brightframe Studio", description: "Pictures that show what you make. Book now." }),
  look: async () => null,
  logoUrl: async () => "https://cdn.example.test/logo.png",
  fetchImage: async () => logo,
  ...overrides,
});

beforeAll(async () => {
  logo = await sharp({ create: { width: 240, height: 80, channels: 4, background: { r: 20, g: 40, b: 200, alpha: 1 } } }).png().toBuffer();
});

const rowsFor = (websiteId: string) => test.db.select().from(websiteMonthlyBanners).where(eq(websiteMonthlyBanners.websiteId, websiteId));

describe("which websites get this month's banner", () => {
  it("paid, trial and confirmed Free websites; not unconfirmed Free, no plan, social pages or done ones", async () => {
    const paid = await site({ plan: "paid" });
    const trial = await site({ plan: "trial" });
    const freeOk = await site({ plan: "free", verified: true });
    const freeNo = await site({ plan: "free", verified: false });
    const none = await site({ plan: "none", verified: true });
    const social = await site({ plan: "paid", domain: "facebook.com/brightframe" });
    const done = await site({ plan: "paid" });
    await makeMonthlyBanner(done.websiteId, MONTH, deps());

    const picked = await monthlyCandidates(MONTH);
    expect(picked).toEqual(expect.arrayContaining([paid.websiteId, trial.websiteId, freeOk.websiteId]));
    for (const left of [freeNo, none, social, done]) expect(picked).not.toContain(left.websiteId);
    // Next month the done one is due again.
    expect(await monthlyCandidates("2027-02")).toContain(done.websiteId);
  });

  it("re-checks the rules when the banner is made", async () => {
    const freeNo = await site({ plan: "free", verified: false });
    expect(await makeMonthlyBanner(freeNo.websiteId, MONTH, deps())).toEqual({ status: "skipped", reason: "free_unconfirmed" });
    expect(await rowsFor(freeNo.websiteId)).toHaveLength(0);
  });
});

describe("making the banner", () => {
  it("makes nothing while the switch is off", async () => {
    await control(MONTHLY_BANNER_CONTROL_KEY, false);
    const one = await site();
    expect(await makeMonthlyBanner(one.websiteId, MONTH, deps())).toEqual({ status: "skipped", reason: "switched_off" });
    expect(await rowsFor(one.websiteId)).toHaveLength(0);
  });

  it("keeps the words, colour and fitted logo, and costs nothing", async () => {
    const one = await site();
    const made = await makeMonthlyBanner(one.websiteId, MONTH, deps());
    expect(made.status).toBe("made");
    const [row] = await rowsFor(one.websiteId);
    expect(row).toMatchObject({
      month: MONTH,
      brandName: "Brightframe Studio",
      headline: "Product photography for small brands",
      line: "Pictures that show what you make",
      domain: one.domain,
      color: "#e4572e",
      wordsFrom: "homepage",
      costCents: 0,
      logoWidth: 240,
      logoHeight: 80,
    });
    expect(row.logoPng?.length).toBeGreaterThan(0);
  });

  it("is made once per website and month, also when two runs meet", async () => {
    const one = await site();
    const [a, b] = await Promise.all([makeMonthlyBanner(one.websiteId, MONTH, deps()), makeMonthlyBanner(one.websiteId, MONTH, deps())]);
    expect([a.status, b.status].sort()).toEqual(["exists", "made"]);
    const again = await makeMonthlyBanner(one.websiteId, MONTH, deps());
    expect(again.status).toBe("exists");
    expect(await rowsFor(one.websiteId)).toHaveLength(1);
    // The events carry the website and month in their id: the cron and the admin button queue one run.
    expect(monthlyBannerEvents([one.websiteId], MONTH)[0].id).toBe(`monthly-banner:${one.websiteId}:${MONTH}`);
  });

  it("skips a website with no name or no usable words, and keeps no logo that does not decode", async () => {
    const nameless = await site({ brandName: null });
    expect(await makeMonthlyBanner(nameless.websiteId, MONTH, deps())).toEqual({ status: "skipped", reason: "no_name" });
    const italian = await site({ language: "Italian" });
    expect(await makeMonthlyBanner(italian.websiteId, MONTH, deps({ homepage: async () => ({ h1: "Saldi -50%", title: "Home", description: null }) }))).toEqual({
      status: "skipped",
      reason: "no_words",
    });
    const brokenLogo = await site();
    await makeMonthlyBanner(brokenLogo.websiteId, MONTH, deps({ fetchImage: async () => Buffer.from("not a picture") }));
    const [row] = await rowsFor(brokenLogo.websiteId);
    expect(row.logoPng).toBeNull();
  });
});

describe("the email", () => {
  it("goes once to the owner, with the picture and the banner page", async () => {
    const one = await site();
    const made = await makeMonthlyBanner(one.websiteId, MONTH, deps());
    if (made.status === "skipped") throw new Error("not made");
    expect((await emailMonthlyBanner(made.bannerId)).status).toBe("sent");
    expect(sent.sendEmail).toHaveBeenCalledTimes(1);
    const email = sent.sendEmail.mock.calls[0][0];
    expect(email.to).toBe(`${one.userId}@example.test`);
    expect(email.subject).toBe("A banner for Brightframe Studio, for January 2027");
    expect(email.html).toContain(`/websites/${one.websiteId}/banners`);
    expect(email.html).toContain(`/api/monthly-banners/${made.bannerId}?size=wide&amp;token=${bannerImageToken(made.bannerId)}`);
    expect(email.headers?.["List-Unsubscribe"]).toBeTruthy();

    expect(await emailMonthlyBanner(made.bannerId)).toEqual({ status: "skipped", reason: "already_handled" });
    expect(sent.sendEmail).toHaveBeenCalledTimes(1);
    const [row] = await rowsFor(one.websiteId);
    expect(row.emailStatus).toBe("sent");
    expect(row.emailedAt).not.toBeNull();
    const logged = await test.db.select().from(lifecycleEmails).where(eq(lifecycleEmails.dedupeKey, `${one.websiteId}:${MONTH}`));
    expect(logged.map((item) => [item.kind, item.status])).toEqual([["monthly_banner", "sent"]]);
  });

  it("respects the owner's choice to get no tips", async () => {
    const one = await site();
    await setTips(one.userId, false, "settings");
    const made = await makeMonthlyBanner(one.websiteId, MONTH, deps());
    if (made.status === "skipped") throw new Error("not made");
    expect(await emailMonthlyBanner(made.bannerId)).toEqual({ status: "skipped", reason: "unsubscribed" });
    expect(sent.sendEmail).not.toHaveBeenCalled();
  });

  it("waits while Admin -> Emails is off, and goes once it is on", async () => {
    await control(LIFECYCLE_CONTROL_KEY, false);
    const one = await site();
    const made = await makeMonthlyBanner(one.websiteId, MONTH, deps());
    if (made.status === "skipped") throw new Error("not made");
    expect(await emailMonthlyBanner(made.bannerId)).toEqual({ status: "skipped", reason: "disabled" });
    expect(sent.sendEmail).not.toHaveBeenCalled();
    // "Make this month's banners now" finds it, under an event id of its own (the first one may be within Inngest's 24 hours).
    expect(await owedEmails(MONTH)).toContain(one.websiteId);
    expect(owedEmailEvents([one.websiteId], MONTH)[0].id).not.toBe(monthlyBannerEvents([one.websiteId], MONTH)[0].id);
    await control(LIFECYCLE_CONTROL_KEY, true);
    expect((await emailMonthlyBanner(made.bannerId)).status).toBe("sent");
    expect(sent.sendEmail).toHaveBeenCalledTimes(1);
    expect(await owedEmails(MONTH)).not.toContain(one.websiteId);
  });
});

describe("the banner's picture", () => {
  const get = (bannerId: string, query: string) => imageRoute(new NextRequest(`http://app.test/api/monthly-banners/${bannerId}?${query}`), { params: Promise.resolve({ bannerId }) });

  it("opens for the workspace and for the email's token, and for nobody else", async () => {
    const one = await site();
    const made = await makeMonthlyBanner(one.websiteId, MONTH, deps());
    if (made.status === "skipped") throw new Error("not made");
    const token = bannerImageToken(made.bannerId)!;

    const viaEmail = await get(made.bannerId, `size=wide&token=${token}`);
    expect(viaEmail.status).toBe(200);
    expect(viaEmail.headers.get("content-type")).toBe("image/png");
    const meta = await sharp(Buffer.from(await viaEmail.arrayBuffer())).metadata();
    expect([meta.width, meta.height]).toEqual([1200, 675]);
    // The token shows the email's picture; it downloads nothing.
    expect((await get(made.bannerId, `size=wide&download=1&token=${token}`)).status).toBe(404);
    expect((await get(made.bannerId, "size=wide")).status).toBe(404);

    const stranger = await site();
    state.session = { user: { id: stranger.userId, email: `${stranger.userId}@example.test`, emailVerified: true } };
    expect((await get(made.bannerId, "size=square")).status).toBe(404);

    state.session = { user: { id: one.userId, email: `${one.userId}@example.test`, emailVerified: true } };
    const square = await get(made.bannerId, "size=square&download=1");
    expect(square.status).toBe(200);
    expect(square.headers.get("content-disposition")).toBe(`attachment; filename="brightframe-studio-${MONTH}-square.png"`);
    const squareMeta = await sharp(Buffer.from(await square.arrayBuffer())).metadata();
    expect([squareMeta.width, squareMeta.height]).toEqual([1080, 1080]);
  });
});
