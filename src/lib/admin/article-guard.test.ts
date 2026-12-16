import { randomUUID } from "node:crypto";

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GUARD_SITE_PREFIX, articleGuardOn, type GuardMode } from "@/lib/articles/article-guard";
import { adminAuditLog, organization, platformControls, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/** Admin -> Content performance -> "Safer articles": what each action leaves in the database. */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const guard = vi.hoisted(() => ({ requireAdmin: vi.fn(async () => ({ email: "ops@repget.test" })) }));
vi.mock("@/lib/admin/guard", () => guard);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { addArticleGuardWebsite, getArticleGuardControl, removeArticleGuardWebsite, setArticleGuardMode } from "./article-guard";

let test: TestDb;
const shop = randomUUID();
const studio = randomUUID();
const twins = [randomUUID(), randomUUID()];

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  for (const name of ["First", "Second"]) await test.db.insert(organization).values({ id: name, name: `${name} workspace`, slug: name, createdAt: new Date() });
  const site = (id: string, organizationId: string, domain: string, brandName: string) => ({ id, organizationId, url: `https://${domain}`, domain, brandName, status: "ready" });
  await test.db.insert(websites).values([
    site(shop, "First", "shop.example", "Platouri Demo"),
    site(studio, "First", "xn--caf-dma.example", "Brightframe Studio"),
    site(twins[0]!, "First", "twin.example", "Twin"),
    site(twins[1]!, "Second", "twin.example", "Twin"),
  ]);
});
beforeEach(async () => {
  await test.db.delete(platformControls);
  await test.db.delete(adminAuditLog);
  guard.requireAdmin.mockClear();
});

const logs = () => test.db.select().from(adminAuditLog);

describe("safer articles setting", () => {
  it("is off until changed, always leaves one state, and Off keeps the list", async () => {
    expect(await getArticleGuardControl()).toEqual({ mode: "off", websites: [], updatedBy: null, updatedAt: null });
    await addArticleGuardWebsite(shop);
    for (const [mode, shopOn, otherOn] of [["all", true, true], ["chosen", true, false], ["off", false, false], ["chosen", true, false]] as const) {
      const result = await setArticleGuardMode(mode);
      expect(result).toMatchObject({ ok: true, data: { mode, updatedBy: "ops@repget.test", websites: [{ id: shop, domain: "shop.example", brandName: "Platouri Demo" }] } });
      expect(await articleGuardOn(shop)).toBe(shopOn);
      expect(await articleGuardOn(studio)).toBe(otherOn);
    }
    expect((await getArticleGuardControl()).updatedAt).toBeInstanceOf(Date);
    const written = await logs();
    expect(written).toHaveLength(5);
    expect(new Set(written.map((row) => row.action))).toEqual(new Set(["platform.control_changed"]));
  });

  it("chosen with no website covers nobody", async () => {
    expect(await setArticleGuardMode("chosen")).toMatchObject({ ok: true, data: { mode: "chosen", websites: [] } });
    expect(await articleGuardOn(shop)).toBe(false);
  });

  it.each([
    ["shop.example", shop],
    [" https://WWW.Shop.example./platters?x=1#top ", shop],
    ["café.example", studio],
    [shop.toUpperCase(), shop],
  ])("finds one website by %s", async (query, id) => {
    const result = await addArticleGuardWebsite(query);
    expect(result).toMatchObject({ ok: true, data: { status: "added", control: { websites: [{ id }] } } });
  });

  it("asks which one when several websites share the address, and saves nothing until then", async () => {
    const result = await addArticleGuardWebsite("twin.example");
    expect(result).toMatchObject({ ok: true, data: { status: "choose" } });
    const matches = result.ok && result.data.status === "choose" ? result.data.matches : [];
    expect(matches.map((match) => [match.id, match.workspace]).sort()).toEqual([[twins[0], "First workspace"], [twins[1], "Second workspace"]].sort());
    expect(await test.db.select().from(platformControls)).toHaveLength(0);
    expect(await addArticleGuardWebsite(twins[1]!)).toMatchObject({ ok: true, data: { status: "added", control: { websites: [{ id: twins[1] }] } } });
  });

  it("refuses anything else and saves nothing", async () => {
    const bad = [null, undefined, "", "on", true, {}] as unknown as GuardMode[];
    for (const value of bad) expect(await setArticleGuardMode(value)).toMatchObject({ ok: false });
    for (const value of ["", "shop", "not an address", "hop.example", "example", randomUUID(), null, 5] as string[]) expect(await addArticleGuardWebsite(value)).toMatchObject({ ok: false });
    for (const value of ["", "shop.example", null] as string[]) expect(await removeArticleGuardWebsite(value)).toMatchObject({ ok: false });
    expect(await test.db.select().from(platformControls)).toHaveLength(0);
    expect(await logs()).toHaveLength(0);
  });

  it("removes a website by switching its row off; repeating an action changes and logs nothing", async () => {
    await addArticleGuardWebsite(shop);
    expect(await addArticleGuardWebsite(shop)).toMatchObject({ ok: true, data: { status: "already" } });
    for (let i = 0; i < 2; i++) expect(await removeArticleGuardWebsite(shop)).toMatchObject({ ok: true, data: { websites: [] } });
    expect(await test.db.select().from(platformControls)).toMatchObject([{ key: `${GUARD_SITE_PREFIX}${shop}`, enabled: false }]);
    expect((await logs()).map((row) => row.summary).sort()).toEqual([
      "Added shop.example to the websites chosen for safer articles",
      "Removed shop.example from the websites chosen for safer articles",
    ]);
    expect(await addArticleGuardWebsite(shop)).toMatchObject({ ok: true, data: { status: "added" } });
  });

  it("is for administrators only", async () => {
    for (const run of [() => getArticleGuardControl(), () => setArticleGuardMode("all"), () => addArticleGuardWebsite(shop), () => removeArticleGuardWebsite(shop)]) {
      guard.requireAdmin.mockRejectedValueOnce(new Error("not an admin"));
      await expect(run()).rejects.toThrow("not an admin");
    }
    expect(await test.db.select().from(platformControls)).toHaveLength(0);
  });
});
