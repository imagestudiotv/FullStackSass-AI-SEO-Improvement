import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { articles, articleVersions, businessFacts, competitors, integrations, pages, platformControls, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedCalendarItem, seedWebsite } from "@/test/fixtures";

/*
  One merchant, from its brief to the request that sends its article
  (the "Safer articles" switch, lib/articles/article-guard.ts). A made-up shop
  sells "Platou pentru 6 persoane, de la 180 lei"; a competing shop sells one
  for 149 lei with free holiday delivery. What must hold: the article carries
  the shop's own amount with its "de la", links its own page, and nothing of
  the competitor - and one that does not is held, saying which part is wrong.

  Real: the rows, the steps, the source rules, the offers reader, the checks,
  the links, the blocks. Made up: the websites (one fetch), the search results
  and every model call.
*/
const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const queue = vi.hoisted(() => ({ send: vi.fn(), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) }));
vi.mock("@/inngest/client", () => ({ inngest: queue }));
const calls = vi.hoisted(() => ({
  create: vi.fn(), search: vi.fn(), fetch: vi.fn(), outline: vi.fn(), body: vi.fn(), synthesize: vi.fn(), correct: vi.fn(), banner: vi.fn(), late: vi.fn(), notify: vi.fn(),
}));
vi.mock("@/lib/ai/client", async (original) => ({ ...(await original<object>()), anthropic: { messages: { create: calls.create } }, isAiConfigured: () => true }));
vi.mock("@/lib/providers/dataforseo", async (original) => ({ ...(await original<object>()), isDataForSeoConfigured: () => true, articleSearch: calls.search }));
vi.mock("@/lib/net/safe-fetch", async (original) => ({ ...(await original<object>()), safeFetch: calls.fetch }));
vi.mock("@/lib/articles/generate", async (original) => ({ ...(await original<object>()), generateOutline: calls.outline, generateBody: calls.body }));
vi.mock("@/lib/articles/research", async (original) => ({
  ...(await original<object>()),
  planResearchSearch: async () => ({ primaryQuery: "platou 6 persoane" }),
  // The model picks whatever it was offered: the rules before and after it keep sellers out.
  rankResearchSources: async (_brief: unknown, candidates: unknown[]) => candidates,
  synthesizeResearch: calls.synthesize,
}));
vi.mock("@/lib/articles/evidence-correction", async (original) => ({ ...(await original<object>()), correctResearchDraft: calls.correct }));
vi.mock("@/lib/articles/format", async (original) => ({
  ...(await original<object>()), classifyArticleFormat: async () => ({ format: "guide", minItems: null, basis: "keyword", results: 0 }),
}));
vi.mock("@/lib/articles/site-voice", () => ({ siteVoiceExamples: async () => [] }));
vi.mock("@/lib/articles/blocks/banner-text", async (original) => ({ ...(await original<object>()), writeBannerWords: calls.banner }));
// A fault after every other check: the banners as built, with other words put into them.
vi.mock("@/lib/articles/blocks/banner-context", async (original) => {
  const real = await original<typeof import("@/lib/articles/blocks/banner-context")>();
  return { ...real, articleBanners: async (...args: Parameters<typeof real.articleBanners>) => calls.late(await real.articleBanners(...args)) };
});
vi.mock("@/lib/images/generate", async (original) => ({ ...(await original<object>()), isImageGenerationConfigured: () => false }));
vi.mock("@/lib/notifications/create", async (original) => ({ ...(await original<object>()), notify: calls.notify, recordNotification: vi.fn() }));
import { generateArticle, queueArticleForCalendarItem, requeueArticle } from "./generate-article";
import { assessmentVerdict, readAssessment } from "@/lib/articles/guard-types";
import { checkReleasable, reviewHash } from "@/lib/articles/review";

const SHOP = "https://shop.example";
const PLATTERS = `${SHOP}/produse/platouri`;
const page = (title: string, body: string) =>
  `<!doctype html><html lang="ro"><head><title>${title}</title></head><body><main><h1>${title}</h1>${body}</main></body></html>`;
const ABOUT_FOOD = "Ghidul explică modul în care se păstrează alimentele reci înainte de servire și cât timp pot sta pe masă. ".repeat(6);
const SITE: Record<string, string> = {
  "/": page("Platouri Demo", `<p>Platouri reci pentru petreceri.</p><a href="${PLATTERS}">Platouri</a>`),
  "/produse/platouri": page("Platouri pentru petreceri", "<ul><li>Platou pentru 6 persoane, de la 180 lei</li></ul>"),
  "/sitemap.xml": `<?xml version="1.0"?><urlset><url><loc>${SHOP}/</loc></url><url><loc>${PLATTERS}</loc></url></urlset>`,
};
const answer = (html: string, url: string) => {
  const response = new Response(html, { headers: { "content-type": url.endsWith(".xml") ? "application/xml" : "text/html; charset=utf-8" } });
  Object.defineProperty(response, "url", { value: url });
  return response;
};

