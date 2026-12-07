import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, backlinkRequests, placements, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedCalendarItem, seedWebsite } from "@/test/fixtures";

/**
 * A Partner Network placement through the article job, and through a rewrite
 * of the article that carries it (docs/specs/article-links/issues/
 * 01-reproduce-placement-loss-in-link-fallback.md). Reproduction only: these
 * cases record what the job does today and change no production code.
 *
 * The job as Inngest runs it: admitted through queueArticleForCalendarItem or
 * requeueArticle, its handler run with a memoising step. The first article
 * takes a real pending placement at brief time and drafts it; the rewrite is a
 * real requeueArticle of that article.
 *
 * "Link checking fails" is made to happen the way it can in production: a
 * database query inside it errors. The cache of link verdicts is renamed away
 * for the add-internal-links step only, so linkGeneratedArticle throws from
 * verifyUrls and the step takes its fallback (stripUnverifiedLinks). A failed
 * fetch does not do it: verifyUrls turns every network failure into an
 * "unavailable" verdict and goes on (lib/articles/link-verify.ts).
 *
 * Every paid provider, the queue, notifications and the network are faked;
 * nothing leaves the process.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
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
  countWords: () => 10,
}));
vi.mock("@/lib/articles/generate", () => providers);
vi.mock("@/lib/images/generate", () => ({ isImageGenerationConfigured: () => false, generateArticleImage: vi.fn() }));
vi.mock("@/lib/notifications/create", async (original) => ({ ...(await original<object>()), notify: vi.fn(async () => true) }));
vi.mock("@/lib/email/lifecycle-triggers", () => ({ emailFirstArticleReady: vi.fn(async () => undefined) }));
vi.mock("@/lib/articles/team-notify", () => ({ emailTeamArticleHeld: vi.fn(async () => undefined) }));
vi.mock("@/lib/billing/end-free-trial", () => ({ endFreeTrialIfUsed: vi.fn(async () => "not_yet") }));
// No network: the seeded sites do not resolve (see generate-article.images.test.ts).
vi.mock("@/lib/websites/fetch-page", () => ({
  fetchPage: vi.fn(async () => {
    throw new Error("ETIMEDOUT");
  }),
}));

import { generateArticle, queueArticleForCalendarItem, requeueArticle } from "./generate-article";

type Fn = { handler: (ctx: unknown) => Promise<unknown> };
const job = generateArticle as unknown as Fn;
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

/** The partner's page the placement links to, and its link as the writer puts it in the text. */
const PARTNER = "https://partner.test/guide";
const PARTNER_LINK = `<a href="${PARTNER}">the partner's guide</a>`;
const OUTLINE = { sections: [{ heading: "A", subheadings: [], points: ["B"] }], metaDescription: "Meta", faq: [] };

/** A written body: one paragraph with the given links, and a link to the site's own page (so link checking has work to do). */
function written(domain: string, ...links: string[]) {
  const bodyHtml = `<h2>A</h2><p>Answer, with <a href="https://${domain}/services">our services</a>${links.map((link) => ` and ${link}`).join("")}.</p>`;
  return { bodyHtml, metaDescription: "Meta", slug: "a", wordCount: 10 };
}

beforeEach(async () => {
  vi.clearAllMocks();
  await test.client.exec("delete from job_outbox");
  inngestMock.send.mockReset();
  inngestMock.send.mockResolvedValue({ ids: ["evt"] });
  providers.generateOutline.mockReset().mockResolvedValue(OUTLINE);
  providers.generateBody.mockReset();
});

/**
 * One run of the job. `linkCheckingFails`: a query inside link checking errors,
 * for the add-internal-links step only (see the file's comment).
 */
