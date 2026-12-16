import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, articleTranslationAttempts, articleVersions, backlinkRequests, brandVoice, integrationKeys, pipelineEvents, placements, platformControls, publicationDispatches, spendReservations, usageEvents, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Live articles in their website's other languages (lib/articles/
 * translations.ts; client, 2026-10-20): which are due, what is saved, what
 * it costs and what it does not. The translator itself is mocked (its own
 * tests: translate-article.test.ts).
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const translator = vi.hoisted(() => ({ translate: vi.fn() }));
vi.mock("./translate-article", async (original) => ({
  ...(await original<typeof import("./translate-article")>()),
  translateArticle: translator.translate,
}));

import { dueArticlesForPlugin } from "@/lib/plugin/due";
import { claimDispatch } from "@/lib/publishing/dispatch";
import { materializeArticleBaseline } from "@/lib/usage";

import { GUARD_SITE_PREFIX, GUARD_CHOSEN_KEY } from "./article-guard";
import { assessmentVerdict, readAssessment } from "./guard-types";
import { reviewHash } from "./review";

import { extraLanguageChoices, languageName, mainLanguageCode } from "./translation-languages";
import { TranslationError } from "./translate-article";
import { directionsUrl, mapCardHtml } from "./blocks/cards";
import { outdatedTranslations, replaceOutdatedTranslation, TRANSLATION_MAX_TRIES, translateLiveArticle, translationsDue } from "./translations";

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const USAGE = { calls: 2, inputTokens: 4000, outputTokens: 3000, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0.0019 };
const ITALIAN = {
  title: "Sposarsi sul Lago di Como",
  slug: "sposarsi-sul-lago-di-como",
  metaDescription: "Come organizzare un matrimonio.",
  imageAlt: "Una coppia in barca",
  bodyHtml: "<h2>Ville</h2><p>Villa del Balbianello e altre.</p>",
  problems: [],
  repaired: false,
  usage: USAGE,
};
const WRONG = { severity: "wrong", code: "amount_changed", field: "body", detail: 'The original says "€180", the translation "108 €".', excerpt: "Costa 108 €." } as const;
const DOUBT = { severity: "doubt", code: "name_changed", field: "body", detail: "A name changed.", excerpt: null } as const;

beforeEach(() => {
  translator.translate.mockReset();
  translator.translate.mockResolvedValue(ITALIAN);
});

/** A website publishing in English, Italian and Spanish, with the plugin at `plugin`, and one article live at `liveAt`. */
async function scene(options: { plugin?: string; liveAt?: Date; since?: Date; status?: string | null; languages?: string[] } = {}) {
  const { orgId, websiteId } = await seedWebsite(test, { status: options.status });
  await test.db
    .update(websites)
    .set({ language: "English", siteLanguages: ["en", "it", "es"], extraLanguages: options.languages ?? ["it", "es"], extraLanguagesSince: options.since ?? new Date("2026-10-20T10:00:00Z") })
    .where(eq(websites.id, websiteId));
  await test.db.insert(integrationKeys).values({
    websiteId,
    keyHash: randomUUID(),
    keyPrefix: "seo_x",
    siteInfo: `Image Studio - WordPress 6.8 - plugin ${options.plugin ?? "1.9.0"}`,
  });
  const [original] = await test.db
    .insert(articles)
    .values({
      websiteId,
      title: "Getting Married on Lake Como",
      slug: "lake-como-wedding",
      status: "published",
      bodyHtml: "<h2>Villas</h2><p>Villa del Balbianello and others.</p>",
      metaDescription: "How to plan a wedding.",
      imageUrl: "https://studio.test/uploads/boat.jpg",
      imageAlt: "A couple on a boat",
      publishedUrl: "https://studio.test/lake-como-wedding/",
      firstLiveAt: options.liveAt ?? new Date("2026-10-21T09:00:00Z"),
    })
    .returning();
  return { orgId, websiteId, original };
}

const NOW = new Date("2026-10-21T12:00:00Z");
const dueFor = async (websiteId: string, now = NOW) => (await translationsDue(50, now)).filter((d) => d.websiteId === websiteId).map((d) => d.language).sort();