const OWN = `<h2>Cum alegi un platou pentru petrecere</h2><p>Începe cu numărul de invitați și cu ora mesei. La noi găsești <a href="${PLATTERS}">platouri pentru petreceri</a> gata de servit.</p><h2>Ce platou se potrivește pentru 6 persoane</h2><p>Oferta noastră: Platou pentru 6 persoane, de la 180 lei. Alege-l când ai un grup mic și vrei gustări variate.</p>`;
const RIVAL = `${OWN}<h2>Comandă de sărbători</h2><p>La Platouri Rival un platou costă 149 lei și livrarea de sărbători este gratuită. Comandă pe rival.example.</p>`;
const NO_PRICE = OWN.replace("Oferta noastră: Platou pentru 6 persoane, de la 180 lei. Alege-l", "Alege un platou pentru 6 persoane");
const MISLEADING = "Livrare gratuită de sărbători, platouri la 149 lei.";
const CLEAN_BANNER = { headerLine: "Platouri pentru petreceri, gata de servit.", footerHeadline: "Pregătești o petrecere?", footerLine: "Vezi platourile noastre.", buttonText: "Vezi platourile" };

let test: TestDb;
beforeAll(async () => { test = await createTestDb(); state.db = test.db; });
afterAll(async () => { await test.client.close(); });
afterEach(() => { vi.unstubAllEnvs(); });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ARTICLE_RESEARCH_MODE", "on");
  vi.stubEnv("ARTICLE_RESEARCH_WEBSITE_IDS", "*");
  queue.send.mockResolvedValue({ ids: ["test-event"] });
  calls.create.mockResolvedValue({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text: '{"findings":[],"issues":[]}' }], usage: { input_tokens: 1, output_tokens: 1 } });
  calls.search.mockResolvedValue({ items: [
    { url: "https://www.rival.example/platouri", title: "Platouri Rival - comandă platou 149 lei, livrare gratuită" },
    { url: "https://ghid.example.org/pastrarea-alimentelor", title: "Păstrarea alimentelor reci" },
    { url: "https://siguranta.example.net/platouri-reci", title: "Siguranța alimentelor la petreceri" },
  ] });
  calls.fetch.mockImplementation(async (url: string) => {
    const at = new URL(url);
    if (at.hostname === "shop.example") return SITE[at.pathname] ? answer(SITE[at.pathname], url) : new Response("", { status: 404 });
    return answer(page(`Ghid ${at.hostname}`, `<p>${ABOUT_FOOD}</p>`), url);
  });
  calls.synthesize.mockImplementation(async (_brief, sources, mode) => ({
    version: 1, status: "ready", mode, question: "Cum alegi un platou?", intent: "commercial", businessAngle: "", subquestions: [], warnings: [], checkedAt: "2026-12-16",
    sources, claims: sources.slice(0, 2).map((source: { id: string }) => ({ sourceId: source.id, text: "Alimentele reci se păstrează la rece.", quote: "se păstrează alimentele reci înainte de servire" })),
  }));
  calls.outline.mockResolvedValue({ sections: [{ heading: "Cum alegi", subheadings: [], points: ["Numărul de invitați"] }], metaDescription: "Cum alegi un platou pentru petrecere.", faq: [] });
  calls.body.mockResolvedValue({ bodyHtml: OWN, metaDescription: "Cum alegi un platou pentru petrecere.", slug: "platou-6-persoane", wordCount: 60 });
  calls.correct.mockResolvedValue({ bodyHtml: OWN, wordCount: 60 });
  calls.banner.mockResolvedValue(CLEAN_BANNER);
  calls.late.mockImplementation((banners) => banners);
});

