import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { businessFacts, businessSheets, pages, successStories, videoSettings, websites } from "@/lib/db/schema";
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
      googleName: "Brightframe",
    });
    expect(await coverLocalFor(websiteId)).toEqual({ place: "Lisbon, Portugal", brandColor: "#c2a477" });
  });

  it("gives no local cover without a place or a colour", async () => {
    const { websiteId } = await seedWebsite(test);
    expect(await coverLocalFor(websiteId)).toBeNull();
  });
});

describe("the graphic's logo when the customer uploaded none (2026-12-02)", () => {
  const graphicOnly = { graphic: true, map: false, contact: false };

  it("is the business's logo from its customer story, matched by its website", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    await test.db.insert(successStories).values({
      slug: `story-${orgId}`.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
      name: "Brightframe",
      title: "A story",
      summary: "Short.",
      websiteUrl: `https://www.${orgId}.example/`,
      logoUrl: "https://cdn.example/stories/brightframe-logo.png",
    });
    expect((await blocksContext(websiteId, graphicOnly))?.logoUrl).toBe("https://cdn.example/stories/brightframe-logo.png");
  });

  it("else is the site's own logo picture as the audit read it, homepage first, made absolute", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    await test.db.insert(pages).values([
      { websiteId, url: `https://${orgId}.example/about/`, images: [{ src: "/img/about-logo.png", alt: null }] },
      {
        websiteId,
        url: `https://${orgId}.example/`,
        images: [
          { src: "/wp-content/uploads/hero.jpg", alt: "Our logo wall of clients" },
          { src: "data:image/png;base64,AAAA", alt: "logo" },
          { src: "/wp-content/uploads/2024/05/Site-Logo.png?v=2", alt: "" },
        ],
      },
    ]);
    // "Our logo wall of clients" says logo but not the business's name: not taken. The file named logo is.
    expect((await blocksContext(websiteId, graphicOnly))?.logoUrl).toBe(`https://${orgId}.example/wp-content/uploads/2024/05/Site-Logo.png?v=2`);
    await test.db.update(websites).set({ brandName: "Brightframe" }).where(eq(websites.id, websiteId));
    await test.db
      .update(pages)
      .set({ images: [{ src: "/img/clients.png", alt: "Client logos" }, { src: "/img/header.png", alt: "Brightframe logo" }] })
      .where(eq(pages.url, `https://${orgId}.example/`));
    expect((await blocksContext(websiteId, graphicOnly))?.logoUrl).toBe(`https://${orgId}.example/img/header.png`);
  });

  it("prefers the uploaded logo, and is none without any (never an http address or a favicon)", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    await test.db.insert(pages).values({ websiteId, url: `http://${orgId}.example/`, images: [{ src: "/logo.png", alt: null }, { src: "/favicon.ico", alt: null }] });
    expect((await blocksContext(websiteId, graphicOnly))?.logoUrl).toBeNull();
    await test.db.insert(videoSettings).values({ websiteId, logoUrl: "https://cdn.example/uploaded.png" });
    expect((await blocksContext(websiteId, graphicOnly))?.logoUrl).toBe("https://cdn.example/uploaded.png");
  });
});
