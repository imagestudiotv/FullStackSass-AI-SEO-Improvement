import * as cheerio from "cheerio";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { articleBannerWords, articles, platformControls, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * "Reuse article banners" end to end on a disposable database: the switch,
 * the saved words, the rule (banner-reuse.ts) as articleBanners applies it,
 * and the record the article's cost panel reads. The model is mocked; the
 * made-up businesses are Brightframe Studio and Platouri Demo.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("server-only", () => ({}));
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

import { articleCost } from "@/lib/articles/article-cost";
import { saveArticleSettings } from "@/lib/websites/article-settings";

import { articleBanners, type ArticleBannersInput } from "./banner-context";
import { REUSE_LIMIT } from "./banner-reuse";
import { bannerReuseCounts, bannerWordsReused, REUSE_BANNER_KEYS, reuseBannersOn } from "./banner-reuse-store";
import type { BannerWords } from "./banner-html";
import type { BannerTextInput } from "./banner-text";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

async function studio(values: Partial<typeof websites.$inferInsert> = {}) {
  const { websiteId } = await seedWebsite(test);
  await test.db
    .update(websites)
    .set({ brandName: "Brightframe Studio", url: "https://brightframe.example/", domain: "brightframe.example", description: "Wedding films in Lisbon.", services: ["Wedding films"], ...values })
    .where(eq(websites.id, websiteId));
  return websiteId;
}
async function article(websiteId: string, title = "Choosing a wedding videographer") {
  const [row] = await test.db.insert(articles).values({ websiteId, title, status: "generating" }).returning({ id: articles.id });
  return row!.id;
}
/** Turns the switch on for these websites only (Admin > Spending, "Chosen websites"). */
async function chooseWebsites(...ids: string[]) {
  const rows = [{ key: REUSE_BANNER_KEYS.chosen, enabled: true }, ...ids.map((id) => ({ key: `${REUSE_BANNER_KEYS.sitePrefix}${id}`, enabled: true }))];
  for (const row of rows) await test.db.insert(platformControls).values(row).onConflictDoUpdate({ target: platformControls.key, set: { enabled: true } });
}

const WORDS = {
  headerLine: "Brightframe Studio films weddings across Lisbon.",
  footerHeadline: "Planning your wedding film?",
  footerLine: "Talk to Brightframe Studio about your day.",
  buttonText: "Visit Brightframe Studio",
  label: "Wedding films",
  tagline: "Wedding films across Lisbon",
};
const QUIET = { fetchImage: async () => null, look: async () => null, fetchPage: async () => null };
const input = (websiteId: string, articleId: string, more: Partial<ArticleBannersInput> = {}): ArticleBannersInput => ({
  websiteId, articleId, title: "Choosing a wedding videographer", targetKeyword: "wedding videographer", language: "English", points: [] as string[], ...more,
});
const headerLine = (html: string | null) => cheerio.load(html!, null, false)("p").first().text();
const writer = (words: BannerWords = WORDS) => vi.fn<(input: BannerTextInput) => Promise<BannerWords | null>>(async () => words);
const rowsOf = (websiteId: string) => test.db.select().from(articleBannerWords).where(eq(articleBannerWords.websiteId, websiteId));

describe("the switch", () => {
  it("is off with no row: every article asks the model, and nothing is saved", async () => {
    const websiteId = await studio();
    expect(await reuseBannersOn(websiteId)).toBe(false);
    const write = writer();
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    expect(write).toHaveBeenCalledTimes(2);
    expect(await rowsOf(websiteId)).toEqual([]);
  });
  it("covers only the chosen websites", async () => {
    const [chosen, other] = [await studio(), await studio()];
    await chooseWebsites(chosen);
    expect(await reuseBannersOn(chosen)).toBe(true);
    expect(await reuseBannersOn(other)).toBe(false);
  });
});

describe("with the switch on", () => {
  it("saves checked words, then uses them for the next article with no model call and no paid call", async () => {
    const websiteId = await studio();
    await chooseWebsites(websiteId);
    const write = writer();
    let paidCalls = 0;
    const paid = async <T,>(call: () => Promise<T>) => {
      paidCalls += 1;
      return call();
    };
    const first = await article(websiteId);
    await articleBanners(input(websiteId, first), { write, paid, ...QUIET });
    expect(write).toHaveBeenCalledTimes(1);

    const second = await article(websiteId, "Wedding film or photos first?");
    const banners = await articleBanners(input(websiteId, second, { title: "Wedding film or photos first?", targetKeyword: "wedding film" }), { write, paid, ...QUIET });
    expect(write).toHaveBeenCalledTimes(1);
    expect(paidCalls).toBe(1);
    expect(headerLine(banners!.header)).toBe(WORDS.headerLine);

    const rows = await rowsOf(websiteId);
    const saved = rows.find((row) => row.articleId === first)!;
    expect(saved).toMatchObject({ language: "English", target: "https://brightframe.example", offerKey: "", reusedFrom: null, words: WORDS });
    expect(rows.find((row) => row.articleId === second)).toMatchObject({ reusedFrom: saved.id, words: WORDS });
    expect(await bannerWordsReused(second)).toBe(true);
    expect(await bannerWordsReused(first)).toBe(false);
    expect(await bannerReuseCounts(new Date(Date.now() - 60_000))).toMatchObject({ saved: expect.any(Number), reused: expect.any(Number) });
  });

  it("a second try of the same article takes the same words and counts once", async () => {
    const websiteId = await studio();
    await chooseWebsites(websiteId);
    const write = writer();
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    const again = await article(websiteId);
    await articleBanners(input(websiteId, again), { write, ...QUIET });
    await articleBanners(input(websiteId, again), { write, ...QUIET });
    expect(write).toHaveBeenCalledTimes(1);
    expect((await rowsOf(websiteId)).filter((row) => row.reusedFrom !== null)).toHaveLength(1);
  });

  it(`serves ${REUSE_LIMIT} more articles, then the next one gets new words, saved in their turn`, async () => {
    const websiteId = await studio();
    await chooseWebsites(websiteId);
    const write = writer();
    for (let i = 0; i < REUSE_LIMIT + 1; i += 1) await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    expect(write).toHaveBeenCalledTimes(1);
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    expect(write).toHaveBeenCalledTimes(2);
    expect((await rowsOf(websiteId)).filter((row) => row.reusedFrom === null)).toHaveLength(2);
  });

  it.each([
    ["another language", { language: "Portuguese" }],
    ["no language given is English, so it matches", null],
  ])("keeps languages apart: %s", async (_case, more) => {
    const websiteId = await studio();
    await chooseWebsites(websiteId);
    const write = writer();
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    await articleBanners(input(websiteId, await article(websiteId), more ?? { language: null }), { write, ...QUIET });
    expect(write).toHaveBeenCalledTimes(more ? 2 : 1);
  });

  it("keeps button addresses apart: the customer's own address in Article Settings is another target", async () => {
    const websiteId = await studio();
    await chooseWebsites(websiteId);
    const write = writer();
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    await saveArticleSettings(websiteId, { bannerButtonUrl: "https://brightframe.example/contact" });
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    expect(write).toHaveBeenCalledTimes(2);
    expect(new Set((await rowsOf(websiteId)).map((row) => row.target))).toEqual(new Set(["https://brightframe.example", "https://brightframe.example/contact"]));
  });

  it("never uses another website's words", async () => {
    const [one, two] = [await studio(), await studio()];
    await chooseWebsites(one, two);
    const write = writer();
    await articleBanners(input(one, await article(one)), { write, ...QUIET });
    await articleBanners(input(two, await article(two)), { write, ...QUIET });
    expect(write).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["a refused text (the plain wording shows)", { ...WORDS, footerLine: null }],
    ["no label", { ...WORDS, label: null }],
  ])("never saves words with %s", async (_case, words) => {
    const websiteId = await studio();
    await chooseWebsites(websiteId);
    const write = writer(words);
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    expect(write).toHaveBeenCalledTimes(2);
    expect(await rowsOf(websiteId)).toEqual([]);
  });

  it("never saves when the model gave nothing (the fallback wording)", async () => {
    const websiteId = await studio();
    await chooseWebsites(websiteId);
    const write = vi.fn<(input: BannerTextInput) => Promise<BannerWords | null>>(async () => null);
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    expect(await rowsOf(websiteId)).toEqual([]);
  });

  it("does not use saved words that fail this article's checks, and writes new ones", async () => {
    const websiteId = await studio();
    await chooseWebsites(websiteId);
    const dated = { ...WORDS, footerHeadline: "Your 2027 wedding film?" };
    const write = vi.fn(async () => dated);
    // The first article's title allows "2027"; the next one's does not.
    await articleBanners(input(websiteId, await article(websiteId), { title: "Wedding films for 2027" }), { write, ...QUIET });
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    expect(write).toHaveBeenCalledTimes(2);
  });

  it("asks nothing when the customer set every text, as before", async () => {
    const websiteId = await studio();
    await chooseWebsites(websiteId);
    await saveArticleSettings(websiteId, { bannerButtonText: "Book", bannerHeaderLine: "Our films.", bannerFooterHeadline: "Ready?", bannerFooterLine: "Write to us." });
    const write = writer();
    await articleBanners(input(websiteId, await article(websiteId)), { write, ...QUIET });
    expect(write).not.toHaveBeenCalled();
    expect(await rowsOf(websiteId)).toEqual([]);
  });

  describe("in a guarded article", () => {
    const page = "https://shop.example/platter-6";
    const offer = { id: "O1", name: "Platou pentru 6 persoane", quote: "Platou pentru 6 persoane, de la 180 lei", price: "de la 180 lei", url: page, pageTitle: null, origin: "page" as const, observedAt: "2026-12-16T00:00:00Z" };
    const seller = {
      ownNames: ["Platouri Demo"], ownHosts: ["shop.example", "www.shop.example"], industry: "Catering", services: ["Platouri"], country: "Romania", language: "Romanian", area: null, places: [], servesWidely: false,
      competitors: [], allowedCompetitors: [],
    };
    const shop = () => studio({ brandName: "Platouri Demo", url: "https://shop.example/", domain: "shop.example", description: null, services: [] });
    const guarded = (websiteId: string, articleId: string, offers = [offer]) => ({
      websiteId, articleId, title: "Platouri pentru o petrecere acasă", targetKeyword: "platouri petrecere", language: "Romanian",
      points: [] as string[], guarded: true, offers, seller, voice: { person: "neutral" as const, basis: "default" as const },
    });
    const written = {
      headerLine: "Platou pentru 6 persoane de la Platouri Demo, de la 180 lei.", footerHeadline: "Platou pentru 6 persoane", footerLine: "Platoul pentru 6 persoane este pe site.",
      buttonText: "Vezi platoul", label: "Platouri", tagline: "Platouri pentru 6 persoane",
    };

    it("uses words saved for the same offer", async () => {
      const websiteId = await shop();
      await chooseWebsites(websiteId);
      const write = writer(written);
      await articleBanners(guarded(websiteId, await article(websiteId)), { write, ...QUIET });
      const banners = await articleBanners(guarded(websiteId, await article(websiteId)), { write, ...QUIET });
      expect(write).toHaveBeenCalledTimes(1);
      expect(headerLine(banners!.header)).toBe(written.headerLine);
      expect((await rowsOf(websiteId))[0]).toMatchObject({ target: page, offerKey: expect.stringMatching(/^offer:/) });
    });
    it("never another offer's words, nor an ordinary article's", async () => {
      const websiteId = await shop();
      await chooseWebsites(websiteId);
      const write = writer(written);
      await articleBanners(guarded(websiteId, await article(websiteId)), { write, ...QUIET });
      // Same page, another price: another offer.
      await articleBanners(guarded(websiteId, await article(websiteId), [{ ...offer, price: "de la 210 lei", quote: "Platou pentru 6 persoane, de la 210 lei" }]), { write, ...QUIET });
      expect(write).toHaveBeenCalledTimes(2);
      // An ordinary article whose button opens the same page.
      await saveArticleSettings(websiteId, { bannerButtonUrl: page });
      const plain = writer();
      await articleBanners(input(websiteId, await article(websiteId), { language: "Romanian" }), { write: plain, ...QUIET });
      expect(plain).toHaveBeenCalledTimes(1);
    });
    it("never saves words the offer check replaced", async () => {
      const websiteId = await shop();
      await chooseWebsites(websiteId);
      await articleBanners(guarded(websiteId, await article(websiteId)), { write: writer({ ...written, headerLine: "Livrare gratuită la Platouri Demo." }), ...QUIET });
      expect(await rowsOf(websiteId)).toEqual([]);
    });
  });
});

describe("the cost of an article that used saved words", () => {
  it("records no banner-words call, so the panel shows $0 and says reused", async () => {
    const at = new Date();
    const cost = articleCost([{ at, purpose: "article_body", costUsd: 0.3, articleId: "a1", runId: "r1" }], { id: "a1", current: true, bannerWordsReused: true })!;
    expect(cost.bannerParts.words).toEqual({ measuredUsd: 0, estimatedUsd: 0, unknownCalls: 0 });
    expect(cost.bannerWordsReused).toBe(true);
  });
});
