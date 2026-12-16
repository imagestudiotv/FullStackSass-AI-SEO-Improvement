import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { user } from "@/lib/db/auth-tables";
import { brandVoice, businessFacts, businessSheets, freePlanAccounts, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/*
  The facts sheet's storage, the customer's edits, the brand voice prefill
  and the two questions, against PGlite. The first content plan is the real
  one (lib/keywords/first-plan.ts), its jobs going to a fake queue.
*/

const state = vi.hoisted(() => ({ db: null as unknown, access: "owner" }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
async function contextFor(websiteId: string) {
  const db = state.db as TestDb["db"];
  const [site] = await db.select().from(websites).where(eq(websites.id, websiteId));
  if (!site) throw new Error("not found");
  return { site, orgId: site.organizationId, userId: "user_1", access: state.access };
}
vi.mock("@/lib/tenant", () => ({ requireWebsite: vi.fn(contextFor) }));
vi.mock("@/lib/websites/require-editor", () => ({
  requireEditor: vi.fn(async (id: string) => {
    const context = await contextFor(id);
    return context.access === "viewer" ? { ok: false, error: "view only" } : { ok: true, context };
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const inngestMock = vi.hoisted(() => ({ send: vi.fn(), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) }));
vi.mock("@/inngest/client", () => ({ inngest: inngestMock }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));

import { planFirstIfDue } from "@/lib/keywords/first-plan";
import { businessFactsFor, EMPTY_SHEET } from "./facts";
import { profileIsGuess, saveInferredProfile } from "@/lib/keywords/fallback-profile";
import { addBusinessFact, deleteBusinessFact, saveMainOffers, updateBusinessFact } from "./facts-actions";
import { openQuestions, QUESTIONS_WAIT_MS } from "./questions";
import { answerBusinessQuestions, skipBusinessQuestions } from "./questions-actions";
import { saveSiteSheet } from "./sheet-store";
import { prefillBrandVoice } from "./voice-prefill";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  state.access = "owner";
  inngestMock.send.mockReset();
  inngestMock.send.mockResolvedValue({ ids: [] });
  vi.stubEnv("QUALITY_V2", "");
  vi.stubEnv("QUALITY_V2_WEBSITE_IDS", "");
  vi.stubEnv("QUALITY_V2_QUESTIONS", "");
});
afterEach(() => vi.unstubAllEnvs());

/** A website on the Free plan, which may have its first content plan. */
async function freeSite(over: { industry?: string | null; country?: string | null } = {}) {
  const site = await seedWebsite(test, { status: null });
  const userId = `user_${randomUUID()}`;
  const now = new Date();
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@example.test`, emailVerified: true, createdAt: now, updatedAt: now });
  await test.db.insert(freePlanAccounts).values({ organizationId: site.orgId, websiteId: site.websiteId, domain: `${site.orgId}.example`, userId });
  await test.db.update(websites).set({ industry: over.industry ?? null, country: over.country ?? null }).where(eq(websites.id, site.websiteId));
  return site;
}

const SHEET = { facts: [], market: null, competitors: [], google: null, pagesRead: [], profileModel: "claude-opus-5-5" };

const research = async (websiteId: string) =>
  (await test.client.query("select 1 from job_outbox where name = 'website/research.requested' and data ->> 'websiteId' = $1", [websiteId])).rows.length;

describe("the facts sheet", () => {
  it("reads empty for a website never read", async () => {
    const { websiteId } = await seedWebsite(test);
    expect(await businessFactsFor(websiteId)).toEqual(EMPTY_SHEET);
  });

  it("reads back what the analysis stored, and the customer's edits become theirs", async () => {
    const { websiteId } = await seedWebsite(test);
    await saveSiteSheet(websiteId, {
      ...SHEET,
      facts: [{ kind: "price", text: "Packages from €1,900", sourceUrl: "https://s.example/prices", origin: "site" }],
      market: { country: "Italy", area: "Milan", language: "Italian", servesWidely: false },
      competitors: [{ name: "Rival", url: "https://rival.example/" }],
      askQuestions: false,
    });

    const added = await addBusinessFact(websiteId, { kind: "award", text: "  Best studio   2025 " });
    expect(added.ok).toBe(true);
    const [siteFact] = await test.db.select().from(businessFacts).where(and(eq(businessFacts.origin, "site"), eq(businessFacts.websiteId, websiteId)));
    expect(await updateBusinessFact(websiteId, siteFact.id, { kind: "price", text: "Packages from €2,100" })).toEqual({ ok: true, data: null });

    const sheet = await businessFactsFor(websiteId);
    expect(sheet.facts).toEqual([
      // Edited: the customer's now, still saying which page it came from.
      { kind: "price", text: "Packages from €2,100", sourceUrl: "https://s.example/prices", origin: "customer" },
      { kind: "award", text: "Best studio 2025", sourceUrl: null, origin: "customer" },
    ]);
    expect(sheet.market).toEqual({ country: "Italy", area: "Milan", language: "Italian", servesWidely: false });
    expect(sheet.competitors).toEqual([{ name: "Rival", url: "https://rival.example/" }]);
    expect(sheet.updatedAt).toBeInstanceOf(Date);

    if (!added.ok) throw new Error("unreachable");
    expect(await deleteBusinessFact(websiteId, added.data.id)).toEqual({ ok: true, data: null });
    expect((await businessFactsFor(websiteId)).facts).toHaveLength(1);
  });

  it("a re-read does not bring back site facts the customer removed or changed", async () => {
    const { websiteId } = await seedWebsite(test);
    const read = {
      ...SHEET,
      facts: [
        { kind: "price" as const, text: "Packages from €1,900", sourceUrl: "https://s.example/prices", origin: "site" as const },
        { kind: "client" as const, text: "Filmed for Brand X.", sourceUrl: "https://s.example/work", origin: "site" as const },
        { kind: "location" as const, text: "Studio in Milan", sourceUrl: "https://s.example/contact", origin: "site" as const },
      ],
      askQuestions: false,
    };
    await saveSiteSheet(websiteId, read);
    const rows = await test.db.select().from(businessFacts).where(eq(businessFacts.websiteId, websiteId));
    const byText = (t: string) => rows.find((r) => r.text === t)!;
    await updateBusinessFact(websiteId, byText("Packages from €1,900").id, { kind: "price", text: "Packages from €2,100" });
    await deleteBusinessFact(websiteId, byText("Filmed for Brand X.").id);

    // The site still says the old things (in other spacing and case); the re-read skips both.
    await saveSiteSheet(websiteId, { ...read, facts: [{ ...read.facts[0], text: "packages from  €1,900" }, { ...read.facts[1], text: "Filmed for Brand X" }, read.facts[2]] });
    expect((await businessFactsFor(websiteId)).facts.map((f) => `${f.origin}: ${f.text}`).sort()).toEqual([
      "customer: Packages from €2,100",
      "site: Studio in Milan",
    ]);
  });

  it("a failed or partial re-read erases neither the customer's facts nor the last good ones", async () => {
    const { websiteId } = await seedWebsite(test);
    const fact = (text: string, page: string) => ({ kind: "price" as const, text, sourceUrl: `https://s.example/${page}`, origin: "site" as const });
    const pages = ["", "prices", "platters"].map((page) => `https://s.example/${page}`);
    const texts = async () => (await businessFactsFor(websiteId)).facts.map((f) => `${f.origin}: ${f.text}`).sort();
    const full = {
      ...SHEET,
      facts: [fact("Cake for 10, 120 lei", "prices"), fact("Platter for 6, 180 lei", "platters")],
      market: { country: "Romania", area: "Cluj", language: "Romanian", servesWidely: false },
      competitors: [{ name: "Rival", url: "https://rival.example/" }],
      pagesRead: pages,
      askQuestions: false,
    };
    await saveSiteSheet(websiteId, full);
    await addBusinessFact(websiteId, { kind: "price", text: "Platter for 12, 340 lei" });
    const before = await texts();

    // The pages could not be turned into a sheet: only the homepage's country is known.
    await saveSiteSheet(websiteId, { ...SHEET, incomplete: true, market: { country: "Romania", area: null, language: null, servesWidely: false }, pagesRead: pages.slice(0, 1), askQuestions: false });
    expect(await texts()).toEqual(before);
    const sheet = await businessFactsFor(websiteId);
    expect([sheet.market?.area, sheet.competitors]).toEqual(["Cluj", full.competitors]);

    // One page did not answer: its fact stays, the page that did answer has the new price.
    await saveSiteSheet(websiteId, { ...full, facts: [fact("Cake for 10, 130 lei", "prices")], pagesRead: pages.slice(0, 2) });
    expect(await texts()).toEqual(["customer: Platter for 12, 340 lei", "site: Cake for 10, 130 lei", "site: Platter for 6, 180 lei"]);

    // A full read replaces what the site no longer says, never the customer's word.
    await saveSiteSheet(websiteId, { ...full, facts: [fact("Cake for 10, 130 lei", "prices")] });
    expect(await texts()).toEqual(["customer: Platter for 12, 340 lei", "site: Cake for 10, 130 lei"]);
  });

  it("saving what the business sells confirms a guessed profile, also without a change; a viewer cannot", async () => {
    const { websiteId } = await seedWebsite(test);
    const guess = { brandName: "Demo", industry: "catering", country: "Romania", language: "Romanian", description: "Catering.", targetAudience: null, services: ["Platters"], competitors: [], guessed: true as const };
    await saveInferredProfile(websiteId, guess);
    state.access = "viewer";
    expect((await saveMainOffers(websiteId, ["Hijacked"])).ok).toBe(false);
    expect(await profileIsGuess(websiteId)).toBe(true);
    state.access = "owner";
    expect(await saveMainOffers(websiteId, ["  "])).toEqual({ ok: false, error: "empty" });
    expect(await saveMainOffers(websiteId, [" Platters ", "platters", ""])).toEqual({ ok: true, data: null });
    expect(await profileIsGuess(websiteId)).toBe(false);
    const [site] = await test.db.select({ services: websites.services }).from(websites).where(eq(websites.id, websiteId));
    expect(site.services).toEqual(["Platters"]);
  });

  it("never edits another website's fact, and refuses a viewer and an empty fact", async () => {
    const mine = await seedWebsite(test);
    const theirs = await seedWebsite(test);
    const added = await addBusinessFact(theirs.websiteId, { kind: "other", text: "Theirs" });
    if (!added.ok) throw new Error("setup");
    expect(await updateBusinessFact(mine.websiteId, added.data.id, { kind: "other", text: "Hijacked" })).toEqual({ ok: false, error: "missing" });
    await deleteBusinessFact(mine.websiteId, added.data.id);
    expect((await businessFactsFor(theirs.websiteId)).facts.map((f) => f.text)).toEqual(["Theirs"]);
    expect(await addBusinessFact(mine.websiteId, { kind: "other", text: "   " })).toEqual({ ok: false, error: "empty" });
    state.access = "viewer";
    expect((await addBusinessFact(mine.websiteId, { kind: "other", text: "x" })).ok).toBe(false);
  });
});

describe("the brand voice prefill", () => {
  it("fills only empty fields and marks what it filled", async () => {
    const { websiteId } = await seedWebsite(test);
    await test.db.insert(brandVoice).values({ websiteId, facts: ["Typed by the owner"] });

    const filled = await prefillBrandVoice(websiteId, { tone: "Warm", usps: ["Same-day edits"], facts: ["From the site"] });

    expect(filled).toEqual(["tone", "usps"]);
    const [row] = await test.db.select().from(brandVoice).where(eq(brandVoice.websiteId, websiteId));
    expect(row.tone).toBe("Warm");
    expect(row.usps).toEqual(["Same-day edits"]);
    expect(row.facts).toEqual(["Typed by the owner"]);
    expect(row.prefilled).toMatchObject({ tone: "Warm", usps: ["Same-day edits"] });
    expect((row.prefilled as { facts?: unknown }).facts).toBeUndefined();
  });

  it("creates a row the launch checklist does not count as the customer's choice", async () => {
    const { websiteId } = await seedWebsite(test);
    await prefillBrandVoice(websiteId, { tone: null, usps: [], facts: ["Open since 2009"] });
    const [row] = await test.db.select().from(brandVoice).where(eq(brandVoice.websiteId, websiteId));
    expect(row.facts).toEqual(["Open since 2009"]);
    expect(row.createdAt.getTime()).toBe(row.updatedAt.getTime());
  });
});

describe("the two questions", () => {
  it("hold the first content plan while open and switched on, and only then", async () => {
    const { websiteId } = await freeSite();
    await saveSiteSheet(websiteId, { ...SHEET, askQuestions: true });

    // Switched off (the default): the plan starts as today.
    const off = await freeSite();
    await saveSiteSheet(off.websiteId, { ...SHEET, askQuestions: true });
    expect(await planFirstIfDue(off.websiteId)).toBe("queued");

    vi.stubEnv("QUALITY_V2_QUESTIONS", "on");
    expect(await planFirstIfDue(websiteId)).toBe("awaiting_answers");
    expect(await research(websiteId)).toBe(0);
    // Never for longer than QUESTIONS_WAIT_MS.
    expect(await planFirstIfDue(websiteId, new Date(Date.now() + QUESTIONS_WAIT_MS + 1000))).toBe("queued");
  });

  it("are shown for what is unknown, and answering fills only that and starts the plan", async () => {
    vi.stubEnv("QUALITY_V2_QUESTIONS", "on");
    const { websiteId } = await freeSite({ industry: null, country: null });
    vi.stubEnv("QUALITY_V2", "on");
    vi.stubEnv("QUALITY_V2_WEBSITE_IDS", websiteId);
    await saveSiteSheet(websiteId, { ...SHEET, askQuestions: true });
    expect(await openQuestions(websiteId)).toEqual({ sells: true, where: true });

    expect(await answerBusinessQuestions(websiteId, { sells: "Wedding films", where: "Milano, Italia" })).toEqual({ ok: true, data: null });

    const [site] = await test.db.select().from(websites).where(eq(websites.id, websiteId));
    expect(site.industry).toBe("Wedding films");
    expect(site.country).toBe("Italy");
    const [sheet] = await test.db.select().from(businessSheets).where(eq(businessSheets.websiteId, websiteId));
    expect(sheet.questionsStatus).toBe("answered");
    expect(sheet.market).toEqual({ country: "Italy", area: "Milano", language: null, servesWidely: false });
    expect(await research(websiteId)).toBe(1);
    expect(await openQuestions(websiteId)).toBeNull();
    // A later re-read does not ask again.
    await saveSiteSheet(websiteId, { ...SHEET, askQuestions: true });
    expect(await openQuestions(websiteId)).toBeNull();
  });

  it("skipping starts the plan as today", async () => {
    vi.stubEnv("QUALITY_V2_QUESTIONS", "on");
    const { websiteId } = await freeSite();
    await saveSiteSheet(websiteId, { ...SHEET, askQuestions: true });
    expect(await skipBusinessQuestions(websiteId)).toEqual({ ok: true, data: null });
    expect(await research(websiteId)).toBe(1);
  });
});
