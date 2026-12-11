import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import * as schema from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * A failed site analysis in the admin (client, 2026-12-04: "1 website with a
 * failed analysis" could not be cleared): Retry runs the same analysis job as
 * the customer's "Try again"; Dismiss stops that failure counting in the
 * badge, its notice and the overview, until the website fails again. Both
 * administrators only and audited.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("@/lib/partners/server", () => ({ partnerDeps: () => ({ settings: { environment: () => "test" } }) }));
const inngestMock = vi.hoisted(() => ({ send: vi.fn(), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) }));
vi.mock("@/inngest/client", () => ({ inngest: inngestMock }));

import { getAdminBadges } from "@/lib/admin/badges";
import { getAttention } from "@/lib/admin/dashboard";
import { dismissedFailures, openFailedAnalyses } from "@/lib/admin/failed-analysis";
import { dismissAllFailedAnalyses, dismissFailedAnalysis, retryWebsiteAnalysis } from "@/lib/admin/failed-analysis-actions";
import { NotAdminError } from "@/lib/admin/guard";

let test: TestDb;
const ADMIN = "admin@repget.test";
const asAdmin = { user: { id: "admin_user", email: ADMIN, emailVerified: true }, session: { id: "s", activeOrganizationId: null } };

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  state.session = asAdmin;
  inngestMock.send.mockReset();
  inngestMock.send.mockResolvedValue({ ids: [] });
  await test.db.delete(schema.websites);
});

async function failedSite(minutesAgo = 5) {
  const { websiteId } = await seedWebsite(test);
  await test.db
    .update(schema.websites)
    .set({ status: "failed", updatedAt: new Date(Date.now() - minutesAgo * 60_000) })
    .where(eq(schema.websites.id, websiteId));
  return websiteId;
}

const waiting = async () => (await getAdminBadges({}, { fresh: true, now: new Date() }))["/admin/websites"]?.waiting ?? 0;
const statusOf = async (id: string) => (await test.db.select({ status: schema.websites.status }).from(schema.websites).where(eq(schema.websites.id, id)))[0]?.status;
const audit = async (id: string) => (await test.db.select({ action: schema.adminAuditLog.action }).from(schema.adminAuditLog).where(eq(schema.adminAuditLog.targetId, id))).map((row) => row.action);

describe("dismissing a failed analysis", () => {
  it("clears it from the badge and the overview, keeps the website as it is, and is audited", async () => {
    const id = await failedSite();
    const other = await failedSite();
    expect(await waiting()).toBe(2);
    expect((await getAttention()).failedWebsites).toBe(2);

    expect(await dismissFailedAnalysis(id)).toEqual({ ok: true });
    expect(await waiting()).toBe(1);
    expect((await getAttention()).failedWebsites).toBe(1);
    expect((await openFailedAnalyses()).map((site) => site.id)).toEqual([other]);
    expect(await dismissedFailures([id, other])).toEqual(new Set([id]));
    // The website and its customer are untouched: still failed, still listed under Status: Failed.
    expect(await statusOf(id)).toBe("failed");
    expect(await audit(id)).toEqual(["website.analysis_failure_dismissed"]);
  });

  it("counts the website again when it fails again later", async () => {
    const id = await failedSite();
    await dismissFailedAnalysis(id);
    expect(await waiting()).toBe(0);
    // A new run failed after the dismissal (analyze-website sets updated_at with the status).
    await test.db.update(schema.websites).set({ status: "failed", updatedAt: new Date(Date.now() + 60_000) }).where(eq(schema.websites.id, id));
    expect(await waiting()).toBe(1);
  });

  it("refuses a website whose analysis has not failed, and an unknown one", async () => {
    const { websiteId } = await seedWebsite(test);
    expect(await dismissFailedAnalysis(websiteId)).toMatchObject({ ok: false });
    expect(await dismissFailedAnalysis("00000000-0000-4000-8000-000000000000")).toMatchObject({ ok: false });
    expect(await dismissFailedAnalysis("not-a-uuid")).toMatchObject({ ok: false });
  });
});

describe("dismissing every failed analysis at once (Daniel, 2026-12-11: from the notice)", () => {
  it("clears the badge and the overview in one click, websites untouched, each audited", async () => {
    const one = await failedSite();
    const two = await failedSite(10);
    const dismissedBefore = await failedSite(20);
    await dismissFailedAnalysis(dismissedBefore);
    expect(await waiting()).toBe(2);

    expect(await dismissAllFailedAnalyses()).toEqual({ ok: true, count: 2 });
    expect(await waiting()).toBe(0);
    expect((await getAttention()).failedWebsites).toBe(0);
    expect(await statusOf(one)).toBe("failed");
    expect(await audit(one)).toEqual(["website.analysis_failure_dismissed"]);
    expect(await audit(two)).toEqual(["website.analysis_failure_dismissed"]);
    expect(await dismissAllFailedAnalyses()).toEqual({ ok: true, count: 0 });
  });

  it("is for administrators only", async () => {
    const id = await failedSite();
    state.session = { user: { id: "u", email: "customer@example.test", emailVerified: true }, session: { id: "s" } };
    await expect(dismissAllFailedAnalyses()).rejects.toBeInstanceOf(NotAdminError);
    expect(await audit(id)).toEqual([]);
  });
});

describe("retrying a failed analysis", () => {
  it("queues the same analysis job as the customer's Try again, and the failure stops counting", async () => {
    const id = await failedSite(30);
    expect(await waiting()).toBe(1);
    expect(await retryWebsiteAnalysis(id)).toEqual({ ok: true });
    expect(await statusOf(id)).toBe("pending");
    expect(inngestMock.send).toHaveBeenCalledTimes(1);
    expect(inngestMock.send.mock.calls[0][0]).toMatchObject({ name: "website/analyze.requested", data: { websiteId: id } });
    expect(await waiting()).toBe(0);
    expect(await audit(id)).toEqual(["website.analysis_retried"]);
    // A second press while it runs queues nothing more.
    expect(await retryWebsiteAnalysis(id)).toMatchObject({ ok: false, error: "This website is already being analysed" });
    expect(inngestMock.send).toHaveBeenCalledTimes(1);
  });
});

describe("access", () => {
  it("is for administrators only", async () => {
    const id = await failedSite();
    state.session = { user: { id: "u", email: "customer@example.test", emailVerified: true }, session: { id: "s" } };
    await expect(dismissFailedAnalysis(id)).rejects.toBeInstanceOf(NotAdminError);
    await expect(retryWebsiteAnalysis(id)).rejects.toBeInstanceOf(NotAdminError);
    state.session = null;
    // Signed out: the sign-in redirect, never the change.
    await expect(dismissFailedAnalysis(id)).rejects.toThrow();
    expect(inngestMock.send).not.toHaveBeenCalled();
    expect(await audit(id)).toEqual([]);
  });
});