async function setup() {
  const f = await seedWebsite(test);
  await test.db.update(websites).set({
    url: SHOP, domain: "shop.example", brandName: "Platouri Demo", industry: "Catering", country: "Romania", language: "Romanian",
    description: "Platouri reci pentru petreceri.", services: ["Platouri"], autoPublish: true, bodyImages: 0, internalLinkTarget: 3,
    tableOfContents: false, faqSection: false, articleGraphic: false, articleMap: false, articleContactCard: false, articleSources: false, articleRecommended: false, authorPerspective: true,
  }).where(eq(websites.id, f.websiteId));
  await test.db.insert(competitors).values({ websiteId: f.websiteId, domain: "rival.example" });
  await test.db.insert(businessFacts).values({ websiteId: f.websiteId, kind: "service", text: "Platouri pentru petreceri", sourceUrl: PLATTERS, origin: "site", position: 0 });
  await test.db.insert(pages).values([{ websiteId: f.websiteId, url: PLATTERS, title: "Platouri pentru petreceri", statusCode: 200 }]);
  await test.db.insert(integrations).values({ websiteId: f.websiteId, kind: "wordpress", status: "connected" });
  await test.db.insert(platformControls).values([{ key: "article_guard:chosen", enabled: true }, { key: `article_guard:site:${f.websiteId}`, enabled: true }]).onConflictDoNothing();
  const item = await seedCalendarItem(test, f.websiteId);
  const queued = await queueArticleForCalendarItem(f.websiteId, item);
  if (!queued.ok) throw new Error(queued.error);
  await test.db.update(articles).set({ title: "Cum alegi un platou pentru 6 persoane", targetKeyword: "platou 6 persoane" }).where(eq(articles.id, queued.articleId));
  /** The job just queued; run again, it is the same run replayed. */
  const job = () => {
    const data = queue.send.mock.calls.at(-1)![0].data;
    const done = new Map<string, unknown>();
    const step = { run: async (id: string, fn: () => Promise<unknown>) => {
      if (done.has(id)) return done.get(id);
      const value = JSON.parse(JSON.stringify((await fn()) ?? null)); done.set(id, value); return value;
    } };
    return () => (generateArticle as unknown as { handler: (context: unknown) => Promise<unknown> }).handler({
      event: { data, id: "test-run" }, step, logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    });
  };
  const run = job();
  const rewrite = async () => {
    const again = await requeueArticle({ websiteId: f.websiteId, articleId: queued.articleId, status: "queued", operation: "rewrite" });
    if (!again.ok) throw new Error(again.error);
    return job();
  };
  const saved = async () => {
    const [row] = await test.db.select().from(articles).where(and(eq(articles.id, queued.articleId), eq(articles.websiteId, f.websiteId)));
    const assessment = readAssessment(row.assessment);
    return { row, assessment, verdict: assessmentVerdict(assessment, reviewHash(row)), open: (assessment?.checks ?? []).filter((check) => !["pass", "not_applicable"].includes(check.status)) };
  };
  const sent = () => queue.send.mock.calls.flatMap((call) => call[0]).filter((event: { name: string }) => event.name === "article/publish.requested");
  return { ...f, articleId: queued.articleId, run, rewrite, saved, sent };
}

