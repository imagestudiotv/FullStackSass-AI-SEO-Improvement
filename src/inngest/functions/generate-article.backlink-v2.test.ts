import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, backlinkRequests, placements } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedCalendarItem, seedWebsite } from "@/test/fixtures";

/**
 * The article job with a partner link waiting on the website (Backlink
 * Exchange) and the model leaving it out: backlink matching v2 places it
 * (lib/backlinks/v2/exchange.ts placeAutomaticLinkV2, mocked here - its own
 * rules are tested in lib/backlinks/v2/v2-db.test.ts). Every paid provider is
 * mocked: nothing leaves the process.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
// The format is read by a model call (lib/articles/format.ts): none here, a plain guide.
// The banners' words (lib/articles/blocks/banner-text.ts): never the model in a test; the banners use their fallbacks.
vi.mock("@/lib/articles/blocks/banner-text", async (original) => ({ ...(await original<object>()), writeBannerWords: vi.fn(async () => null) }));
vi.mock("@/lib/articles/format", async (original) => ({
  ...(await original<object>()),
  classifyArticleFormat: async () => ({ format: "guide", minItems: null, basis: "keyword", results: 0 }),
}));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
const inngestMock = vi.hoisted(() => ({
  send: vi.fn(),
  createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })),
}));
vi.mock("@/inngest/client", () => ({ inngest: inngestMock }));
const providers = vi.hoisted(() => ({
  generateOutline: vi.fn(),
  generateBody: vi.fn(),
  sanitizeHtml: (html: string) => html,
  countWords: () => 0,
}));
vi.mock("@/lib/articles/generate", () => providers);
vi.mock("@/lib/images/generate", () => ({ isImageGenerationConfigured: () => false, generateArticleImage: vi.fn() }));
const v2 = vi.hoisted(() => ({ placeAutomaticLinkV2: vi.fn() }));
vi.mock("@/lib/backlinks/v2/exchange", () => v2);
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
/*
  No network: the link checks (lib/articles/internal-links.ts, site-pages.ts)
  would otherwise look the seeded, unresolvable site up over real DNS - about
  8 s a request on a slow resolver, which ran these tests into their 30 s
  timeout. Pictures are what this file tests; the site simply does not answer.
*/
vi.mock("@/lib/websites/fetch-page", () => ({
  fetchPage: vi.fn(async () => {
    throw new Error("ETIMEDOUT");
  }),
}));

import { generateArticle, queueArticleForCalendarItem } from "./generate-article";

type Fn = { handler: (ctx: unknown) => Promise<unknown> };
const job = generateArticle as unknown as Fn;
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

function memoisedStep() {
  const done = new Map<string, unknown>();
  const ran: string[] = [];
  return {
    ran,
    run: async (id: string, fn: () => unknown) => {
      if (done.has(id)) return done.get(id);
      ran.push(id);
      const result = await fn();
      done.set(id, result);
      return result;
    },
  };
}

const TARGET = "https://partner.test/teeth-whitening/?a=1&b=2";
const BODY = "<h2>Planning</h2><p>Weddings take planning.</p><h2>On the day</h2><p>Many couples book professional teeth whitening before the day.</p>";

beforeEach(async () => {
  await test.client.exec("delete from job_outbox");
  inngestMock.send.mockReset();
  inngestMock.send.mockResolvedValue({ ids: ["evt"] });
  providers.generateOutline.mockReset().mockResolvedValue({ sections: [{ heading: "A", subheadings: [], points: [] }], metaDescription: "m", faq: [] });
  // The model leaves the partner link out.
  providers.generateBody.mockReset().mockResolvedValue({ bodyHtml: BODY, metaDescription: "m", slug: "s", wordCount: 1500 });
  v2.placeAutomaticLinkV2.mockReset();
});

