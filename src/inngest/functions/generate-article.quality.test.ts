import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { articles, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedCalendarItem, seedWebsite } from "@/test/fixtures";
import { readFormatCheck } from "@/lib/articles/format-record";

/*
  The quality switch inside the real job (quality plan, Step 3): the facts
  sheet and the site's voice reach the writer only for a website on the
  switch, and every article records its format check (migration 0101). Every
  model call is mocked; rows and steps are real.
*/
const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const queue = vi.hoisted(() => ({ send: vi.fn(), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) }));
vi.mock("@/inngest/client", () => ({ inngest: queue }));
const calls = vi.hoisted(() => ({ outline: vi.fn(), body: vi.fn(), classify: vi.fn(), check: vi.fn(), correct: vi.fn(), facts: vi.fn(), voice: vi.fn() }));
vi.mock("@/lib/articles/generate", () => ({ generateOutline: calls.outline, generateBody: calls.body, sanitizeHtml: (s: string) => s, countWords: () => 10 }));
vi.mock("@/lib/articles/format", async (original) => ({
  ...(await original<object>()),
  classifyArticleFormat: calls.classify, checkArticleFormat: calls.check, correctArticleFormat: calls.correct,
}));
vi.mock("@/lib/providers/dataforseo", async (original) => ({ ...(await original<object>()), isDataForSeoConfigured: () => false }));
vi.mock("@/lib/quality/facts", async (original) => ({ ...(await original<object>()), businessFactsFor: calls.facts }));
vi.mock("@/lib/articles/site-voice", () => ({ siteVoiceExamples: calls.voice }));
vi.mock("@/lib/images/generate", () => ({ isImageGenerationConfigured: () => false, generateArticleImage: vi.fn() }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
// The banners' one model call (lib/articles/blocks/banner-text.ts), mocked.
const banner = vi.hoisted(() => ({ words: vi.fn() }));
vi.mock("@/lib/articles/blocks/banner-text", async (original) => ({ ...(await original<object>()), writeBannerWords: banner.words }));
import { generateArticle, queueArticleForCalendarItem } from "./generate-article";

const HOW_TO = { format: "how_to", minItems: null, basis: "keyword", results: 0 };
const SHEET = {
  facts: [
    { kind: "years_in_business", text: "Filming weddings since 2009", sourceUrl: "https://studio.example/about", origin: "site" },
    { kind: "price", text: "Corporate video from €900", sourceUrl: "https://studio.example/prices", origin: "site" },
  ],
  market: null, competitors: [], updatedAt: null,
};
const VOICE = [{ url: "https://studio.example/blog/our-story", text: "We film weddings the way they feel." }];

let test: TestDb;
beforeAll(async () => { test = await createTestDb(); state.db = test.db; });
afterAll(async () => { await test.client.close(); });
afterEach(() => { vi.unstubAllEnvs(); });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ARTICLE_RESEARCH_MODE", "off");
  for (const task of ["OUTLINE", "BODY"]) vi.stubEnv(`ARTICLE_MODEL_${task}`, "");
  queue.send.mockResolvedValue({ ids: ["test-event"] });
  calls.classify.mockResolvedValue(HOW_TO);
  calls.outline.mockResolvedValue({ sections: [{ heading: "Steps", subheadings: [], points: ["Do it"] }], metaDescription: "Meta", faq: [] });
  calls.body.mockResolvedValue({ bodyHtml: "<h2>Steps</h2><p>We have been filming weddings since 2009.</p>", metaDescription: "Meta", slug: "test", wordCount: 10 });
  calls.check.mockResolvedValue({ delivers: true, items: null, problems: [] });
  calls.facts.mockResolvedValue(SHEET);
  calls.voice.mockResolvedValue(VOICE);
  banner.words.mockResolvedValue({ headerLine: "Wedding films across Lisbon.", footerHeadline: "Planning your wedding film?", footerLine: "Tell us about your day.", buttonText: "Visit the studio" });
});

async function setup() {
  const f = await seedWebsite(test);
  await test.db.update(websites).set({ autoPublish: false, bodyImages: 0, internalLinkTarget: 0 }).where(eq(websites.id, f.websiteId));
  const item = await seedCalendarItem(test, f.websiteId);
  const queued = await queueArticleForCalendarItem(f.websiteId, item);
  if (!queued.ok) throw new Error(queued.error);
  const data = queue.send.mock.calls.at(-1)![0].data;
  const done = new Map<string, unknown>();
  const step = { run: async (id: string, fn: () => Promise<unknown>) => {
    if (done.has(id)) return done.get(id);
    const value = JSON.parse(JSON.stringify((await fn()) ?? null)); done.set(id, value); return value;
  } };
  const run = () => (generateArticle as unknown as { handler: (context: unknown) => Promise<unknown> }).handler({
    event: { data, id: "test-run" }, step, logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  });
  const saved = async () => (await test.db.select().from(articles).where(eq(articles.id, queued.articleId)))[0];
  return { ...f, articleId: queued.articleId, run, saved };
}