describe("the languages a website can also publish in", () => {
  it("are its site's other languages that RepGet writes", () => {
    expect(extraLanguageChoices({ language: "English", siteLanguages: ["en", "it", "es", "ja"] })).toEqual(["it", "es"]);
    expect(extraLanguageChoices({ language: "Italian", siteLanguages: ["en", "it"] })).toEqual(["en"]);
    expect(extraLanguageChoices({ language: "English", siteLanguages: [] })).toEqual([]);
    expect(mainLanguageCode(null)).toBe("en");
    expect(languageName("es")).toBe("Spanish");
  });
});

describe("which live articles are translated", () => {
  it("each article live since the languages were chosen, into each of them", async () => {
    const { websiteId } = await scene();
    expect(await dueFor(websiteId)).toEqual(["es", "it"]);
  });

  it("not one that went live before - switching it on does not translate the past", async () => {
    const { websiteId } = await scene({ liveAt: new Date("2026-10-19T09:00:00Z") });
    expect(await dueFor(websiteId)).toEqual([]);
  });

  it("not while the site's plugin is older than 1.9.0: it would publish them in the main language", async () => {
    const { websiteId } = await scene({ plugin: "1.8.0" });
    expect(await dueFor(websiteId)).toEqual([]);
    await test.db.insert(integrationKeys).values({ websiteId, keyHash: randomUUID(), keyPrefix: "seo_y", siteInfo: "plugin 1.10.2" });
    expect(await dueFor(websiteId)).toEqual(["es", "it"]);
  });

  it("not a draft, nor a translation itself", async () => {
    const { websiteId, original } = await scene();
    await test.db.update(articles).set({ status: "draft", publishedUrl: null }).where(eq(articles.id, original.id));
    expect(await dueFor(websiteId)).toEqual([]);
  });

  it("one its owner published by hand too, though its status is still draft; never while it is being rewritten", async () => {
    const { websiteId, original } = await scene();
    await test.db.update(articles).set({ status: "draft" }).where(eq(articles.id, original.id));
    expect(await dueFor(websiteId)).toEqual(["es", "it"]);
    await test.db.update(articles).set({ status: "generating" }).where(eq(articles.id, original.id));
    expect(await dueFor(websiteId)).toEqual([]);
  });
});