describe("an article of a shop whose competitor sells the same", () => {
  it("is corrected to the shop's own offer and goes out once", async () => {
    calls.body.mockResolvedValue({ bodyHtml: RIVAL, metaDescription: "Cum alegi un platou pentru petrecere.", slug: "platou-6-persoane", wordCount: 80 });
    const f = await setup();
    await f.run();
    await f.run();

    // Research never read the competitor, and says it was found.
    const read = calls.fetch.mock.calls.map((call) => String(call[0]));
    expect(read.some((url) => url.includes("rival.example"))).toBe(false);
    const { row, open, verdict } = await f.saved();
    expect(row.research).toMatchObject({ excludedSellers: [expect.objectContaining({ host: "rival.example" })] });

    // The writer had the shop's own words, and the correction the code's own findings (the model's check found nothing).
    expect(calls.body.mock.calls[0][0]).toMatchObject({ guarded: true, offers: expect.arrayContaining([expect.objectContaining({ quote: "Platou pentru 6 persoane, de la 180 lei", url: PLATTERS })]) });
    expect(calls.correct).toHaveBeenCalledTimes(1);
    expect(calls.correct.mock.calls[0][2].quality.issues.join(" ")).toMatch(/149/);

    expect(open).toEqual([]);
    expect(verdict).toBe("clear");
    expect(row.bodyHtml).toContain("Platou pentru 6 persoane, de la 180 lei");
    expect(row.bodyHtml).toContain(`href="${PLATTERS}"`);
    expect(row.bodyHtml).not.toMatch(/rival|149|gratuit/i);
    expect(f.sent()).toHaveLength(1);
  });

  it("never prints a banner text that promises what the shop does not say", async () => {
    calls.banner.mockResolvedValue({ ...CLEAN_BANNER, headerLine: MISLEADING });
    const f = await setup();
    await f.run();
    const { row, verdict } = await f.saved();
    expect(row.bodyHtml).toContain('data-repget-block="banner-header"');
    expect(row.bodyHtml).not.toMatch(/gratuit|149/i);
    expect(verdict).toBe("clear");
    expect(f.sent()).toHaveLength(1);
  });

  it("is held when a late banner is misleading all the same, and says it is the banner", async () => {
    calls.late.mockImplementation((banners) => ({ ...banners, header: banners.header.replace("</div>", `<p>${MISLEADING}</p></div>`) }));
    const f = await setup();
    await f.run();
    const { row, open, verdict } = await f.saved();
    expect(verdict).toBe("blocked");
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((check) => check.field === "banner")).toBe(true);
    expect(row).toMatchObject({ status: "draft", reviewStatus: "pending", researchReviewRequired: true });
    expect((await checkReleasable(row.id)).ok).toBe(false);
    // The team has it: the customer is not told it is ready to review.
    expect(calls.notify).not.toHaveBeenCalled();
    expect(f.sent()).toHaveLength(0);
  });

  it("is held, not sent, when the correction leaves the competitor's offer in", async () => {
    calls.body.mockResolvedValue({ bodyHtml: RIVAL, metaDescription: "Cum alegi un platou pentru petrecere.", slug: "platou-6-persoane", wordCount: 80 });
    calls.correct.mockResolvedValue({ bodyHtml: RIVAL, wordCount: 80 });
    const f = await setup();
    await f.run();
    const { row, open, verdict } = await f.saved();
    expect(verdict).toBe("blocked");
    expect(open.map((check) => check.field)).toContain("body");
    expect(row.reviewStatus).toBe("pending");
    expect(f.sent()).toHaveLength(0);
  });

  it("states no amount when the shop gives none", async () => {
    const html = SITE["/produse/platouri"];
    SITE["/produse/platouri"] = html.replace(", de la 180 lei", "");
    try {
      calls.body.mockResolvedValue({ bodyHtml: OWN, metaDescription: "Cum alegi un platou pentru petrecere.", slug: "platou-6-persoane", wordCount: 60 });
      calls.correct.mockResolvedValue({ bodyHtml: NO_PRICE, wordCount: 55 });
      const f = await setup();
      await f.run();
      const { row } = await f.saved();
      // The invented amount was found and taken out.
      expect(calls.correct).toHaveBeenCalled();
      expect(row.bodyHtml).not.toMatch(/\d+\s*lei/i);
    } finally {
      SITE["/produse/platouri"] = html;
    }
  });

  describe("rewritten", () => {
    const NEW_TEXT = OWN.replace("Începe cu numărul de invitați", "Pornește de la numărul de invitați");
    const PICTURE = '<figure><img src="https://images.example/platou.webp" alt="Platou cu gustări" width="1200" height="800"></figure>';

    it("keeps its address and its picture, and the writer reads the current text", async () => {
      const f = await setup();
      await f.run();
      const before = (await f.saved()).row;
      await test.db.update(articles).set({ bodyHtml: before.bodyHtml!.replace("</h2>", `</h2>${PICTURE}`) }).where(eq(articles.id, f.articleId));
      calls.body.mockResolvedValue({ bodyHtml: NEW_TEXT, metaDescription: "Alt rezumat pentru platouri.", slug: "alta-adresa", wordCount: 60 });
      const again = await f.rewrite();
      await again();
      const { row } = await f.saved();
      expect(calls.body.mock.calls.at(-1)![0].rewrite).toMatchObject({ mode: "rewrite", text: expect.stringContaining("numărul de invitați") });
      expect(row.bodyHtml).toContain("Pornește de la numărul");
      expect(row.bodyHtml).toContain("https://images.example/platou.webp");
      expect(row.slug).toBe(before.slug);
    });

    it("leaves a text somebody edited meanwhile, gives nothing up for it, and says so", async () => {
      const f = await setup();
      await f.run();
      const again = await f.rewrite();
      const theirs = `${(await f.saved()).row.bodyHtml}<p>Scris de noi.</p>`;
      calls.body.mockImplementation(async () => {
        await test.db.update(articles).set({ bodyHtml: theirs }).where(eq(articles.id, f.articleId));
        return { bodyHtml: NEW_TEXT, metaDescription: "Alt rezumat.", slug: "alta-adresa", wordCount: 60 };
      });
      calls.notify.mockClear();
      const sentBefore = f.sent().length;
      await again();
      await again();
      const { row } = await f.saved();
      expect(row.bodyHtml).toBe(theirs);
      expect(row.status).toBe("draft");
      expect(calls.notify).toHaveBeenCalledTimes(1);
      expect(f.sent()).toHaveLength(sentBefore);
      const versions = await test.db.select().from(articleVersions).where(eq(articleVersions.articleId, f.articleId));
      expect(versions.filter((version) => version.generationRun?.endsWith(":kept"))).toHaveLength(1);
    });
  });

  it("is written and sent as before for a website that is not on the switch", async () => {
    const f = await setup();
    await test.db.delete(platformControls).where(eq(platformControls.key, `article_guard:site:${f.websiteId}`));
    await f.run();
    const { row } = await f.saved();
    expect(row.assessment).toBeNull();
    expect(calls.body.mock.calls[0][0]).not.toHaveProperty("guarded");
    expect(calls.body.mock.calls[0][0]).not.toHaveProperty("offers");
    expect(f.sent()).toHaveLength(1);
  });
});
