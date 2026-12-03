import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { integrationKeys, integrations, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** Admin -> Websites shows whether each website's CMS is connected (Daniel, 2026-12-02, shot 7). */

vi.mock("@/lib/db", () => ({ db: {} }));

import { cmsBadge, cmsConnectedFilterSql, cmsConnectionSql } from "./website-cms";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
});

async function cmsOf(websiteId: string) {
  const [row] = await test.db
    .select({ cms: cmsConnectionSql(websites.id), connected: cmsConnectedFilterSql(websites.id) })
    .from(websites)
    .where(eq(websites.id, websiteId));
  return row;
}

describe("cmsConnectionSql", () => {
  it("tells a connected CMS, the plugin, a plugin that never checked in, a broken connection and nothing apart", async () => {
    const none = await seedWebsite(test);
    expect(await cmsOf(none.websiteId)).toEqual({ cms: "none", connected: false });

    const waiting = await seedWebsite(test);
    await test.db.insert(integrationKeys).values({ websiteId: waiting.websiteId, keyHash: "hash-waiting", keyPrefix: "rg_test" });
    expect(await cmsOf(waiting.websiteId)).toEqual({ cms: "plugin_waiting", connected: false });

    const plugin = await seedWebsite(test);
    await test.db.insert(integrationKeys).values({ websiteId: plugin.websiteId, keyHash: "hash-plugin", keyPrefix: "rg_test", lastUsedAt: new Date() });
    expect(await cmsOf(plugin.websiteId)).toEqual({ cms: "plugin", connected: true });

    const broken = await seedWebsite(test);
    await test.db.insert(integrations).values({ websiteId: broken.websiteId, kind: "shopify", status: "error" });
    // The Google connection shares the table and is not a CMS.
    await test.db.insert(integrations).values({ websiteId: none.websiteId, kind: "google", status: "connected" });
    expect(await cmsOf(broken.websiteId)).toEqual({ cms: "broken:shopify", connected: false });
    expect((await cmsOf(none.websiteId)).cms).toBe("none");

    const cms = await seedWebsite(test);
    await test.db.insert(integrations).values({ websiteId: cms.websiteId, kind: "wordpress", status: "connected" });
    expect(await cmsOf(cms.websiteId)).toEqual({ cms: "cms:wordpress", connected: true });
  });
});

describe("cmsBadge", () => {
  it("names each state for the operator", () => {
    expect(cmsBadge("cms:wordpress")).toMatchObject({ label: "WordPress connected", tone: "success" });
    expect(cmsBadge("plugin", "2026-12-01T10:00:00Z")).toMatchObject({ label: "WordPress plugin", tone: "success", title: expect.stringContaining("2026-12-01 10:00") });
    expect(cmsBadge("plugin_waiting")).toMatchObject({ label: "Plugin not checked in", tone: "pending" });
    expect(cmsBadge("broken:shopify")).toMatchObject({ label: "Shopify disconnected", tone: "warning" });
    expect(cmsBadge("none")).toMatchObject({ label: "Not connected", tone: "neutral" });
  });
});
