import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** The words per article a customer sends (client, 2026-12-17): Free has one length, whatever the form sends. */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/websites/require-editor", () => ({
  requireEditor: vi.fn(async (id: string) => {
    const db = state.db as TestDb["db"];
    const [site] = await db.select().from(websites).where(eq(websites.id, id));
    return { ok: true, context: { site, orgId: site.organizationId, userId: "user_1", access: "owner" } };
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/inngest/send", () => ({ queueJob: vi.fn(async () => true) }));
const plan = vi.hoisted(() => ({ free: new Set<string>() }));
vi.mock("@/lib/plans/free-plan-server", () => ({ isFreePlanWebsite: vi.fn(async (id: string) => plan.free.has(id)) }));

import { saveArticleSettings } from "./article-settings";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
const stored = async (id: string) => (await test.db.select({ words: websites.targetWordCount, style: websites.articleStyle }).from(websites).where(eq(websites.id, id)))[0]!;

describe("words per article", () => {
  it("a paid website keeps what the customer chose", async () => {
    const { websiteId } = await seedWebsite(test);
    expect(await saveArticleSettings(websiteId, { targetWordCount: 2500 })).toMatchObject({ ok: true });
    expect((await stored(websiteId)).words).toBe(2500);
  });
  it("a Free one stores no number, and a larger one saved before stays for later", async () => {
    const { websiteId } = await seedWebsite(test);
    await saveArticleSettings(websiteId, { targetWordCount: 2500 });
    plan.free.add(websiteId);
    expect(await saveArticleSettings(websiteId, { targetWordCount: 5000, articleStyle: "expert" })).toMatchObject({ ok: true });
    expect(await saveArticleSettings(websiteId, { targetWordCount: null })).toMatchObject({ ok: true });
    expect(await stored(websiteId)).toEqual({ words: 2500, style: "expert" });
  });
});