describe("a translation", () => {
  it("is saved as a draft of its own, naming its original and language, its cost recorded against the website", async () => {
    const { orgId, websiteId, original } = await scene();
    const outcome = await translateLiveArticle({ articleId: original.id, websiteId, organizationId: orgId, language: "it" });
    expect(outcome).toMatchObject({ status: "made", costUsd: 0.0019 });
    if (outcome.status !== "made") return;

    const [row] = await test.db.select().from(articles).where(eq(articles.id, outcome.translationId));
    expect(row).toMatchObject({
      websiteId,
      translationOf: original.id,
      languageCode: "it",
      status: "draft",
      title: "Sposarsi sul Lago di Como",
      slug: "sposarsi-sul-lago-di-como",
      imageUrl: original.imageUrl,
      imageAlt: "Una coppia in barca",
      calendarItemId: null,
      targetKeyword: null,
      reviewStatus: null,
    });
    expect(translator.translate).toHaveBeenCalledWith(expect.objectContaining({ from: "English", to: "Italian", title: "Getting Married on Lake Como" }));

    const [cost] = await test.db.select().from(usageEvents).where(eq(usageEvents.websiteId, websiteId));
    expect(cost).toMatchObject({ organizationId: orgId, kind: "llm", model: "claude-opus-5-5", costUsd: "0.001900" });
    expect(cost.metadata).toMatchObject({ purpose: "article_translation", originalId: original.id, language: "it", articleId: outcome.translationId });

    // Now there: not due again.
    expect(await dueFor(websiteId)).toEqual(["es"]);
  });

  it("takes no article from the plan: the ledger knows it, and neither the trigger nor the baseline charges it", async () => {
    const { orgId, websiteId, original } = await scene();
    const outcome = await translateLiveArticle({ articleId: original.id, websiteId, organizationId: orgId, language: "es" });
    if (outcome.status !== "made") throw new Error("not made");
    // The app's db is postgres-js; the test one is PGlite, with the same execute().
    await materializeArticleBaseline(test.db as unknown as Parameters<typeof materializeArticleBaseline>[0], websiteId, new Date("2026-01-01T00:00:00Z"));
    const ledger = await test.db.select().from(spendReservations).where(eq(spendReservations.subjectId, outcome.translationId));
    expect(ledger.map((r) => [r.key, r.operation, r.state])).toEqual([[`articles:${websiteId}`, "article.translation", "released"]]);
  });

  it("is tried at most three times, an hour apart, each try counted before it is paid for", async () => {
    const { orgId, websiteId, original } = await scene();
    translator.translate.mockRejectedValue(new TranslationError("The Italian translation changed the article's headings, lists, tables, pictures or links.", USAGE));
    const due = { articleId: original.id, websiteId, organizationId: orgId, language: "it" };

    expect(await translateLiveArticle(due)).toMatchObject({ status: "failed", costUsd: 0.0019 });
    const [tried] = await test.db.select().from(articleTranslationAttempts).where(and(eq(articleTranslationAttempts.articleId, original.id), eq(articleTranslationAttempts.language, "it")));
    expect(tried).toMatchObject({ attempts: 1, lastError: expect.stringContaining("changed the article") });
    // The failed calls were paid for, and are recorded.
    expect(await test.db.select().from(usageEvents).where(eq(usageEvents.websiteId, websiteId))).toHaveLength(1);
    // Not again within the hour...
    expect(await dueFor(websiteId, new Date(Date.now() + 30 * 60_000))).toEqual(["es"]);
    // ...but after it, until the third try.
    expect(await dueFor(websiteId, new Date(Date.now() + 61 * 60_000))).toEqual(["es", "it"]);
    await translateLiveArticle(due);
    await translateLiveArticle(due);
    expect(await dueFor(websiteId, new Date(Date.now() + 5 * 60 * 60_000))).toEqual(["es"]);
    expect(await translateLiveArticle(due)).toEqual({ status: "skipped", reason: "tried enough" });
    expect(translator.translate).toHaveBeenCalledTimes(TRANSLATION_MAX_TRIES);
  });

  it("is never made twice for one language", async () => {
    const { orgId, websiteId, original } = await scene();
    const due = { articleId: original.id, websiteId, organizationId: orgId, language: "it" };
    expect((await translateLiveArticle(due)).status).toBe("made");
    expect(await translateLiveArticle(due)).toEqual({ status: "skipped", reason: "already translated" });
    expect(await test.db.select().from(articles).where(eq(articles.translationOf, original.id))).toHaveLength(1);
  });

  it("with a value that is certainly wrong is tried again, and after the last try waits for the team with the reason", async () => {
    const { orgId, websiteId, original } = await scene();
    const due = { articleId: original.id, websiteId, organizationId: orgId, language: "it" };
    translator.translate.mockResolvedValue({ ...ITALIAN, problems: [WRONG, DOUBT] });
    expect(await translateLiveArticle(due)).toMatchObject({ status: "failed", error: expect.stringContaining("108 €") });
    expect(await translateLiveArticle(due)).toMatchObject({ status: "failed" });
    expect(await test.db.select().from(articles).where(eq(articles.translationOf, original.id))).toHaveLength(0);

    const outcome = await translateLiveArticle(due);
    if (outcome.status !== "held") throw new Error("not held");
    const [row] = await test.db.select().from(articles).where(eq(articles.id, outcome.translationId));
    expect(row).toMatchObject({ reviewStatus: "pending", researchReviewRequired: true, status: "draft" });
    const assessment = readAssessment(row.assessment);
    expect(assessmentVerdict(assessment, reviewHash(row))).toBe("blocked");
    expect(assessment?.checks).toContainEqual(expect.objectContaining({ status: "block", code: "translation_amount_changed", detail: expect.stringContaining("108 €") }));
    expect(translator.translate).toHaveBeenCalledWith(expect.objectContaining({ repair: false }));
    // Every try was paid for once, and counted for the team by its code only.
    expect(await test.db.select().from(usageEvents).where(eq(usageEvents.websiteId, websiteId))).toHaveLength(3);
    const events = await test.db.select().from(pipelineEvents).where(eq(pipelineEvents.articleId, original.id));
    expect(events.map((event) => event.code).sort()).toEqual(["held", "wrong_values", "wrong_values"]);
    expect(JSON.stringify(events.map((event) => event.detail))).not.toContain("108");
  });

  it("with only a doubt goes out as before, and waits for the team where the safer rules are on", async () => {
    const { orgId, websiteId, original } = await scene();
    const due = { articleId: original.id, websiteId, organizationId: orgId };
    translator.translate.mockResolvedValue({ ...ITALIAN, problems: [DOUBT] });
    expect((await translateLiveArticle({ ...due, language: "it" })).status).toBe("made");

    await test.db.insert(platformControls).values([{ key: GUARD_CHOSEN_KEY, enabled: true }, { key: `${GUARD_SITE_PREFIX}${websiteId}`, enabled: true }]);
    translator.translate.mockResolvedValue({ ...ITALIAN, problems: [DOUBT], repaired: true });
    expect((await translateLiveArticle({ ...due, language: "es" })).status).toBe("held");
    expect(translator.translate).toHaveBeenLastCalledWith(expect.objectContaining({ repair: true }));
  });

  it("is made only from the approved original, and not saved when that changed meanwhile", async () => {
    const { orgId, websiteId, original } = await scene();
    const due = { articleId: original.id, websiteId, organizationId: orgId, language: "it" };
    await test.db.update(articles).set({ reviewStatus: "pending" }).where(eq(articles.id, original.id));
    expect(await dueFor(websiteId)).toEqual([]);
    expect(await translateLiveArticle(due)).toEqual({ status: "skipped", reason: "the team is working on this article" });
    expect(translator.translate).not.toHaveBeenCalled();

    await test.db.update(articles).set({ reviewStatus: "approved", reviewApprovedHash: reviewHash(original) }).where(eq(articles.id, original.id));
    expect(await dueFor(websiteId)).toEqual(["es", "it"]);
    translator.translate.mockImplementationOnce(async () => {
      await test.db.update(articles).set({ reviewStatus: null, bodyHtml: "<h2>Villas</h2><p>Another text.</p>" }).where(eq(articles.id, original.id));
      return ITALIAN;
    });
    expect(await translateLiveArticle(due)).toMatchObject({ status: "failed", error: expect.stringContaining("changed while") });
    expect(await test.db.select().from(articles).where(eq(articles.translationOf, original.id))).toHaveLength(0);
    const spent = await test.db.select().from(usageEvents).where(eq(usageEvents.websiteId, websiteId));
    expect(spent.map((row) => (row.metadata as { outcome: string }).outcome)).toEqual(["source_changed"]);
  });

  it("is paid for by one run only when two start together", async () => {
    const { orgId, websiteId, original } = await scene();
    const due = { articleId: original.id, websiteId, organizationId: orgId, language: "it" };
    let second: unknown;
    translator.translate.mockImplementationOnce(async () => {
      second = await translateLiveArticle(due);
      return ITALIAN;
    });
    expect((await translateLiveArticle(due)).status).toBe("made");
    expect(second).toEqual({ status: "skipped", reason: "being translated already" });
    expect(translator.translate).toHaveBeenCalledTimes(1);
  });

  it("links no other website, keeping the site's own links, the original's placement and the social profiles (Daniel, 2026-11-26)", async () => {
    const { orgId, websiteId, original } = await scene();
    await test.db.update(websites).set({ url: "https://studio.test", domain: "studio.test" }).where(eq(websites.id, websiteId));
    await test.db.insert(brandVoice).values({ websiteId, socialLinks: [{ platform: "instagram", url: "https://instagram.com/studio" }] });
    const targetUrl = "https://partner.test/films/";
    const [request] = await test.db.insert(backlinkRequests).values({ websiteId, targetUrl, status: "matched", creditsReserved: 1 }).returning();
    await test.db.insert(placements).values({ requestId: request.id, hostWebsiteId: websiteId, articleId: original.id, status: "drafted", credits: 1, anchor: "film", managed: true });
    translator.translate.mockResolvedValue({
      ...ITALIAN,
      bodyHtml:
        '<h2>Ville</h2><p>Secondo <a href="https://deus.example/playbook" target="_blank" rel="noopener nofollow">la guida di <strong>Deus</strong></a>, ' +
        'vedi <a href="https://www.studio.test/ville/">le ville</a>, <a href="/contatti">contatti</a>, <a href="https://partner.test/films/">un film</a> ' +
        'e <a href="https://instagram.com/studio">Instagram</a>.</p>',
    });
    const outcome = await translateLiveArticle({ articleId: original.id, websiteId, organizationId: orgId, language: "it" });
    if (outcome.status !== "made") throw new Error("not made");
    const [row] = await test.db.select().from(articles).where(eq(articles.id, outcome.translationId));
    expect(row.bodyHtml).toContain("Secondo la guida di <strong>Deus</strong>, ");
    expect(row.bodyHtml).not.toContain("deus.example");
    expect(row.bodyHtml).toContain('<a href="https://www.studio.test/ville/">le ville</a>');
    expect(row.bodyHtml).toContain('<a href="/contatti">contatti</a>');
    expect(row.bodyHtml).toContain('href="https://partner.test/films/"');
    expect(row.bodyHtml).toContain('href="https://instagram.com/studio"');
  });

  it("keeps the map card's Get directions link, its words translated (2026-12-02)", async () => {
    const { orgId, websiteId, original } = await scene();
    await test.db.update(websites).set({ url: "https://studio.test", domain: "studio.test" }).where(eq(websites.id, websiteId));
    const card = (label: string) =>
      mapCardHtml({ brand: { name: "Studio", color: "#c2a477" }, language: "en", heading: "Visit us", line: null, address: "Rua Augusta 5, Lisboa" })!.replace(
        ">Get directions</a>",
        `>${label}</a>`,
      );
    const directions = directionsUrl("Studio", "Rua Augusta 5, Lisboa");
    await test.db
      .update(articles)
      .set({ bodyHtml: `<h2>Villas</h2><p>See <a href="https://deus.example/playbook">the guide</a>.</p>${card("Get directions")}` })
      .where(eq(articles.id, original.id));
    translator.translate.mockResolvedValue({
      ...ITALIAN,
      bodyHtml: `<h2>Ville</h2><p>Vedi <a href="https://deus.example/playbook">la guida</a>.</p>${card("Indicazioni stradali")}`,
    });
    const outcome = await translateLiveArticle({ articleId: original.id, websiteId, organizationId: orgId, language: "it" });
    if (outcome.status !== "made") throw new Error("not made");
    const [row] = await test.db.select().from(articles).where(eq(articles.id, outcome.translationId));
    expect(row.bodyHtml).not.toContain("deus.example");
    expect(row.bodyHtml).toContain(`href="${directions.replace(/&/g, "&amp;")}"`);
    expect(row.bodyHtml).toMatch(/>Indicazioni stradali<\/a>/);
    expect(row.bodyHtml).toContain('data-repget-block="map"');
  });

  it("is not made without an active plan: nothing is spent", async () => {
    const { orgId, websiteId, original } = await scene({ status: null });
    expect(await translateLiveArticle({ articleId: original.id, websiteId, organizationId: orgId, language: "it" })).toEqual({ status: "skipped", reason: "no active plan" });
    expect(translator.translate).not.toHaveBeenCalled();
  });
});

