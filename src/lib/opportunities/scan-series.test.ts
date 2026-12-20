import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { user, member } from "@/lib/db/auth-tables";
import * as schema from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedOpportunitySite } from "@/test/opportunity-sites";

/**
 * One scan from start to finish, and the weeks after it (Daniel, 15 Dec:
 * every problem saved, biggest first, one email a week up to three, none
 * after an answer), against the real schema. The screenshots, the AI and the
 * email provider are stand-ins; nothing leaves the machine.
 */

const state = vi.hoisted(() => ({ db: null as unknown, load: vi.fn(), capture: vi.fn(), emails: [] as { to: string; subject: string; html: string }[] }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/ai/client", () => ({ isAiConfigured: () => true, anthropic: {}, MODELS: { GENERATION: "test" } }));
vi.mock("@/lib/site-intel/screenshot", () => ({ getScreenshotProvider: () => ({ name: "fake", available: () => true, centsPerCapture: 1, capture: state.capture }) }));
vi.mock("@/lib/site-intel/storage", async (original) => ({
  ...(await original<object>()),
  siteIntelStorageAvailable: () => true,
  storeSiteIntelImage: async (path: string) => path,
  deleteSiteIntelImages: async () => true,
}));
vi.mock("@/lib/email/send", () => ({
  sendEmail: async (message: { to: string; subject: string; html: string }) => {
    state.emails.push(message);
    return { ok: true, id: `sent_${state.emails.length}` };
  },
}));
vi.mock("@/inngest/client", () => ({ inngest: { send: vi.fn(), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) } }));
vi.mock("./snapshot", () => ({ loadSite: state.load }));

import { opportunitiesDaily } from "@/inngest/functions/opportunities";
import { LIFECYCLE_CONTROL_KEY } from "@/lib/email/lifecycle";

import type { PitchInput, PitchOutcome } from "./ai";
import { previewSpecSchema } from "./templates";
import { candidatesQuery, dueForRecheck, scanWebsite } from "./run";
import { emailsDue } from "./series";
import { adminFunnel, adminSetSuppressed, dismiss, heroForWebsite, listForWebsite, newForWebsite, recentRuns, websitesByIdOrDomain, writeOpportunitySetting } from "./service";
import { AUTOMATIC_KEY, ENABLED_KEY, kindKey } from "./settings";
import { isTestRow, KIND_TEMPLATE, proofPictureOf } from "./shared";

let test: TestDb;
const DAY = 86_400_000;

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-not-real");
  test = await createTestDb();
  state.db = test.db;
  await test.db.insert(schema.platformControls).values({ key: LIFECYCLE_CONTROL_KEY, enabled: true }).onConflictDoUpdate({ target: schema.platformControls.key, set: { enabled: true } });
});

beforeEach(async () => {
  state.emails.length = 0;
  state.capture.mockReset().mockImplementation(async () => ({ ok: true, image: Buffer.from("jpg"), contentType: "image/jpeg", provider: "fake" }));
  await test.db.delete(schema.websites);
  await test.db.delete(schema.lifecycleEmails);
  await writeOpportunitySetting(ENABLED_KEY, 1, null);
  await writeOpportunitySetting(AUTOMATIC_KEY, 1, null);
});

/** A homepage with no contact, no questions, no reviews and no blog, slow on a phone, with one dead page. */
const HTML = `<html lang="en"><head><meta name="viewport" content="width=device-width"></head><body><h1>Example Dental</h1><a href="/about">About</a><p>${"Gentle care in the city centre. ".repeat(30)}</p></body></html>`;

function loaded(site: { websiteId: string; domain: string }, overrides: object = {}) {
  const home = `https://${site.domain}`;
  return {
    website: { id: site.websiteId, url: home, brandName: "Example Dental", industry: "Bakery", language: "en", country: null, description: null },
    articleTitles: [],
    snapshot: {
      homepageUrl: home,
      homepageHtml: HTML,
      website: { industry: "Bakery", description: null, country: null, language: "en", siteLanguages: [], services: [], blogUrl: null },
      pages: [
        { url: `${home}/`, title: "Home", h1: "Example", statusCode: 200 },
        { url: `${home}/about`, title: "About", h1: "About", statusCode: 200 },
        { url: `${home}/team`, title: "Team", h1: "Team", statusCode: 200 },
        { url: `${home}/old-offer`, title: null, h1: null, statusCode: 404 },
      ],
      posts: [],
      sitemap: [],
      coverage: { read: 4, complete: true, knownUrls: [] },
      pageSpeed: { fcpMs: 3000, lcpMs: 8400, cls: 0, tbtMs: 100, speedIndexMs: 5000, performance: 30 },
      mobileRender: null,
      now: new Date(),
      ...overrides,
    },
  };
}

