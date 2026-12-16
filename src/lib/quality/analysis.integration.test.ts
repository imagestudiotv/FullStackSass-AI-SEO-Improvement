import { and, eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { brandVoice, businessFacts, businessSheets, competitors, pipelineEvents, platformControls, usageEvents, websites } from "@/lib/db/schema";
import { CrawlError, type PageSnapshot } from "@/lib/websites/crawl";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/*
  The analysis job end to end against PGlite, with every provider faked: the
  site's pages, Claude, Gemini, DNS and the first plan. Proves that with the
  quality v2 switch OFF the job is today's, step for step and call for call,
  and what it stores with the switch ON.
*/

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/inngest/client", () => ({ inngest: { createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })), send: vi.fn() } }));

const fakes = vi.hoisted(() => ({
  fetchHomepage: vi.fn(),
  haiku: vi.fn(),
  opus: vi.fn(),
  keepLiveDomains: vi.fn(async (domains: string[]) => ({ live: domains, dropped: [] })),
  planFirstIfDue: vi.fn(async () => "queued"),
  findLinkTargets: vi.fn(async () => ({ ok: false, error: "none" })),
  discoverSitePages: vi.fn(async () => ({ listed: 0, navigation: 0, checked: 0, verified: 0 })),
  fetch: vi.fn(),
}));
vi.mock("@/lib/websites/crawl", async (importOriginal) => ({ ...(await importOriginal<object>()), fetchHomepage: fakes.fetchHomepage }));
// The public addresses asked after a refusal (lib/websites/public-read.ts): no network here either.
vi.mock("@/lib/websites/fetch-page", () => ({ fetchPage: vi.fn(async () => Promise.reject(new Error("no network in tests"))) }));
vi.mock("@/lib/ai/client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isAiConfigured: () => true,
  anthropic: { messages: { create: fakes.haiku }, beta: { messages: { create: fakes.opus } } },
}));
vi.mock("@/lib/websites/verify-domain", () => ({ keepLiveDomains: fakes.keepLiveDomains }));
vi.mock("@/lib/keywords/first-plan", () => ({ planFirstIfDue: fakes.planFirstIfDue }));
vi.mock("@/lib/backlinks/sitemap", () => ({ findLinkTargets: fakes.findLinkTargets }));
// The pages discovery for internal links (lib/articles/site-pages.ts, its own tests): no network here.
vi.mock("@/lib/articles/site-pages", () => ({ discoverSitePages: fakes.discoverSitePages }));

import { analyzeWebsite } from "@/inngest/functions/analyze-website";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const HOME = "https://studio.example/";

function snapshot(url: string, text: string, internalUrls: string[] = []): PageSnapshot {
  return {
    finalUrl: url, statusCode: 200, title: "Studio Esempio", metaDescription: null, ogSiteName: null, lang: "it", h1: null, headings: [],
    text, internalLinks: [], externalHosts: [], wordCount: 50, internalUrls, images: [], canonical: null, h1Count: 1, noindex: false,
    htmlBytes: 1000, faviconUrl: null, ogImageUrl: null, platformSignals: [],
  };
}

const PAGES: Record<string, PageSnapshot> = {
  [HOME]: snapshot(HOME, "Video e foto per matrimoni a Milano. Dal 2009 raccontiamo storie d'amore.", [
    "https://studio.example/chi-siamo",
    "https://studio.example/prezzi",
    "https://studio.example/contatti",
  ]),
  "https://studio.example/chi-siamo": snapshot("https://studio.example/chi-siamo", "Siamo un team di tre videomaker con base a Milano, attivi dal 2009."),
  "https://studio.example/prezzi": snapshot("https://studio.example/prezzi", "Pacchetto Base: 1.900 euro con riprese di 8 ore e un film di 10 minuti."),
  "https://studio.example/contatti": snapshot("https://studio.example/contatti", "Via Roma 1, 20100 Milano. Su appuntamento dal lunedi al sabato."),
};

const HAIKU_PROFILE = {
  brandName: "Studio Esempio", industry: "wedding videography", country: "Italy", language: "Italian", description: "Wedding films.",
  targetAudience: "Couples", services: ["Wedding films"], competitors: ["guessed-rival.example"],
};

const OPUS_PROFILE = {
  ...HAIKU_PROFILE,
  industry: "wedding videography studio",
  market: { area: "Milan", servesWidely: false },
  facts: [
    { kind: "price", text: "Pacchetto Base a 1.900 euro", sourceUrl: "https://studio.example/prezzi", quote: "Pacchetto Base: 1.900 euro" },
    { kind: "team", text: "Un team di tre videomaker", sourceUrl: "https://studio.example/chi-siamo", quote: "un team di tre videomaker" },
    { kind: "award", text: "Premio Miglior Studio 2024", sourceUrl: "https://studio.example/", quote: "Miglior Studio 2024" },
  ],
  tone: "Caldo e personale",
  usps: [{ text: "Film di 10 minuti", sourceUrl: "https://studio.example/prezzi", quote: "un film di 10 minuti" }],
};

