import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import * as schema from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * A failed article in the admin (client, 2026-12-12: Admin -> Articles kept
 * its "1" for a failed article with no way to clear it). Dismiss stops that
 * failure counting in the menu badge, the Articles notice and the overview,
 * until the article fails again. Administrators only, audited. The
 * failed-analysis pattern (failed-analysis.test.ts).
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("@/lib/partners/server", () => ({ partnerDeps: () => ({ settings: { environment: () => "test" } }) }));
vi.mock("@/inngest/client", () => ({ inngest: { send: vi.fn(), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) } }));

import { getAdminBadges } from "@/lib/admin/badges";
import { getAttention } from "@/lib/admin/dashboard";
import { dismissedFailedArticles, openFailedArticles } from "@/lib/admin/failed-articles";
import { dismissAllFailedArticles, dismissFailedArticle } from "@/lib/admin/failed-articles-actions";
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
  await test.db.delete(schema.articles);
});

async function failedArticle(minutesAgo = 5, status = "failed") {
  const { websiteId } = await seedWebsite(test);
  const [row] = await test.db
    .insert(schema.articles)
    .values({ websiteId, title: "A failed article", status, error: "Free monthly AI limit reached", updatedAt: new Date(Date.now() - minutesAgo * 60_000) })
    .returning({ id: schema.articles.id });
  return row.id;
}

const waiting = async () => (await getAdminBadges({}, { fresh: true, now: new Date() }))["/admin/articles"]?.waiting ?? 0;
const statusOf = async (id: string) => (await test.db.select({ status: schema.articles.status }).from(schema.articles).where(eq(schema.articles.id, id)))[0]?.status;
const audit = async (id: string) => (await test.db.select({ action: schema.adminAuditLog.action }).from(schema.adminAuditLog).where(eq(schema.adminAuditLog.targetId, id))).map((row) => row.action);

describe("dismissing a failed article", () => {
  it("clears it from the badge and the overview, keeps the article as it is, and is audited", async () => {
    const id = await failedArticle();
    const other = await failedArticle(10);
    expect(await waiting()).toBe(2);
    expect((await getAttention()).failedArticles).toBe(2);

    expect(await dismissFailedArticle(id)).toEqual({ ok: true });
    expect(await waiting()).toBe(1);
    expect((await getAttention()).failedArticles).toBe(1);
    expect((await openFailedArticles()).map((article) => article.id)).toEqual([other]);
    expect(await dismissedFailedArticles([id, other])).toEqual(new Set([id]));
    expect(await statusOf(id)).toBe("failed");
    expect(await audit(id)).toEqual(["article.failure_dismissed"]);
  });

  it("counts the article again when it fails again later", async () => {
    const id = await failedArticle();
    await dismissFailedArticle(id);
    expect(await waiting()).toBe(0);
    // A new run failed after the dismissal: its failure moves updated_at.
    await test.db.update(schema.articles).set({ status: "failed", updatedAt: new Date(Date.now() + 60_000) }).where(eq(schema.articles.id, id));
    expect(await waiting()).toBe(1);
    expect((await getAttention()).failedArticles).toBe(1);
  });

  it("refuses an article that has not failed, and an unknown one", async () => {
    const draft = await failedArticle(5, "draft");
    expect(await dismissFailedArticle(draft)).toMatchObject({ ok: false });
    expect(await dismissFailedArticle("00000000-0000-4000-8000-000000000000")).toMatchObject({ ok: false });
    expect(await dismissFailedArticle("not-a-uuid")).toMatchObject({ ok: false });
  });
});

describe("dismissing every failed article at once", () => {
  it("clears the badge and the overview in one click, articles untouched, each audited", async () => {
    const one = await failedArticle();
    const two = await failedArticle(10);
    // Older than the badge's 30 days: only the overview counts it, and Dismiss all clears it too.
    const old = await failedArticle(60 * 24 * 40);
    expect(await waiting()).toBe(2);
    expect((await getAttention()).failedArticles).toBe(3);

    expect(await dismissAllFailedArticles()).toEqual({ ok: true, count: 3 });
    expect(await waiting()).toBe(0);
    expect((await getAttention()).failedArticles).toBe(0);
    expect(await statusOf(one)).toBe("failed");
    for (const id of [one, two, old]) expect(await audit(id)).toEqual(["article.failure_dismissed"]);
    expect(await dismissAllFailedArticles()).toEqual({ ok: true, count: 0 });
  });

  it("from the Articles notice clears exactly the badge's 30 days, leaving older failures to the overview", async () => {
    const recent = await failedArticle();
    const old = await failedArticle(60 * 24 * 40);
    expect(await waiting()).toBe(1);
    expect(await dismissAllFailedArticles("recent")).toEqual({ ok: true, count: 1 });
    expect(await waiting()).toBe(0);
    expect(await audit(recent)).toEqual(["article.failure_dismissed"]);
    expect(await audit(old)).toEqual([]);
    expect((await getAttention()).failedArticles).toBe(1);
    // The overview's button covers what the overview counts: every open failure.
    expect(await dismissAllFailedArticles("all")).toEqual({ ok: true, count: 1 });
    expect((await getAttention()).failedArticles).toBe(0);
  });

  it("is for administrators only", async () => {
    const id = await failedArticle();
    state.session = { user: { id: "u", email: "customer@example.test", emailVerified: true }, session: { id: "s" } };
    await expect(dismissAllFailedArticles()).rejects.toBeInstanceOf(NotAdminError);
    await expect(dismissFailedArticle(id)).rejects.toBeInstanceOf(NotAdminError);
    expect(await audit(id)).toEqual([]);
  });
});