/** The AI step's stand-in: words for every finding, in an order of its own. */
const pitch = async (input: PitchInput): Promise<PitchOutcome> => ({
  ok: true,
  costCents: 9,
  model: "test",
  usage: { inputTokens: 1, outputTokens: 1 },
  pitches: [...input.findings].reverse().map((finding) => ({
    kind: finding.kind,
    headline: `Headline ${finding.kind}`,
    problem: `Problem of ${finding.kind}.`,
    solution: `Fix for ${finding.kind}.`,
    benefits: ["One", "Two", "Three"] as [string, string, string],
    cta: "I want this",
    preview: previewSpecSchema.parse({ template: KIND_TEMPLATE[finding.kind], title: "New section", items: [{ title: "One" }] }),
  })),
});

async function ownedSite() {
  const site = await seedOpportunitySite(test.db, { plan: "free" });
  const userId = `user_${randomUUID()}`;
  await test.db.insert(user).values({ id: userId, name: "Ada Example", email: `${userId}@example.test`, emailVerified: true, createdAt: new Date(), updatedAt: new Date() });
  await test.db.insert(member).values({ id: randomUUID(), organizationId: site.orgId, userId, role: "owner", createdAt: new Date() });
  return site;
}

async function scanned() {
  const site = await ownedSite();
  state.load.mockResolvedValue(loaded(site));
  const result = await scanWebsite(site.websiteId, { trigger: "admin", pitch });
  return { site, result };
}

const rowsOf = (websiteId: string) => test.db.select().from(schema.websiteOpportunities).where(eq(schema.websiteOpportunities.websiteId, websiteId));

/** Moves everything recorded so far into the past, as if this many days went by. */
async function daysPass(days: number) {
  for (const row of await test.db.select().from(schema.lifecycleEmails)) await test.db.update(schema.lifecycleEmails).set({ createdAt: new Date(row.createdAt.getTime() - days * DAY) }).where(eq(schema.lifecycleEmails.id, row.id));
  for (const row of await test.db.select().from(schema.websiteOpportunities)) await test.db.update(schema.websiteOpportunities).set({ detectedAt: new Date(row.detectedAt.getTime() - days * DAY) }).where(eq(schema.websiteOpportunities.id, row.id));
}

async function runDaily() {
  const step = { run: async (_id: string, fn: () => unknown) => JSON.parse(JSON.stringify((await fn()) ?? null)), sendEvent: async () => undefined };
  return (opportunitiesDaily as unknown as { handler: (input: unknown) => Promise<Record<string, unknown>> }).handler({ step, logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } });
}