describe("the article banners, on both paths", () => {
  it.each([["off", null], ["on", "*"]] as const)("go into every new article, the first included, with the switch %s", async (_name, ids) => {
    const f = await setup();
    if (ids) {
      vi.stubEnv("QUALITY_V2", "on");
      vi.stubEnv("QUALITY_V2_WEBSITE_IDS", ids);
    }
    await f.run();
    const body = (await f.saved()).bodyHtml ?? "";
    expect(body).toContain('data-repget-block="banner-header"');
    expect(body).toContain('data-repget-block="banner-footer"');
    expect(body).toContain("Wedding films across Lisbon.");
    expect(body.replace(/<[^>]+>/g, "")).toContain("Planning your wedding film?");
    // Never before the first paragraph.
    expect(body.indexOf("<p>")).toBeLessThan(body.indexOf("banner-header"));
    expect(banner.words).toHaveBeenCalledTimes(1);
    // Off the switch nothing new is read for them either.
    if (!ids) expect(calls.facts).not.toHaveBeenCalled();
  });

  it("are left out when switched off in Article Settings, with no model call", async () => {
    const f = await setup();
    await test.db.update(websites).set({ articleBanners: false }).where(eq(websites.id, f.websiteId));
    await f.run();
    expect((await f.saved()).bodyHtml).not.toContain("banner-");
    expect(banner.words).not.toHaveBeenCalled();
  });

  it("go in with their neutral words when their model call fails", async () => {
    banner.words.mockRejectedValue(new Error("overloaded"));
    const f = await setup();
    await f.run();
    const saved = await f.saved();
    expect(saved.status).toBe("draft");
    expect(saved.bodyHtml).toContain('data-repget-block="banner-footer"');
  });
});

describe("a website off the quality switch", () => {
  it("writes as before: no facts sheet, no site voice, nothing new on the brief", async () => {
    const f = await setup();
    await f.run();
    expect(calls.facts).not.toHaveBeenCalled();
    expect(calls.voice).not.toHaveBeenCalled();
    for (const writer of [calls.outline, calls.body]) {
      const brief = writer.mock.calls[0][0];
      expect(brief).not.toHaveProperty("qualityV2");
      expect(brief).not.toHaveProperty("siteFacts");
      expect(brief).not.toHaveProperty("styleExamples");
    }
  });

  it("still records the format plan and the verdict on the article, for Admin", async () => {
    calls.check.mockResolvedValueOnce({ delivers: false, items: null, problems: ["No numbered steps"] })
      .mockResolvedValueOnce({ delivers: false, items: null, problems: ["Still no numbered steps"] });
    calls.correct.mockResolvedValue({ bodyHtml: "<h2>Steps</h2><ol><li>One</li></ol><p>Text.</p>", wordCount: 4 });
    const f = await setup();
    await f.run();
    const record = readFormatCheck((await f.saved()).formatCheck);
    expect(record).toMatchObject({ plan: HOW_TO, verdict: "held", corrected: true, problems: ["Still no numbered steps"],
      firstCheck: { delivers: false, problems: ["No numbered steps"] } });
    expect(record).not.toHaveProperty("businessFacts");
    expect(record).not.toHaveProperty("writer");
  });
});

describe("a website on the quality switch", () => {
  it("gives the writer the facts that fit the topic and the site's voice, and records which facts the text states", async () => {
    const f = await setup();
    vi.stubEnv("QUALITY_V2", "on");
    vi.stubEnv("QUALITY_V2_WEBSITE_IDS", f.websiteId);
    await test.db.update(articles).set({ title: "Wedding films that last", targetKeyword: "wedding films" }).where(eq(articles.id, f.articleId));
    await f.run();
    expect(calls.facts).toHaveBeenCalledWith(f.websiteId);
    expect(calls.voice).toHaveBeenCalledWith(f.websiteId);
    const brief = calls.outline.mock.calls[0][0];
    expect(brief).toMatchObject({ qualityV2: true, styleExamples: VOICE });
    // The years fit every article; the corporate price does not fit a wedding article.
    expect(brief.siteFacts).toEqual([{ id: "F1", kind: "years_in_business", text: "Filming weddings since 2009", sourceUrl: "https://studio.example/about", origin: "site" }]);
    expect(calls.body.mock.calls[0][0]).toMatchObject({ qualityV2: true, siteFacts: brief.siteFacts });
    const record = readFormatCheck((await f.saved()).formatCheck);
    expect(record).toMatchObject({
      verdict: "delivers",
      businessFacts: { given: brief.siteFacts, mentioned: ["F1"] },
      writer: { qualityV2: true, outlineModel: "claude-opus-5-5", bodyModel: "claude-opus-5-5", styleExamples: ["https://studio.example/blog/our-story"] },
    });
  });

  it("writes without facts or examples when the sheet is empty and no post can be read", async () => {
    calls.facts.mockResolvedValue({ facts: [], market: null, competitors: [], updatedAt: null });
    calls.voice.mockResolvedValue([]);
    const f = await setup();
    vi.stubEnv("QUALITY_V2", "on");
    vi.stubEnv("QUALITY_V2_WEBSITE_IDS", "*");
    await f.run();
    const brief = calls.outline.mock.calls[0][0];
    expect(brief).toMatchObject({ qualityV2: true, siteFacts: [] });
    expect(brief).not.toHaveProperty("styleExamples");
    expect(readFormatCheck((await f.saved()).formatCheck)).toMatchObject({ businessFacts: { given: [], mentioned: [] } });
  });
});
