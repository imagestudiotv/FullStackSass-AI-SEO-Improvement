import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { websiteLooks, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** When a website's look is read, and how often (site-look-store.ts). The read itself is given. */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import type { SiteLook } from "./site-look";
import { readSiteLookNow, siteLookFor, storedSiteLook, type LookSite } from "./site-look-store";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(Date.UTC(2026, 11, 17) + days * DAY);
const look = (over: Partial<SiteLook> = {}): SiteLook => ({
  version: 1, host: "shop.example", color: "#ffb81c", colorFrom: "button", second: null, dark: false, background: null, logo: null, phone: null, language: "en", links: [], picture: null, page: null, ...over,
});

async function site(): Promise<LookSite> {
  const { websiteId } = await seedWebsite(test);
  return { id: websiteId, url: "https://shop.example/", domain: "shop.example" };
}

describe("a website's look", () => {
  it("is read once for its articles, and again only after the period", async () => {
    const shop = await site();
    const read = vi.fn(async () => look());
    expect((await siteLookFor(shop, { read, now: at(0) }))?.color).toBe("#ffb81c");
    expect((await siteLookFor(shop, { read, now: at(29) }))?.color).toBe("#ffb81c");
    expect(read).toHaveBeenCalledTimes(1);
    expect((await storedSiteLook(shop))?.color).toBe("#ffb81c");
    read.mockResolvedValueOnce(look({ color: "#112299" }));
    expect((await siteLookFor(shop, { read, now: at(31) }))?.color).toBe("#112299");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("is read by one of two articles written at the same time", async () => {
    const shop = await site();
    const read = vi.fn(async () => look());
    await Promise.all([siteLookFor(shop, { read, now: at(0) }), siteLookFor(shop, { read, now: at(0) })]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("stays what it was when the site does not answer, which is tried again after three days", async () => {
    const shop = await site();
    await siteLookFor(shop, { read: async () => look(), now: at(0) });
    const read = vi.fn(async (): Promise<SiteLook | null> => null);
    expect((await siteLookFor(shop, { read, now: at(31) }))?.color).toBe("#ffb81c");
    await siteLookFor(shop, { read, now: at(33) });
    expect(read).toHaveBeenCalledTimes(1);
    await siteLookFor(shop, { read, now: at(35) });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("is never another address's: a changed address is read again", async () => {
    const shop = await site();
    await siteLookFor(shop, { read: async () => look(), now: at(0) });
    const moved = { ...shop, url: "https://north.example/", domain: "north.example" };
    expect(await storedSiteLook(moved)).toBeNull();
    expect(await siteLookFor(moved, { read: async () => null, now: at(1) })).toBeNull();
    expect((await siteLookFor(moved, { read: async () => look({ host: "north.example", color: "#00aa77" }), now: at(5) }))?.color).toBe("#00aa77");
  });

  it("is read now with the button, at most once a minute, and leaves the customer's own colour alone", async () => {
    const shop = await site();
    await test.db.update(websites).set({ brandColor: "#123456" }).where(eq(websites.id, shop.id));
    const read = vi.fn(async () => look());
    expect((await readSiteLookNow(shop, { read, now: at(0) })).status).toBe("found");
    expect(await readSiteLookNow(shop, { read, now: new Date(at(0).getTime() + 30_000) })).toMatchObject({ status: "wait", look: { color: "#ffb81c" } });
    read.mockResolvedValueOnce(look({ color: null }));
    expect((await readSiteLookNow(shop, { read, now: new Date(at(0).getTime() + 90_000) })).status).toBe("nothing");
    expect(read).toHaveBeenCalledTimes(2);
    const [row] = await test.db.select({ color: websites.brandColor }).from(websites).where(eq(websites.id, shop.id));
    expect(row.color).toBe("#123456");
    expect((await test.db.select().from(websiteLooks).where(eq(websiteLooks.websiteId, shop.id))).length).toBe(1);
  });

  it("is simply none while its table does not exist yet", async () => {
    const working = state.db;
    state.db = { select: () => { throw new Error('relation "website_looks" does not exist'); } };
    expect(await siteLookFor({ id: "x", url: "https://shop.example/", domain: "shop.example" }, { read: async () => look() })).toBeNull();
    expect(await storedSiteLook({ id: "x", url: "https://shop.example/" })).toBeNull();
    state.db = working;
  });
});