async function run() {
  const host = await seedWebsite(test, {});
  const partner = await seedWebsite(test, {});
  const [request] = await test.db.insert(backlinkRequests).values({ websiteId: partner.websiteId, targetUrl: TARGET }).returning();
  const [placement] = await test.db.insert(placements).values({ requestId: request.id, hostWebsiteId: host.websiteId, status: "pending" }).returning();
  const itemId = await seedCalendarItem(test, host.websiteId);
  const outcome = await queueArticleForCalendarItem(host.websiteId, itemId);
  if (!outcome.ok) throw new Error(outcome.error);
  const data = inngestMock.send.mock.calls.at(-1)![0].data;
  const step = memoisedStep();
  await job.handler({ event: { data }, step, logger });
  const [article] = await test.db.select().from(articles).where(eq(articles.id, outcome.articleId));
  const [link] = await test.db.select().from(placements).where(eq(placements.id, placement.id));
  return { article, link, placementId: placement.id, hostWebsiteId: host.websiteId, ran: step.ran };
}

describe("backlink matching v2 in the article job", () => {
  it("places the link the model left out: the saved article has it and the placement is drafted", async () => {
    v2.placeAutomaticLinkV2.mockImplementation(async (input: { html: string }) => ({
      html: input.html.replace("professional teeth whitening", '<a href="https://partner.test/teeth-whitening/?a=1&amp;b=2">professional teeth whitening</a>'),
      placed: { paragraphIndex: 1, anchor: "professional teeth whitening" },
    }));
    const { article, link, placementId, hostWebsiteId, ran } = await run();

    expect(ran).toContain("place-partner-link");
    expect(v2.placeAutomaticLinkV2).toHaveBeenCalledTimes(1);
    expect(v2.placeAutomaticLinkV2.mock.calls[0][0]).toMatchObject({ placementId, targetUrl: TARGET, hostWebsiteId });
    expect(v2.placeAutomaticLinkV2.mock.calls[0][0].html).toContain("Many couples book");
    expect(article.status).not.toBe("failed");
    // Stored links get the usual outside-link attributes (lib/articles/sanitize.ts); delivery applies the partner policy.
    expect(article.bodyHtml).toMatch(/<p>Many couples book <a href="https:\/\/partner\.test\/teeth-whitening\/\?a=1&amp;b=2"[^>]*>professional teeth whitening<\/a> before the day\.<\/p>/);
    // Escaped in the HTML, the address is still recognised: drafted, not left pending.
    expect(link.status).toBe("drafted");
    expect(link.articleId).toBe(article.id);
  });

  it("switched off (the placer changes nothing): the article is as written and the placement stays pending, as before", async () => {
    v2.placeAutomaticLinkV2.mockImplementation(async (input: { html: string }) => ({ html: input.html, placed: null }));
    const { article, link } = await run();

    expect(article.status).not.toBe("failed");
    expect(article.bodyHtml).not.toContain("partner.test");
    expect(link.status).toBe("pending");
    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ step: "save-article" }), "Backlink missing from the generated article - placement stays pending");
  });

  it("a placer that fails never fails the article: it is saved without the link and the placement stays pending", async () => {
    v2.placeAutomaticLinkV2.mockRejectedValue(new Error("profiles down"));
    const { article, link } = await run();

    expect(article.status).not.toBe("failed");
    expect(article.bodyHtml).toContain("Many couples book");
    expect(article.bodyHtml).not.toContain("partner.test");
    expect(link.status).toBe("pending");
    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ step: "place-partner-link", reason: "profiles down" }), "Partner link could not be placed - placement stays pending");
  });

  it("no partner link waiting: the step does not run", async () => {
    const { websiteId } = await seedWebsite(test, {});
    const itemId = await seedCalendarItem(test, websiteId);
    const outcome = await queueArticleForCalendarItem(websiteId, itemId);
    if (!outcome.ok) throw new Error(outcome.error);
    const step = memoisedStep();
    await job.handler({ event: { data: inngestMock.send.mock.calls.at(-1)![0].data }, step, logger });
    expect(step.ran).not.toContain("place-partner-link");
    expect(v2.placeAutomaticLinkV2).not.toHaveBeenCalled();
  });
});