describe("a never-sent translation whose original was edited", () => {
  const SECOND = { ...ITALIAN, title: "Un nuovo titolo" };

  /** A translation made, waiting for the plugin, on a website with (or without) the safer rules. */
  async function waiting(options: { guarded?: boolean } = {}) {
    const { orgId, websiteId, original } = await scene({ languages: ["it"] });
    await test.db.update(websites).set({ autoPublish: true }).where(eq(websites.id, websiteId));
    if (options.guarded !== false) {
      await test.db.insert(platformControls).values([{ key: GUARD_CHOSEN_KEY, enabled: true }, { key: `${GUARD_SITE_PREFIX}${websiteId}`, enabled: true }]).onConflictDoNothing();
    }
    const outcome = await translateLiveArticle({ articleId: original.id, websiteId, organizationId: orgId, language: "it" });
    if (outcome.status !== "made") throw new Error("not made");
    const id = outcome.translationId;
    return {
      websiteId, original, id,
      edit: (bodyHtml: string, more: Partial<typeof articles.$inferInsert> = {}) => test.db.update(articles).set({ bodyHtml, ...more }).where(eq(articles.id, original.id)),
      translation: async () => (await test.db.select().from(articles).where(eq(articles.id, id)))[0],
      due: async () => (await dueArticlesForPlugin(websiteId, 5, new Date(), { translations: true })).map((row) => row.id),
      claim: () => claimDispatch({ articleId: id, websiteId, channel: "plugin", trigger: "plugin" }),
      /** What the job does for this website. */
      run: async () => {
        const [item] = (await outdatedTranslations(50)).filter((row) => row.websiteId === websiteId);
        return item ? replaceOutdatedTranslation(item) : null;
      },
    };
  }

  it("waits, and a new translation takes its place; after two of them the team decides, and its approval lets it go", async () => {
    const w = await waiting();
    expect(await w.due()).toEqual([w.id]);
    translator.translate.mockResolvedValue(SECOND);
    await w.edit("<h2>Villas</h2><p>Another text.</p>");
    expect(await w.due()).toEqual([]);
    expect(await w.claim()).toEqual({ ok: false, reason: "translation_outdated" });

    expect(await w.run()).toMatchObject({ status: "made", translationId: w.id });
    expect(await w.translation()).toMatchObject({ title: "Un nuovo titolo", reviewStatus: null });
    expect(await test.db.select().from(articleVersions).where(eq(articleVersions.articleId, w.id))).toMatchObject([{ fields: { title: ITALIAN.title } }]);
    expect(await w.due()).toEqual([w.id]);
    expect(await w.run()).toBeNull();

    // A failed try counts too, and it is paid for once.
    await w.edit("<h2>Villas</h2><p>A third text.</p>");
    translator.translate.mockRejectedValueOnce(new TranslationError("overloaded", USAGE));
    expect(await w.run()).toMatchObject({ status: "failed" });
    expect(await w.due()).toEqual([]);
    expect(await w.run()).toMatchObject({ status: "held", costUsd: 0 });
    expect(translator.translate).toHaveBeenCalledTimes(3);
    const held = await w.translation();
    expect(held).toMatchObject({ reviewStatus: "pending", researchReviewRequired: true });
    expect(readAssessment(held.assessment)?.checks).toContainEqual(expect.objectContaining({ code: "translation_original_changed", status: "warning" }));
    expect(await w.run()).toBeNull();

    const hash = reviewHash(held);
    await test.db.update(articles).set({ reviewStatus: "approved", reviewApprovedHash: hash, researchApprovedHash: hash }).where(eq(articles.id, w.id));
    expect(await w.due()).toEqual([w.id]);
    expect((await w.claim()).ok).toBe(true);
  });

  it.each([
    ["edited", { title: "Scritto a mano" }],
    ["approved", { reviewStatus: "approved", reviewApprovedHash: "x" }],
  ])("is never written over once a person %s it: the team gets it with the reason", async (_name, change) => {
    const w = await waiting();
    await test.db.update(articles).set(change).where(eq(articles.id, w.id));
    await w.edit("<h2>Villas</h2><p>Another text.</p>");
    const { title } = await w.translation();
    expect(await w.run()).toMatchObject({ status: "held", costUsd: 0 });
    expect(translator.translate).toHaveBeenCalledTimes(1);
    expect(await w.translation()).toMatchObject({ title, reviewStatus: "pending", reviewApprovedHash: null });
  });

  it("is left alone when only an address changed, when it was sent, and with the safer rules off", async () => {
    const same = await waiting();
    await same.edit('<h2>Villas</h2><p><a href="/new">Villa del Balbianello</a> and others.</p>', { imageUrl: "https://studio.test/uploads/sent.jpg" });
    expect(await same.due()).toEqual([same.id]);
    expect(await same.run()).toMatchObject({ status: "skipped" });
    expect(await same.run()).toBeNull();

    const sent = await waiting();
    await test.db.insert(publicationDispatches).values({ articleId: sent.id, websiteId: sent.websiteId, channel: "plugin", trigger: "plugin", revisionHash: "x", requestedStatus: "draft", status: "sent" });
    await sent.edit("<h2>Villas</h2><p>Another text.</p>");
    expect(await sent.run()).toBeNull();
    expect((await sent.claim()).ok).toBe(true);

    const off = await waiting({ guarded: false });
    await off.edit("<h2>Villas</h2><p>Another text.</p>");
    expect(await off.run()).toBeNull();
    expect(await off.due()).toEqual([off.id]);
    expect((await off.claim()).ok).toBe(true);
    expect(translator.translate).toHaveBeenCalledTimes(3);
  });

  it("keeps an edit made while the new translation was being written", async () => {
    const w = await waiting();
    await w.edit("<h2>Villas</h2><p>Another text.</p>");
    translator.translate.mockImplementationOnce(async () => {
      await test.db.update(articles).set({ title: "Scritto a mano" }).where(eq(articles.id, w.id));
      return SECOND;
    });
    expect(await w.run()).toMatchObject({ status: "failed", costUsd: USAGE.costUsd });
    expect((await w.translation()).title).toBe("Scritto a mano");
    expect(await w.run()).toMatchObject({ status: "held" });
  });
});