const textReply = (body: unknown, model: string) => ({ model, stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 300 }, content: [{ type: "text", text: JSON.stringify(body) }] });

const GEMINI = {
  modelVersion: "gemini-flash-test",
  candidates: [
    {
      content: {
        parts: [
          {
            text: JSON.stringify({
              listing: { name: "Studio Esempio", mapsUrl: "https://maps.google.com/?cid=1", rating: 4.9, reviewCount: 88, address: "Via Roma 1, Milano" },
              city: "Milano",
              competitors: [{ name: "Rivale Locale", url: "https://rivale-locale.example" }],
            }),
          },
        ],
      },
      groundingMetadata: { webSearchQueries: ["studio esempio milano"], groundingChunks: [{ web: { uri: "https://maps.google.com/x" } }] },
    },
  ],
  usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 200 },
};

/** Runs the job like Inngest does: each step once, its result through JSON. */
async function runAnalysis(websiteId: string, organizationId: string) {
  const steps: string[] = [];
  const step = {
    run: async (name: string, fn: () => Promise<unknown>) => {
      steps.push(name);
      const value = await fn();
      return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    },
  };
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const job = analyzeWebsite as unknown as { handler: (ctx: unknown) => Promise<{ status: string }> };
  const result = await job.handler({ event: { data: { websiteId, organizationId } }, step, logger });
  return { steps, result };
}

const TODAY_STEPS = ["load-website", "fetch-homepage", "record-page", "extract-profile", "save-profile", "discover-link-pages", "network-profile", "start-first-plan"];