describe("one scan", () => {
  it("saves every problem, lists them biggest first, and pictures the biggest three", async () => {
    const { site, result } = await scanned();
    expect(result.outcome).toBe("found");
    const { open } = await listForWebsite(site.websiteId, site.orgId);
    expect(open.map((view) => view.kind)).toEqual(["no_contact", "slow_mobile", "broken_pages", "no_blog", "no_testimonials", "no_faq"]);
    expect(open.every((view) => view.proof !== null)).toBe(true);
    expect(open.map((view) => Boolean(view.proofPicture))).toEqual([true, true, true, false, false, false]);
    expect(open[0].preview).not.toBeNull();
    // A faster or repaired page has nothing new to look at.
    expect(open[1].preview).toBeNull();
    expect(open[2]).toMatchObject({ preview: null, proof: { type: "pages", pages: [{ path: "/old-offer", status: 404 }] } });
    expect(open[1].proof).toEqual({ type: "speed", seconds: 8.4, goodSeconds: 2.5 });
    expect(state.capture.mock.calls.map(([request]) => request).filter((request) => request.allowErrorPage)).toEqual([expect.objectContaining({ url: `https://${site.domain}/old-offer` })]);
  });

  it("tells the owner once: one bell notice and one email, about the biggest; the card, badge and bubble agree", async () => {
    const { site, result } = await scanned();
    const notices = await test.db.select().from(schema.notifications).where(eq(schema.notifications.organizationId, site.orgId));
    expect(notices).toHaveLength(1);
    expect(notices[0].body).toBe("Headline no_contact");
    expect(state.emails.map((email) => email.subject)).toEqual(["Headline no_contact"]);
    expect(state.emails[0].html).toContain("role=proof");
    expect(await heroForWebsite(site.websiteId, site.orgId)).toMatchObject({ opportunity: { id: result.opportunityId }, more: 5 });
    expect(await newForWebsite(site.websiteId, site.orgId)).toEqual({ count: 6, latestId: result.opportunityId });
  });

  it("shows only the services the AI step found no page for, and no such problem when fewer than two are left", async () => {
    const services = ["Invisible braces", "Root canal therapy", "Implants"];
    const scan = async (withoutPage?: string[]) => {
      const site = await ownedSite();
      const read = loaded(site);
      state.load.mockResolvedValue({ ...read, snapshot: { ...read.snapshot, website: { ...read.snapshot.website, services }, coverage: { read: 4, complete: true, knownUrls: [] } } });
      const seen: PitchInput[] = [];
      await scanWebsite(site.websiteId, { trigger: "admin", pitch: async (input) => (seen.push(input), { ...(await pitch(input)), withoutPage }) });
      expect(seen[0].pages).toContainEqual({ path: "/team", title: "Team - Team" });
      expect(seen[0].findings.find((finding) => finding.kind === "missing_service_pages")?.evidence.services).toEqual(services);
      return (await rowsOf(site.websiteId)).find((row) => row.kind === "missing_service_pages")?.evidence.services;
    };
    expect(await scan(["Invisible braces", "Implants"])).toEqual(["Invisible braces", "Implants"]);
    expect(await scan(["Implants"])).toBeUndefined();
    expect(await scan(undefined)).toBeUndefined();
  });

  it("looked at again, saves nothing twice, also when the evidence moved a little", async () => {
    const { site } = await scanned();
    const before = (await rowsOf(site.websiteId)).length;
    const again = loaded(site);
    again.snapshot.pages.push({ url: `https://${site.domain}/second-dead-page`, title: null, h1: null, statusCode: 404 });
    state.load.mockResolvedValue(again);
    await scanWebsite(site.websiteId, { trigger: "admin", pitch: async (input) => (input.findings.length ? pitch(input) : { ok: false, reason: "none", costCents: 0 }) });
    expect(await rowsOf(site.websiteId)).toHaveLength(before);
  });
});

describe("a test only scan (Admin)", () => {
  const testOnly = async (site: { websiteId: string; domain: string }, overrides: object = {}) => {
    state.load.mockResolvedValue({ ...loaded(site, overrides), speedNote: "speed 8.4 s" });
    return scanWebsite(site.websiteId, { trigger: "test", pitch });
  };

  it("saves what it finds hidden, with pictures, and tells the owner nothing", async () => {
    const site = await ownedSite();
    expect((await testOnly(site)).outcome).toBe("found");
    const rows = await rowsOf(site.websiteId);
    expect(rows).toHaveLength(6);
    expect(rows.every((row) => row.suppressed && isTestRow(row))).toBe(true);
    expect(rows.every((row) => proofPictureOf(row) !== null)).toBe(true);
    expect(state.emails).toEqual([]);
    expect(await test.db.select().from(schema.notifications).where(eq(schema.notifications.organizationId, site.orgId))).toEqual([]);
    expect((await listForWebsite(site.websiteId, site.orgId)).open).toEqual([]);
    expect(await newForWebsite(site.websiteId, site.orgId)).toMatchObject({ count: 0 });
    expect((await adminFunnel(new Date(0))).detected).toBe(0);
  });

  it("looks for a kind that is switched off too", async () => {
    const site = await ownedSite();
    await writeOpportunitySetting(kindKey("no_faq"), 0, null);
    await testOnly(site);
    expect((await rowsOf(site.websiteId)).map((row) => row.kind)).toContain("no_faq");
    await writeOpportunitySetting(kindKey("no_faq"), 1, null);
  });

  it("stands in the way of nothing: the real scan still comes, finds the same and tells the owner", async () => {
    const site = await ownedSite();
    await testOnly(site);
    const [candidate] = await candidatesQuery(new Date(), 0, 10);
    expect(candidate).toMatchObject({ websiteId: site.websiteId, lastRunAt: null, lastOpportunityAt: null });
    expect(await dueForRecheck(new Date(Date.now() + 60 * DAY))).toEqual([]);
    state.load.mockResolvedValue(loaded(site));
    expect((await scanWebsite(site.websiteId, { trigger: "admin", pitch })).outcome).toBe("found");
    expect((await listForWebsite(site.websiteId, site.orgId)).open).toHaveLength(6);
    expect(state.emails).toHaveLength(1);
  });

  it("run again, replaces its earlier results and leaves the real ones alone", async () => {
    const { site } = await scanned();
    await testOnly(site);
    await testOnly(site);
    const rows = await rowsOf(site.websiteId);
    expect([rows.filter(isTestRow).length, rows.filter((row) => !isTestRow(row)).length]).toEqual([6, 6]);
  });

  it("can never be shown to the customer", async () => {
    const site = await ownedSite();
    await testOnly(site);
    const [row] = await rowsOf(site.websiteId);
    expect(await adminSetSuppressed(row.id, false)).toBeNull();
    expect((await rowsOf(site.websiteId)).every((item) => item.suppressed)).toBe(true);
  });

  it("is in the list of last scans, with what the speed test measured", async () => {
    const site = await ownedSite();
    await testOnly(site);
    expect(await recentRuns(5)).toMatchObject([{ domain: site.domain, trigger: "test", outcome: "found", findings: 6, note: "speed 8.4 s" }]);
  });

  it("finds a website by its id or any form of its address", async () => {
    const site = await ownedSite();
    for (const value of [site.websiteId, site.domain, ` https://www.${site.domain}/about?x=1 `]) expect(await websitesByIdOrDomain(value)).toEqual([{ id: site.websiteId, domain: site.domain }]);
    for (const value of ["nothing.test", "not an address", ""]) expect(await websitesByIdOrDomain(value)).toEqual([]);
  });
});

