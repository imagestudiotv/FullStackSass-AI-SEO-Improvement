import * as cheerio from "cheerio";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * The banners of a new article, from the website as it is (banner-context.ts)
 * and its Article Settings (migration 0106): on by default for every website,
 * the first article included; the customer's overrides win; the logo only
 * when it loads. The model and the logo download are mocked.
 */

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

import { saveArticleSettings } from "@/lib/websites/article-settings";

import { articleBanners, verifiedLogo } from "./banner-context";
import type { BannerTextInput } from "./banner-text";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

/** A made-up business: Brightframe Studio. */
async function studio(values: Partial<typeof websites.$inferInsert> = {}) {
  const { websiteId } = await seedWebsite(test);
  await test.db
    .update(websites)
    .set({ brandName: "Brightframe Studio", url: "https://brightframe.example/", domain: "brightframe.example", brandColor: "#c2410c", description: "Wedding films in Lisbon.", ...values })
    .where(eq(websites.id, websiteId));
  return websiteId;
}

const WORDS = { headerLine: "Wedding films across Lisbon.", footerHeadline: "Planning your wedding film?", footerLine: "Talk to us about your day.", buttonText: "Visit Brightframe Studio" };
const input = (websiteId: string) => ({ websiteId, articleId: "article-1", title: "Choosing a wedding videographer", targetKeyword: "wedding videographer", language: "English", points: ["Packages from €1,900"] });
const png = (width: number, height: number) => sharp({ create: { width, height, channels: 4, background: { r: 194, g: 65, b: 12, alpha: 1 } } }).png().toBuffer();