async function runJob(data: unknown, options: { linkCheckingFails?: boolean } = {}) {
  const done = new Map<string, unknown>();
  const step = {
    run: async (id: string, fn: () => unknown) => {
      if (done.has(id)) return done.get(id);
      const failing = options.linkCheckingFails && id === "add-internal-links";
      if (failing) await test.client.exec("alter table provider_cache rename to provider_cache_offline");
      try {
        const result = await fn();
        done.set(id, result);
        return result;
      } finally {
        if (failing) await test.client.exec("alter table provider_cache_offline rename to provider_cache");
      }
    },
  };
  await job.handler({ event: { data }, step, logger });
}

function lastGenerateEvent() {
  const sent = inngestMock.send.mock.calls.filter(([event]) => event?.name === "article/generate.requested");
  return sent.at(-1)![0].data;
}

/** Whether anything the writer was asked for (outline or body) mentioned the URL. */
function writerWasToldOf(url: string) {
  return JSON.stringify([providers.generateOutline.mock.calls, providers.generateBody.mock.calls]).includes(url);
}

/** Whether the job took the fallback because link checking failed. */
function fellBack() {
  return logger.warn.mock.calls.some(([, message]) => String(message).startsWith("Link checking failed"));
}

/** A website on the Partner Network, with a placement waiting for its next article (the exchange is on by default). */
async function hostWithPendingPlacement() {
  const host = await seedWebsite(test, {});
  await test.db.update(websites).set({ bodyImages: 0, internalLinkTarget: 0 }).where(eq(websites.id, host.websiteId));
  const [site] = await test.db.select({ domain: websites.domain }).from(websites).where(eq(websites.id, host.websiteId));
  const requester = await seedWebsite(test, {});
  const [request] = await test.db
    .insert(backlinkRequests)
    .values({ websiteId: requester.websiteId, targetUrl: PARTNER, status: "matched", creditsReserved: 1 })
    .returning({ id: backlinkRequests.id });
  const [placement] = await test.db
    .insert(placements)
    .values({ requestId: request.id, hostWebsiteId: host.websiteId, status: "pending", credits: 1, anchor: "the partner's guide" })
    .returning({ id: placements.id });
  return { websiteId: host.websiteId, domain: site.domain, placementId: placement.id };
}

/** The host's first article, written with the placement's link in it. */
async function articleCarryingThePlacement(options: { linkCheckingFails?: boolean } = {}) {
  const host = await hostWithPendingPlacement();
  providers.generateBody.mockResolvedValue(written(host.domain, PARTNER_LINK));
  const outcome = await queueArticleForCalendarItem(host.websiteId, await seedCalendarItem(test, host.websiteId));
  if (!outcome.ok) throw new Error(outcome.error);
  await runJob(lastGenerateEvent(), options);
  return { ...host, articleId: outcome.articleId };
}

/** A real rewrite (requeueArticle) of that article, the writer answering with `body`. */
async function rewrite(
  article: { websiteId: string; articleId: string },
  body: ReturnType<typeof written>,
  options: { linkCheckingFails?: boolean } = {},
) {
  vi.clearAllMocks();
  providers.generateOutline.mockResolvedValue(OUTLINE);
  providers.generateBody.mockReset().mockResolvedValue(body);
  expect(await requeueArticle({ websiteId: article.websiteId, articleId: article.articleId, status: "queued" })).toEqual({
    ok: true,
    articleId: article.articleId,
  });
  await runJob(lastGenerateEvent(), options);
}

async function saved(articleId: string, placementId: string) {
  const [article] = await test.db.select({ status: articles.status, bodyHtml: articles.bodyHtml }).from(articles).where(eq(articles.id, articleId));
  const [placement] = await test.db
    .select({ status: placements.status, articleId: placements.articleId })
    .from(placements)
    .where(eq(placements.id, placementId));
  return { status: article.status, body: article.bodyHtml ?? "", placement };
}