beforeEach(() => {
  for (const fake of Object.values(fakes)) fake.mockClear();
  fakes.fetchHomepage.mockImplementation(async (url: string) => {
    // The seeded website's own address redirects to the studio's homepage.
    const page = url.includes(".example") && !url.includes("studio.example") ? PAGES[HOME] : PAGES[url];
    if (!page) throw new Error(`no page ${url}`);
    return page;
  });
  fakes.haiku.mockResolvedValue(textReply(HAIKU_PROFILE, "claude-haiku-4-5"));
  fakes.opus.mockResolvedValue(textReply(OPUS_PROFILE, "claude-opus-5-5"));
  fakes.fetch.mockImplementation(async () => new Response(JSON.stringify(GEMINI), { status: 200 }));
  vi.stubGlobal("fetch", fakes.fetch);
  // A Google key is set in every test: the off switch must keep Gemini silent even so.
  vi.stubEnv("GOOGLE_AI_API_KEY", "test-key-not-real");
  vi.stubEnv("QUALITY_V2", "");
  vi.stubEnv("QUALITY_V2_WEBSITE_IDS", "");
  vi.stubEnv("QUALITY_V2_QUESTIONS", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const switchOn = (websiteId: string) => {
  vi.stubEnv("QUALITY_V2", "on");
  vi.stubEnv("QUALITY_V2_WEBSITE_IDS", websiteId);
};

async function stored(websiteId: string) {
  const [site] = await test.db.select().from(websites).where(eq(websites.id, websiteId));
  return {
    site,
    facts: await test.db.select().from(businessFacts).where(eq(businessFacts.websiteId, websiteId)),
    sheet: (await test.db.select().from(businessSheets).where(eq(businessSheets.websiteId, websiteId)))[0],
    voice: (await test.db.select().from(brandVoice).where(eq(brandVoice.websiteId, websiteId)))[0],
    competitors: await test.db.select({ domain: competitors.domain, source: competitors.source }).from(competitors).where(eq(competitors.websiteId, websiteId)),
    usage: await test.db.select({ model: usageEvents.model, provider: usageEvents.provider }).from(usageEvents).where(and(eq(usageEvents.websiteId, websiteId), eq(usageEvents.kind, "llm"))),
  };
}

describe("analyze-website with quality v2 OFF", () => {
  it("is not failed by the pages discovery for internal links, whatever it does", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    fakes.discoverSitePages.mockRejectedValueOnce(new Error("simulated discovery failure"));
    const { steps, result } = await runAnalysis(websiteId, orgId);
    expect(result.status).toBe("ready");
    expect(steps).toEqual(TODAY_STEPS);
    expect(fakes.planFirstIfDue).toHaveBeenCalledWith(websiteId);
    expect((await stored(websiteId)).site.status).toBe("ready");
  });

  it("is today's analysis, step for step and call for call", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    // Another website is on v2: the switch is per website.
    vi.stubEnv("QUALITY_V2", "on");
    vi.stubEnv("QUALITY_V2_WEBSITE_IDS", "00000000-0000-4000-8000-000000000000");
    vi.stubEnv("QUALITY_V2_QUESTIONS", "on");

    const { steps, result } = await runAnalysis(websiteId, orgId);

    expect(result.status).toBe("ready");
    expect(steps).toEqual(TODAY_STEPS);
    // One page, the homepage; one model call, the extraction (Opus 5.5 since 2026-12-01, once Haiku); no site profile, no Gemini, no sitemap.
    expect(fakes.fetchHomepage).toHaveBeenCalledTimes(1);
    expect(fakes.haiku).toHaveBeenCalledTimes(1);
    expect(fakes.haiku.mock.calls[0][0].model).toBe("claude-opus-5-5");
    expect(fakes.opus).not.toHaveBeenCalled();
    expect(fakes.fetch).not.toHaveBeenCalled();
    expect(fakes.findLinkTargets).not.toHaveBeenCalled();
    expect(fakes.keepLiveDomains).toHaveBeenCalledWith(["guessed-rival.example"]);
    expect(fakes.planFirstIfDue).toHaveBeenCalledWith(websiteId);
    // The pages for internal links are discovered before the first plan starts the first article.
    expect(fakes.discoverSitePages).toHaveBeenCalledTimes(1);
    expect(fakes.discoverSitePages.mock.invocationCallOrder[0]).toBeLessThan(fakes.planFirstIfDue.mock.invocationCallOrder[0]);

    const after = await stored(websiteId);
    expect(after.site.industry).toBe("wedding videography");
    expect(after.competitors).toEqual([{ domain: "guessed-rival.example", source: "ai_suggested" }]);
    expect(after.facts).toEqual([]);
    expect(after.sheet).toBeUndefined();
    expect(after.voice).toBeUndefined();
    expect(after.usage).toEqual([{ model: "claude-opus-5-5", provider: "anthropic" }]);
  });
});

describe("analyze-website with quality v2 ON", () => {
  it("reads the key pages with Opus, stores the facts sheet with sources, Google's competitors and the voice where empty", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    switchOn(websiteId);
    // An earlier guess, and a tone the customer typed: the guess goes, the tone stays.
    await test.db.insert(competitors).values({ websiteId, domain: "old-guess.example", source: "ai_suggested" });
    await test.db.insert(brandVoice).values({ websiteId, tone: "Formale" });

    const { steps, result } = await runAnalysis(websiteId, orgId);

    expect(result.status).toBe("ready");
    expect(steps).toEqual(["load-website", "fetch-homepage", "record-page", "read-key-pages", "extract-site-profile", "google-view", "save-profile", "save-business-sheet", "discover-link-pages", "network-profile", "start-first-plan"]);
    // The homepage once, then each key page once.
    expect(fakes.fetchHomepage.mock.calls.slice(1).map((c) => c[0]).sort()).toEqual(Object.keys(PAGES).filter((u) => u !== HOME).sort());
    expect(fakes.haiku).not.toHaveBeenCalled();
    expect(fakes.opus.mock.calls[0][0].model).toBe("claude-opus-5-5");
    expect(fakes.fetch).toHaveBeenCalledTimes(1);

    const after = await stored(websiteId);
    expect(after.site.industry).toBe("wedding videography studio");
    // The invented award is not on any page: dropped.
    expect(after.facts.map((f) => [f.kind, f.text, f.sourceUrl, f.origin])).toEqual([
      ["price", "Pacchetto Base a 1.900 euro", "https://studio.example/prezzi", "site"],
      ["team", "Un team di tre videomaker", "https://studio.example/chi-siamo", "site"],
    ]);
    expect(after.sheet.market).toEqual({ country: "Italy", area: "Milan", language: "Italian", servesWidely: false });
    expect(after.sheet.competitors).toEqual([{ name: "Rivale Locale", url: "https://rivale-locale.example/" }]);
    expect((after.sheet.google as { listing: { rating: number } }).listing.rating).toBe(4.9);
    expect(after.sheet.pagesRead).toEqual([HOME, "https://studio.example/chi-siamo", "https://studio.example/prezzi", "https://studio.example/contatti"]);
    expect(after.sheet.questionsStatus).toBeNull();
    expect(after.competitors).toEqual([{ domain: "rivale-locale.example", source: "google_local" }]);
    expect(after.voice.tone).toBe("Formale");
    expect(after.voice.usps).toEqual(["Film di 10 minuti"]);
    expect(after.voice.facts).toEqual(["Pacchetto Base a 1.900 euro", "Un team di tre videomaker"]);
    expect(after.voice.prefilled).toMatchObject({ usps: ["Film di 10 minuti"], facts: ["Pacchetto Base a 1.900 euro", "Un team di tre videomaker"] });
    expect((after.voice.prefilled as { tone?: string }).tone).toBeUndefined();
    expect(after.usage.map((u) => u.provider).sort()).toEqual(["anthropic", "google"]);
    expect(fakes.planFirstIfDue).toHaveBeenCalledWith(websiteId);
  });

  it("completes exactly as without Google's view when Gemini fails, keeping the site's own competitor guesses", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    switchOn(websiteId);
    fakes.fetch.mockRejectedValue(new Error("Gemini down"));

    const { result } = await runAnalysis(websiteId, orgId);

    expect(result.status).toBe("ready");
    const after = await stored(websiteId);
    expect(after.sheet.google).toBeNull();
    expect(after.sheet.competitors).toEqual([]);
    expect(after.competitors).toEqual([{ domain: "guessed-rival.example", source: "ai_suggested" }]);
    expect(after.facts).toHaveLength(2);
  });

  it("falls back to today's homepage extraction when Opus refuses", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    switchOn(websiteId);
    fakes.opus.mockResolvedValue({ stop_reason: "refusal", usage: {}, content: [] });

    const { result } = await runAnalysis(websiteId, orgId);

    expect(result.status).toBe("ready");
    expect(fakes.haiku).toHaveBeenCalledTimes(1);
    const after = await stored(websiteId);
    expect(after.site.industry).toBe("wedding videography");
    expect(after.facts).toEqual([]);
    expect(after.sheet.profileModel).toBe("claude-opus-5-5");
  });

  it("asks the two questions when the industry and market are still unknown and the questions are on", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    switchOn(websiteId);
    vi.stubEnv("QUALITY_V2_QUESTIONS", "on");
    vi.stubEnv("GOOGLE_AI_API_KEY", "");
    fakes.opus.mockResolvedValue(textReply({ ...OPUS_PROFILE, industry: null, country: null, market: { area: null, servesWidely: false } }, "claude-opus-5-5"));

    await runAnalysis(websiteId, orgId);

    const after = await stored(websiteId);
    expect(after.sheet.questionsStatus).toBe("asked");
    expect(after.sheet.questionsAskedAt).toBeInstanceOf(Date);
  });

  it("re-reading replaces the site's facts and keeps the customer's", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    switchOn(websiteId);
    await runAnalysis(websiteId, orgId);
    await test.db.insert(businessFacts).values({ websiteId, kind: "award", text: "Typed by the owner", origin: "customer", position: 99 });

    await runAnalysis(websiteId, orgId);

    const after = await stored(websiteId);
    expect(after.facts.filter((f) => f.origin === "site")).toHaveLength(2);
    expect(after.facts.filter((f) => f.origin === "customer").map((f) => f.text)).toEqual(["Typed by the owner"]);
  });
});