describe("article banners for a new article", () => {
  it("are on by default, both of them, for every website (existing ones get the column default)", async () => {
    const websiteId = await studio();
    const [row] = await test.db
      .select({ on: websites.articleBanners, header: websites.articleBannerHeader, footer: websites.articleBannerFooter, custom: websites.articleBanner })
      .from(websites)
      .where(eq(websites.id, websiteId));
    expect(row).toEqual({ on: true, header: true, footer: true, custom: {} });

    const write = vi.fn<(input: BannerTextInput) => Promise<typeof WORDS>>(async () => WORDS);
    const banners = await articleBanners(input(websiteId), { write, fetchImage: async () => null });
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][0]).toMatchObject({ brandName: "Brightframe Studio", language: "English", description: "Wedding films in Lisbon.", points: ["Packages from €1,900"] });
    const header = cheerio.load(banners!.header!, null, false);
    expect(header("aside").attr("data-repget-block")).toBe("banner-header");
    expect(header("p").text()).toBe("Wedding films across Lisbon.");
    expect(header("a").attr("href")).toBe("https://brightframe.example/");
    // No logo found anywhere: the name badge, no picture.
    expect(header("img").length).toBe(0);
    const footer = cheerio.load(banners!.footer!, null, false);
    expect(footer("p").first().text()).toBe("Planning your wedding film?");
    expect(banners!.siteHosts).toContain("brightframe.example");
  });

  it("use the customer's settings: overrides instead of the written words, a banner switched off, no model call when every text is set", async () => {
    const websiteId = await studio();
    expect(
      await saveArticleSettings(websiteId, {
        articleBannerHeader: false,
        bannerFooterHeadline: "Your film, your way",
        bannerFooterLine: "Brightframe Studio films weddings across Portugal.",
        bannerButtonText: "Book a call",
        bannerButtonUrl: "https://brightframe.example/contact",
        bannerColor: "#1D4ED8",
      }),
    ).toEqual({ ok: true, data: null });
    const [row] = await test.db.select({ header: websites.articleBannerHeader, custom: websites.articleBanner }).from(websites).where(eq(websites.id, websiteId));
    expect(row.header).toBe(false);
    expect(row.custom).toMatchObject({ footerHeadline: "Your film, your way", buttonUrl: "https://brightframe.example/contact", color: "#1d4ed8" });

    const write = vi.fn(async () => WORDS);
    const banners = await articleBanners(input(websiteId), { write, fetchImage: async () => null });
    expect(write).not.toHaveBeenCalled();
    expect(banners!.header).toBeNull();
    const $ = cheerio.load(banners!.footer!, null, false);
    expect($("p").first().text()).toBe("Your film, your way");
    expect($("a").text()).toBe("Book a call");
    expect($("a").attr("href")).toBe("https://brightframe.example/contact");
    expect($("aside").attr("style")).toContain("background-color:#1d4ed8");

    // Cleared again: back to the article's words. A save without banner fields keeps them.
    await saveArticleSettings(websiteId, { faqSection: true });
    expect((await test.db.select({ custom: websites.articleBanner }).from(websites).where(eq(websites.id, websiteId)))[0].custom).toMatchObject({ buttonText: "Book a call" });
    await saveArticleSettings(websiteId, { bannerButtonText: "" });
    expect((await test.db.select({ custom: websites.articleBanner }).from(websites).where(eq(websites.id, websiteId)))[0].custom).toMatchObject({ buttonText: null });

    // An unsafe link is refused.
    expect(await saveArticleSettings(websiteId, { bannerButtonUrl: "javascript:alert(1)" })).toMatchObject({ ok: false });
  });

  describe("in a guarded article", () => {
    const page = "https://shop.example/platter-6";
    const offer = { id: "O1", name: "Platou pentru 6 persoane", quote: "Platou pentru 6 persoane, de la 180 lei", price: "de la 180 lei", url: page, pageTitle: null, origin: "page" as const, observedAt: "2026-12-16T00:00:00Z" };
    const seller = {
      ownNames: ["Platouri Demo"], ownHosts: ["shop.example", "www.shop.example"], industry: "Catering", services: ["Platouri"], country: "Romania", language: "Romanian", area: null, places: [], servesWidely: false,
      competitors: [{ name: "Zentrova", host: "rival.example" }], allowedCompetitors: [],
    };
    const shop = () => studio({ brandName: "Platouri Demo", url: "https://shop.example/", domain: "shop.example", description: null, services: [] });
    const guarded = (websiteId: string) => ({
      websiteId, articleId: "article-1", title: "Platouri cu livrare gratuită de Crăciun la 149 lei", targetKeyword: "platouri livrare gratuita", language: "Romanian",
      points: [] as string[], guarded: true, offers: [offer], seller, voice: { person: "neutral" as const, basis: "default" as const },
    });
    const read = (html: string | null) => {
      const $ = cheerio.load(html!, null, false);
      return { marker: $("aside").attr("data-repget-block"), lines: $("p").toArray().map((p) => $(p).text()), button: $("a").text(), href: $("a").attr("href") };
    };
    const written = { headerLine: "Platou pentru 6 persoane de la Platouri Demo, de la 180 lei.", footerHeadline: "Platou pentru 6 persoane", footerLine: "Platoul pentru 6 persoane este pe site.", buttonText: "Vezi platoul" };

    it("keep the offer's quantity and 'from', and open its page unless the customer set an address", async () => {
      const websiteId = await shop();
      const banners = await articleBanners(guarded(websiteId), { write: async () => written, fetchImage: async () => null });
      expect(read(banners!.header)).toEqual({ marker: "banner-header", lines: [written.headerLine], button: "Vezi platoul", href: page });
      await saveArticleSettings(websiteId, { bannerButtonUrl: "https://shop.example/contact", bannerButtonText: "Contact" });
      const own = await articleBanners(guarded(websiteId), { write: async () => written, fetchImage: async () => null });
      expect(read(own!.footer)).toMatchObject({ button: "Contact", href: "https://shop.example/contact" });
      // Never a page on another host.
      await saveArticleSettings(websiteId, { bannerButtonUrl: "" });
      const elsewhere = await articleBanners({ ...guarded(websiteId), offers: [{ ...offer, url: "https://rival.example/platter" }] }, { write: async () => written, fetchImage: async () => null });
      expect(read(elsewhere!.footer).href).toBe("https://shop.example/");
    });

    it.each([
      ["a promise from the title", "Livrare gratuită de Crăciun la Platouri Demo."],
      ["another seller's price", "Platou pentru 6 persoane la 149 lei."],
      ["a price without its 'from'", "Platou pentru 6 persoane la doar 180 lei."],
      ["a price without its quantity", "Platouri Demo: platouri de la 180 lei."],
      ["another seller", "Platouri mai bune decât Zentrova."],
      ["a second voice", "Platourile noastre pentru 6 persoane."],
    ])("replace %s with the offer itself", async (_case, line) => {
      const websiteId = await shop();
      const banners = await articleBanners(guarded(websiteId), { write: async () => ({ headerLine: line, footerHeadline: line, footerLine: line, buttonText: "Livrare gratuită" }), fetchImage: async () => null });
      expect(read(banners!.header)).toMatchObject({ lines: ["Platou pentru 6 persoane la Platouri Demo: de la 180 lei."], button: "Vedeți detaliile", href: page });
      expect(read(banners!.footer).lines).toEqual(["Platou pentru 6 persoane", "Platou pentru 6 persoane: de la 180 lei. Detaliile sunt pe site-ul Platouri Demo."]);
    });

    it("are the neutral ones, with no model call, when there is nothing of its own to promote", async () => {
      const websiteId = await shop();
      const write = vi.fn(async () => written);
      const banners = await articleBanners({ ...guarded(websiteId), offers: [] }, { write, fetchImage: async () => null });
      expect(write).not.toHaveBeenCalled();
      expect(read(banners!.header)).toMatchObject({ button: "Vizitați Platouri Demo", href: "https://shop.example/" });
    });
  });

  it("are none when switched off", async () => {
    const websiteId = await studio({ articleBanners: false });
    const write = vi.fn(async () => WORDS);
    expect(await articleBanners(input(websiteId), { write })).toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it("still go in with neutral words when the model fails", async () => {
    const websiteId = await studio();
    const banners = await articleBanners(input(websiteId), { write: async () => { throw new Error("overloaded"); }, fetchImage: async () => null });
    expect(cheerio.load(banners!.footer!, null, false)("a").text()).toBe("Visit Brightframe Studio");
  });

  it("show the logo only when it loads: a decoded image, stored as a copy fitted to the banner", async () => {
    const websiteId = await studio();
    // The customer's video logo is the first place a logo is looked for.
    const { videoSettings } = await import("@/lib/db/schema");
    await test.db.insert(videoSettings).values({ websiteId, logoUrl: "https://brightframe.example/logo.png" });
    const image = await png(800, 200);
    const store = vi.fn(async () => "https://cdn.repget.example/brightframe/logo.png");
    const banners = await articleBanners(input(websiteId), { write: async () => WORDS, fetchImage: async () => image, store });
    const $ = cheerio.load(banners!.header!, null, false);
    expect($("img").attr("src")).toBe("https://cdn.repget.example/brightframe/logo.png");
    expect($("img").attr("alt")).toBe("Brightframe Studio logo");
    expect(store).toHaveBeenCalledTimes(1);

    // Not an image, too small, or not https: the name badge.
    expect(await verifiedLogo("https://brightframe.example/logo.png", { fetchImage: async () => Buffer.from("<html>not an image</html>") })).toBeNull();
    expect(await verifiedLogo("https://brightframe.example/logo.png", { fetchImage: async () => png(8, 8) })).toBeNull();
    expect(await verifiedLogo("http://brightframe.example/logo.png", { fetchImage: async () => image })).toBeNull();
    expect(await verifiedLogo("https://brightframe.example/logo.png", { fetchImage: async () => image })).toEqual({ url: "https://brightframe.example/logo.png", width: 800, height: 200 });
  });
});
