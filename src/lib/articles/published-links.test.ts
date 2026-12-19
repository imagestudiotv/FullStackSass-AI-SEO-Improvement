import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it, vi } from "vitest";

import { articles } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * "Published" comes with the article's address on the website, or with nothing
 * when RepGet does not know it (client, 19 Dec 2026): the reads behind Admin ->
 * Articles, its detail page, Content performance and the customer's list.
 */

const state = vi.hoisted(() => ({ db: null as unknown, site: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => ({ user: { id: "admin_user", email: "admin@links.test", emailVerified: true }, session: { id: "s", activeOrganizationId: null } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/website-access", async (original) => ({ ...(await original<object>()), requireWebsite: async () => ({ site: state.site }) }));
vi.mock("@/lib/tenant", async (original) => ({ ...(await original<object>()), requireWebsite: async () => ({ site: state.site }) }));

import { getAdminArticle, listAllArticles } from "@/lib/admin/actions";
import { getContentPerformance } from "@/lib/admin/content-performance";
import { listArticles } from "@/lib/articles/actions";

const PAGE = "https://site.test/blog/first-post/";
let test: TestDb;
let websiteId: string;
const ids: Record<string, string> = {};

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", "admin@links.test");
  test = await createTestDb();
  state.db = test.db;
  const seeded = await seedWebsite(test);
  websiteId = seeded.websiteId;
  state.site = { id: websiteId };
  const add = async (name: string, values: object) => {
    const [row] = await test.db
      .insert(articles)
      .values({ websiteId, title: `${name} ${randomUUID().slice(0, 4)}`, bodyHtml: "<p>Text</p>", ...values })
      .returning({ id: articles.id });
    ids[name] = row.id;
  };
  await add("linked", { status: "published", publishedUrl: PAGE, firstLiveAt: new Date() });
  // Delivered as a draft and published by hand on the website: shown as published.
  await add("byHand", { status: "draft", publishedUrl: `${PAGE}by-hand/`, firstLiveAt: new Date() });
  await add("unknown", { status: "published", publishedUrl: null });
  await add("preview", { status: "published", publishedUrl: "https://site.test/?p=9&preview=true" });
  // On the website as a draft only: its address opens nothing for a visitor.
  await add("draft", { status: "draft", publishedUrl: "https://site.test/?p=10" });
}, 180_000);

const EXPECTED = { linked: ["published", PAGE], byHand: ["published", `${PAGE}by-hand/`], unknown: ["published", null], preview: ["published", null], draft: ["draft", null] } as const;

describe("the address behind Published", () => {
  it("is in Admin -> Articles and on the article's page", async () => {
    const { rows } = await listAllArticles({});
    for (const [name, [status, liveUrl]] of Object.entries(EXPECTED)) {
      expect(rows.find((row) => row.id === ids[name]), name).toMatchObject({ status, liveUrl });
      expect(await getAdminArticle(ids[name]), name).toMatchObject({ status, liveUrl });
    }
    expect(rows[0]).not.toHaveProperty("publishedUrl");
  });

  it("is in Content performance's recent articles", async () => {
    const { recent } = await getContentPerformance();
    for (const [name, [status, liveUrl]] of Object.entries(EXPECTED)) expect(recent.find((row) => row.id === ids[name]), name).toMatchObject({ status, liveUrl });
  });

  it("is in the customer's list, which the calendar and Planned Articles read", async () => {
    const list = await listArticles(websiteId);
    for (const [name, [status, liveUrl]] of Object.entries(EXPECTED)) {
      const row = list.find((entry) => entry.id === ids[name]);
      expect(row?.liveUrl, name).toBe(liveUrl);
      if (status === "published") expect(row?.status, name).toBe("published");
    }
  });
});
