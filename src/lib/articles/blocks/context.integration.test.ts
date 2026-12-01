import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { businessFacts, businessSheets, videoSettings, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { blocksContext, coverLocalFor } from "./context";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

describe("what the blocks and the local cover read", () => {
  it("reads nothing more while every block is off", async () => {
    const { websiteId } = await seedWebsite(test);
    await test.db.insert(businessFacts).values({ websiteId, kind: "contact", text: "Call +351 21 000 0000.", origin: "site" });
    const context = await blocksContext(websiteId, { graphic: false, map: false, contact: false });
    expect(context?.settings).toEqual({ graphic: false, map: false, contact: false });
    expect(context?.facts).toEqual([]);
  });

  it("reads the settings, facts, Google's address, the colour and the uploaded logo", async () => {
    const { websiteId } = await seedWebsite(test);
    await test.db
      .update(websites)
      .set({ brandName: "Brightframe Studio", brandColor: "C2A477", language: "Italian" })
      .where(eq(websites.id, websiteId));
    await test.db.insert(businessFacts).values([
      { websiteId, kind: "price", text: "Full-day films from €1,900.", origin: "site", position: 0 },
      { websiteId, kind: "contact", text: "Call +351 21 000 0000.", origin: "customer", position: 1 },
    ]);
    await test.db.insert(businessSheets).values({
      websiteId,
      market: { country: "Portugal", area: "Lisbon", language: "Italian", servesWidely: false },
      google: { listing: { name: "Brightframe", address: "Rua Augusta 5, Lisboa", rating: 4.8, reviewCount: 20, mapsUrl: null }, city: "Lisboa" },
    });
    await test.db.insert(videoSettings).values({ websiteId, logoUrl: "https://cdn.example/logo.png" });

    expect(await blocksContext(websiteId, { graphic: true, map: true, contact: true })).toEqual({
      settings: { graphic: true, map: true, contact: true },
      brandName: "Brightframe Studio",
      brandColor: "#c2a477",
      logoUrl: "https://cdn.example/logo.png",
      language: "Italian",
      facts: [
        { kind: "price", text: "Full-day films from €1,900." },
        { kind: "contact", text: "Call +351 21 000 0000." },
      ],
      area: "Lisbon",
      country: "Portugal",
      googleAddress: "Rua Augusta 5, Lisboa",
    });
    expect(await coverLocalFor(websiteId)).toEqual({ place: "Lisbon, Portugal", brandColor: "#c2a477" });
  });

  it("gives no local cover without a place or a colour", async () => {
    const { websiteId } = await seedWebsite(test);
    expect(await coverLocalFor(websiteId)).toBeNull();
  });
});