describe("what the analysis says about its reading, and whose settings win", () => {
  const typed = { industry: "party platters", country: "Romania", services: ["Platters for parties"] };
  const events = async (websiteId: string) =>
    (await test.db.select().from(pipelineEvents).where(eq(pipelineEvents.websiteId, websiteId))).map((event) => [event.code, event.detail] as const);

  it("records why a site was not read, and says 'failed' only when no other try is coming", async () => {
    for (const [status, reason, after] of [[503, "server_error", "crawling"], [403, "blocked", "failed"]] as const) {
      const { websiteId, orgId } = await seedWebsite(test);
      fakes.fetchHomepage.mockRejectedValue(new CrawlError("no", "http_error", status));
      await expect(runAnalysis(websiteId, orgId)).rejects.toThrow();
      expect((await stored(websiteId)).site.status).toBe(after);
      expect(await events(websiteId)).toEqual([["site_not_read", { reason, status }]]);
    }
  });

  it("keeps what the owner typed when the safer writer is on, and replaces it as before when it is off", async () => {
    for (const on of [false, true]) {
      const { websiteId, orgId } = await seedWebsite(test);
      await test.db.update(websites).set(typed).where(eq(websites.id, websiteId));
      if (on) await test.db.insert(platformControls).values([{ key: "article_guard:chosen", enabled: true }, { key: `article_guard:site:${websiteId}`, enabled: true }]);
      const { steps } = await runAnalysis(websiteId, orgId);
      expect(steps).toEqual(TODAY_STEPS);
      const { site } = await stored(websiteId);
      expect({ industry: site.industry, country: site.country, services: site.services }).toEqual(
        on ? typed : { industry: HAIKU_PROFILE.industry, country: HAIKU_PROFILE.country, services: HAIKU_PROFILE.services },
      );
      // What the owner left empty is still filled in.
      expect(site.description).toBe(HAIKU_PROFILE.description);
    }
  });
});