describe("a Partner Network placement in the article job", () => {
  it.each([
    { checking: "works", linkCheckingFails: false },
    { checking: "fails", linkCheckingFails: true },
  ])("the first article is told the link and keeps it when link checking $checking; the placement is drafted on it", async ({ linkCheckingFails }) => {
    const article = await articleCarryingThePlacement({ linkCheckingFails });

    expect(fellBack()).toBe(linkCheckingFails);
    expect(writerWasToldOf(PARTNER)).toBe(true);
    const after = await saved(article.articleId, article.placementId);
    expect(after.status).toBe("draft");
    expect(after.body).toContain(`href="${PARTNER}"`);
    expect(after.placement).toEqual({ status: "drafted", articleId: article.articleId });
  });
});

describe("a rewrite of an article that carries a placement", () => {
  /*
    The ticket's case, its control: the rewrite's text still has the
    placement's link, and link checking works. linkGeneratedArticle keeps
    every placement recorded for the article (placementUrlsForArticle).
  */
  it("keeps the placement's link when the new text has it and link checking works", async () => {
    const article = await articleCarryingThePlacement();
    await rewrite(article, written(article.domain, PARTNER_LINK));

    expect(fellBack()).toBe(false);
    const after = await saved(article.articleId, article.placementId);
    expect(after.body).toContain(`href="${PARTNER}"`);
    expect(after.placement).toEqual({ status: "drafted", articleId: article.articleId });
  });

  /*
    REPRODUCED (ticket article-links 01, the suspected defect). The same
    rewrite with link checking failing: the fallback (stripUnverifiedLinks)
    keeps only the brief's backlink and the social links, not the article's
    recorded placements. A rewrite's brief has no backlink - it takes only a
    *pending* placement, and this one is drafted - so the link is unwrapped to
    plain text while the placement stays recorded as drafted on the article.

    Today's behaviour, asserted as it is. A fix makes this case fail: it should
    then expect the link kept, as the control above does.
  */
  it("DEFECT today: when link checking fails, the fallback turns the placement's link into plain text", async () => {
    const article = await articleCarryingThePlacement();
    await rewrite(article, written(article.domain, PARTNER_LINK), { linkCheckingFails: true });

    expect(fellBack()).toBe(true);
    // The failure is the one this case causes: the verdict cache's query.
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ step: "add-internal-links", reason: expect.stringContaining("provider_cache") }),
      expect.any(String),
    );
    const after = await saved(article.articleId, article.placementId);
    expect(after.status).toBe("draft");
    expect(after.body).not.toContain(PARTNER);
    expect(after.body).toContain("the partner's guide");
    expect(after.placement).toEqual({ status: "drafted", articleId: article.articleId });
  });

  /*
    FOUND WHILE REPRODUCING, wider than the ticket's suspicion. A rewrite is
    written from scratch, and nothing the writer is given names the article's
    recorded placements: build-brief takes only a pending placement. So the
    new text does not carry the link unless the writer happens to write it,
    and it is gone on either path - link checking working or not. The
    placement stays "drafted" on an article whose text no longer contains it.

    Today's behaviour, asserted as it is. What it should be (the rewrite told
    to keep the link, or the placement given up or sent back) is for the
    owner; the ticket records the question.
  */
  it.each([
    { checking: "works", linkCheckingFails: false },
    { checking: "fails", linkCheckingFails: true },
  ])("DEFECT today: a rewrite is not told about the placement, and its new text loses the link (link checking $checking)", async ({ linkCheckingFails }) => {
    const article = await articleCarryingThePlacement();
    // What a writer not told of the link writes: the same article, without it.
    await rewrite(article, written(article.domain), { linkCheckingFails });

    expect(fellBack()).toBe(linkCheckingFails);
    expect(writerWasToldOf(PARTNER)).toBe(false);
    const after = await saved(article.articleId, article.placementId);
    expect(after.status).toBe("draft");
    expect(after.body).not.toContain(PARTNER);
    expect(after.placement).toEqual({ status: "drafted", articleId: article.articleId });
  });
});
