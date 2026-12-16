import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, backlinkRequests, backlinkTargets, placements, websites } from "@/lib/db/schema";
import { linkTextFor } from "@/lib/articles/link-guard";
import { createTestDb, type TestDb } from "@/test/db";
import { seedCalendarItem, seedWebsite } from "@/test/fixtures";

/**
 * A Partner Network placement through the article job, and through a rewrite
 * of the article that carries it. A rewrite used to lose the link: its writer
 * was not told of it, and with link checking failing the fallback unwrapped
 * it. Now it is kept (lib/backlinks/rewrite-links.ts).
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

/** What a writer that ignores the link writes; `words` are the only words a link could go on. */
function writtenWithout(words: string) {
  return { bodyHtml: `<h2>A</h2><p>Answer with ${words}.</p>`, metaDescription: "Meta", slug: "a", wordCount: 10 };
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

  it("does not add a second link when the writer spelled the address with a slash at the end", async () => {
    const article = await articleCarryingThePlacement();
    await rewrite(article, written(article.domain, `<a href="${PARTNER}/">their guide</a>`, "the partner's guide"));
    const after = await saved(article.articleId, article.placementId);
    expect(after.body.split(PARTNER)).toHaveLength(2);
    expect(after.placement).toEqual({ status: "drafted", articleId: article.articleId });
  });

  it("keeps the placement's link when link checking fails", async () => {
    const article = await articleCarryingThePlacement();
    await rewrite(article, written(article.domain, PARTNER_LINK), { linkCheckingFails: true });

    expect(fellBack()).toBe(true);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ step: "add-internal-links", reason: expect.stringContaining("provider_cache") }),
      expect.any(String),
    );
    const after = await saved(article.articleId, article.placementId);
    expect(after.status).toBe("draft");
    expect(after.body).toContain(`href="${PARTNER}"`);
    expect(after.placement).toEqual({ status: "drafted", articleId: article.articleId });
  });

  it.each([
    { checking: "works", linkCheckingFails: false },
    { checking: "fails", linkCheckingFails: true },
  ])("asks the writer for the link, and puts it back on its words when the writer leaves it out (link checking $checking)", async ({ linkCheckingFails }) => {
    const article = await articleCarryingThePlacement();
    await rewrite(article, written(article.domain, "the partner's guide"), { linkCheckingFails });

    expect(fellBack()).toBe(linkCheckingFails);
    expect(writerWasToldOf(PARTNER)).toBe(true);
    const after = await saved(article.articleId, article.placementId);
    expect(after.status).toBe("draft");
    expect(linkTextFor(after.body, PARTNER)).toBe("the partner's guide");
    expect(after.placement).toEqual({ status: "drafted", articleId: article.articleId });
  });

  it("puts the link on other words that fit when its old ones are gone, and records them", async () => {
    const article = await articleCarryingThePlacement();
    const [row] = await test.db
      .select({ websiteId: backlinkRequests.websiteId })
      .from(placements)
      .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
      .where(eq(placements.id, article.placementId));
    await test.db.update(websites).set({ brandName: "Larkspur Tools" }).where(eq(websites.id, row.websiteId));
    await test.db.insert(backlinkTargets).values({ websiteId: row.websiteId, url: PARTNER, note: "Garden planning", priority: "high", position: 0 });
    await rewrite(article, writtenWithout("simple garden planning from Larkspur Tools"));
    const after = await saved(article.articleId, article.placementId);
    const words = linkTextFor(after.body, PARTNER);
    expect(words).toBeTruthy();
    expect(after.placement).toEqual({ status: "drafted", articleId: article.articleId });
    const [placement] = await test.db.select({ anchor: placements.anchor }).from(placements).where(eq(placements.id, article.placementId));
    expect(placement.anchor).toBe(words);
  });

  it("sends a link nothing can carry back to wait for the next article, which then carries it", async () => {
    const article = await articleCarryingThePlacement();
    await rewrite(article, writtenWithout("nothing"));
    const after = await saved(article.articleId, article.placementId);
    expect(after.body).not.toContain(PARTNER);
    expect(after.placement).toEqual({ status: "pending", articleId: null });

    providers.generateBody.mockResolvedValue(written(article.domain, PARTNER_LINK));
    const next = await queueArticleForCalendarItem(article.websiteId, await seedCalendarItem(test, article.websiteId));
    if (!next.ok) throw new Error(next.error);
    await runJob(lastGenerateEvent());
    expect((await saved(next.articleId, article.placementId)).placement).toEqual({ status: "drafted", articleId: next.articleId });
  });

  it.each(["published", "live"])("leaves a %s placement to the verifier when nothing can carry its link", async (status) => {
    const article = await articleCarryingThePlacement();
    await test.db.update(placements).set({ status, liveUrl: "https://host.test/a" }).where(eq(placements.id, article.placementId));
    await rewrite(article, writtenWithout("nothing"));
    expect((await saved(article.articleId, article.placementId)).placement).toEqual({ status, articleId: article.articleId });
  });

  it("keeps a live placement's link in the rewrite of a published article", async () => {
    const article = await articleCarryingThePlacement();
    await test.db.update(placements).set({ status: "live", liveUrl: "https://host.test/a" }).where(eq(placements.id, article.placementId));
    await rewrite(article, writtenWithout("more in the partner's guide"));
    const after = await saved(article.articleId, article.placementId);
    expect(linkTextFor(after.body, PARTNER)).toBe("the partner's guide");
    expect(after.placement).toEqual({ status: "live", articleId: article.articleId });
  });

  it("does not take back the link of an article already sent to the website, nor one the team placed", async () => {
    const sent = await articleCarryingThePlacement();
    await test.db.update(articles).set({ publishedUrl: "https://host.test/a" }).where(eq(articles.id, sent.articleId));
    await rewrite(sent, writtenWithout("nothing"));
    expect((await saved(sent.articleId, sent.placementId)).placement.status).toBe("drafted");

    const team = await articleCarryingThePlacement();
    await test.db.update(placements).set({ managed: true }).where(eq(placements.id, team.placementId));
    await rewrite(team, writtenWithout("nothing"));
    expect((await saved(team.articleId, team.placementId)).placement.status).toBe("drafted");
  });

  it("does not write back a link the owner took out of the text by hand", async () => {
    const article = await articleCarryingThePlacement();
    await test.db.update(articles).set({ bodyHtml: "<p>See the partner's guide.</p>" }).where(eq(articles.id, article.articleId));
    await rewrite(article, writtenWithout("more in the partner's guide"));
    expect(writerWasToldOf(PARTNER)).toBe(false);
    expect((await saved(article.articleId, article.placementId)).body).not.toContain(PARTNER);
  });

  it("leaves a second, waiting placement for the next article", async () => {
    const article = await articleCarryingThePlacement();
    const other = await seedWebsite(test, {});
    const second = "https://second.test/page";
    const [request] = await test.db
      .insert(backlinkRequests)
      .values({ websiteId: other.websiteId, targetUrl: second, status: "matched", creditsReserved: 1 })
      .returning({ id: backlinkRequests.id });
    const [waiting] = await test.db
      .insert(placements)
      .values({ requestId: request.id, hostWebsiteId: article.websiteId, status: "pending", credits: 1, anchor: "second" })
      .returning({ id: placements.id });
    await rewrite(article, written(article.domain, PARTNER_LINK));
    expect(writerWasToldOf(second)).toBe(false);
    expect((await saved(article.articleId, waiting.id)).placement).toEqual({ status: "pending", articleId: null });
  });

  it("keeps a link the team added by hand in review", async () => {
    const article = await articleCarryingThePlacement();
    const team = "https://team.test/page";
    await test.db
      .update(articles)
      .set({
        bodyHtml: `<p>See ${PARTNER_LINK} and <a href="${team}">the team's page</a>.</p>`,
        teamLinks: [{ url: team, addedBy: "admin@repget.test", addedAt: new Date().toISOString() }],
      })
      .where(eq(articles.id, article.articleId));
    await rewrite(article, written(article.domain, "the partner's guide", "the team's page"), { linkCheckingFails: true });
    const after = await saved(article.articleId, article.placementId);
    expect(linkTextFor(after.body, PARTNER)).toBe("the partner's guide");
    expect(linkTextFor(after.body, team)).toBe("the team's page");
  });
});