describe("the weeks after", () => {
  it("emails the next two, one a week, then stops", async () => {
    await scanned();
    expect(await emailsDue()).toEqual([]);
    await daysPass(7);
    expect(await runDaily()).toMatchObject({ emailsDue: 1, emailed: 1 });
    expect(await runDaily()).toMatchObject({ emailsDue: 0, emailed: 0 });
    await daysPass(7);
    expect(await runDaily()).toMatchObject({ emailed: 1 });
    await daysPass(7);
    expect(await runDaily()).toMatchObject({ emailsDue: 0 });
    expect(state.emails.map((email) => email.subject)).toEqual(["Headline no_contact", "Headline slow_mobile", "Headline broken_pages"]);
  });

  it("stops after a no, and while automatic scans are off", async () => {
    const { site, result } = await scanned();
    await daysPass(7);
    await writeOpportunitySetting(AUTOMATIC_KEY, 0, null);
    expect(await emailsDue()).toEqual([]);
    await writeOpportunitySetting(AUTOMATIC_KEY, 1, null);
    expect(await emailsDue()).toHaveLength(1);
    expect(await dismiss(site.orgId, result.opportunityId!)).toBe(true);
    expect(await emailsDue()).toEqual([]);
  });

  it("writes nothing more about an address that is not a website", async () => {
    const { site } = await scanned();
    await daysPass(8);
    expect(await emailsDue()).toHaveLength(1);
    await test.db.update(schema.websites).set({ domain: "vm.tiktok.com" }).where(eq(schema.websites.id, site.websiteId));
    expect(await emailsDue()).toEqual([]);
    expect(await runDaily()).toMatchObject({ emailsDue: 0, emailed: 0 });
  });

  it("does not email a problem the owner repaired meanwhile: it is marked fixed, and the next one goes the day after", async () => {
    const { site } = await scanned();
    await daysPass(7);
    state.load.mockResolvedValue(loaded(site, { pageSpeed: { fcpMs: 900, lcpMs: 1800, cls: 0, tbtMs: 0, speedIndexMs: 1000, performance: 95 } }));
    expect(await runDaily()).toMatchObject({ emailsDue: 1, emailed: 0 });
    expect((await rowsOf(site.websiteId)).find((row) => row.kind === "slow_mobile")?.status).toBe("fixed");
    expect(await runDaily()).toMatchObject({ emailsDue: 1, emailed: 1 });
    expect(state.emails.map((email) => email.subject)).toEqual(["Headline no_contact", "Headline broken_pages"]);
  });
});
