import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, articles, creditSettings, platformControls, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * "First article in minutes" (owner, 2026-12-02): a new customer's first
 * article, held for the RepGet team, is released by RepGet when every
 * automatic check passed, and held - with the team emailed - when one failed.
 * Released through the team's own approval, so the exact-revision guarantee
 * and the privacy of held text stay as they are.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/inngest/client", () => ({ inngest: { send: vi.fn(async () => ({ ids: [] })), createFunction: vi.fn() } }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
vi.mock("@/lib/plugin/sync", () => ({ nudgePluginIfDue: vi.fn(async () => "nothing-due"), recordSyncUrl: vi.fn(), triggerPluginSync: vi.fn() }));
vi.mock("@/lib/email/lifecycle-triggers", () => ({ emailFirstArticleReady: vi.fn(async () => undefined) }));

import { placeBanners } from "./blocks/banner";
import { bannerHtml } from "./blocks/banner-html";
import { checkReleasable, heldFromCustomer, reviewHash } from "./review";
import { AUTO_RELEASE_ACTOR, failedChecks, releaseFirstArticleIfChecked } from "./first-article-release";
import { claimDispatch } from "@/lib/publishing/dispatch";
import { pendingFirstArticle } from "@/lib/publishing/policy";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await test.db.delete(creditSettings);
  await test.db.delete(platformControls);
});

/** failedChecks of a row with only these fields set. */
const failed = (row: { research: unknown; formatCheck?: unknown; assessment?: unknown }) =>
  failedChecks({ title: "Best wedding venues", slug: null, metaDescription: null, bodyHtml: "<p>Written.</p>", imageUrl: null, imageAlt: null, ...row });

const READY_RESEARCH = {
  version: 1, status: "ready", mode: "on", question: "q", intent: "i", businessAngle: "b", subquestions: [],
  sources: [], claims: [], warnings: [], checkedAt: new Date().toISOString(), quality: { issues: [], checked: true },
};

/** A website whose first article is written and held for the team, as the generation job saves it. */
async function heldFirst(values: Partial<typeof articles.$inferInsert> = {}) {
  const { websiteId } = await seedWebsite(test);
  const [article] = await test.db
    .insert(articles)
    .values({
      websiteId,
      title: "Best wedding venues",
      slug: "best-wedding-venues",
      bodyHtml: "<p>Written.</p>",
      status: "draft",
      reviewStatus: "pending",
      research: READY_RESEARCH,
      researchReviewRequired: false,
      ...values,
    })
    .returning();
  return { websiteId, article };
}
/** Written after another: by the database's clock, as the job writes them (a Date from here would be read in local time). */
const after = (later: string, earlier: string) =>
  test.client.query("update articles set created_at = (select created_at from articles where id = $2) + interval '1 minute' where id = $1", [later, earlier]);
const read = async (id: string) => (await test.db.select().from(articles).where(eq(articles.id, id)))[0];

/** The administrators' switch: 1 approves first articles automatically. */
const autoRelease = async (value: 0 | 1) => {
  await test.db.delete(creditSettings).where(eq(creditSettings.key, "first_article:auto_release"));
  await test.db.insert(creditSettings).values({ key: "first_article:auto_release", value });
};

describe("without a saved setting", () => {
  it("never approves an article by itself, whatever the environment says (Daniel, 2026-12-15: all manual)", async () => {
    const { article } = await heldFirst();
    expect(failedChecks(article)).toEqual([]);
    for (const value of [undefined, "on", "1", "true"]) {
      if (value) vi.stubEnv("FIRST_ARTICLE_AUTO_RELEASE", value);
      expect(await releaseFirstArticleIfChecked(article.id)).toMatchObject({ released: false, reason: "off" });
    }
    const row = await read(article.id);
    expect(row.reviewStatus).toBe("pending");
    expect(row.reviewApprovedBy).toBeNull();
    expect(await checkReleasable(article.id)).toEqual({ ok: false, reason: "pending_review" });
  });
});

describe("releaseFirstArticleIfChecked, switched on by an administrator", () => {
  beforeEach(() => autoRelease(1));

  it("approves a first article that passed every check, for exactly its revision", async () => {
    const { article } = await heldFirst();
    expect(await checkReleasable(article.id)).toEqual({ ok: false, reason: "pending_review" });

    expect(await releaseFirstArticleIfChecked(article.id)).toEqual({ released: true });
    const row = await read(article.id);
    expect(row.reviewStatus).toBe("approved");
    expect(row.reviewApprovedBy).toBe(AUTO_RELEASE_ACTOR);
    expect(row.reviewApprovedHash).toBe(reviewHash(row));
    expect(await checkReleasable(article.id)).toEqual({ ok: true });
    const [audit] = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, article.id));
    expect(audit).toMatchObject({ actorEmail: AUTO_RELEASE_ACTOR, action: "network.article_approved" });

    // The approval covers that revision only: an edit afterwards is held again.
    await test.db.update(articles).set({ bodyHtml: "<p>Changed after approval.</p>" }).where(eq(articles.id, article.id));
    expect(await checkReleasable(article.id)).toEqual({ ok: false, reason: "changed_since_approval" });
    expect(heldFromCustomer({ ...(await read(article.id)) })).toBe(true);
  });

  it("releases a first article with its header and footer banners: a banner never fails a check", async () => {
    // A made-up business; the banners as the generation job places them.
    const brand = { name: "Brightframe Studio", color: "#c2410c", logo: null };
    const banner = (kind: "header" | "footer") =>
      bannerHtml({ kind, brand, language: "English", headline: null, line: null, buttonText: null, buttonUrl: "https://brightframe.example/" });
    const bodyHtml = placeBanners("<p>Choosing a wedding film studio.</p><h2>What it includes</h2><p>The ceremony.</p>", { header: banner("header"), footer: banner("footer") });
    expect(bodyHtml).toContain('data-repget-block="banner-header"');
    expect(bodyHtml).toContain('data-repget-block="banner-footer"');

    const { article } = await heldFirst({ bodyHtml });
    expect(await releaseFirstArticleIfChecked(article.id)).toEqual({ released: true });
    const row = await read(article.id);
    expect(row.reviewStatus).toBe("approved");
    expect(row.bodyHtml).toBe(bodyHtml);
    expect(await checkReleasable(article.id)).toEqual({ ok: true });
  });

  it("holds a first article a check flagged, and says what failed", async () => {
    const flagged = { ...READY_RESEARCH, warnings: ["A claim has no source."], quality: { issues: ["Two figures could not be checked."], checked: true } };
    const { article } = await heldFirst({ research: flagged, researchReviewRequired: true });
    const outcome = await releaseFirstArticleIfChecked(article.id);
    expect(outcome).toMatchObject({ released: false, reason: "checks_failed" });
    // The evidence check's issue holds it; the research note does not (3 Dec 2026).
    expect(outcome.released ? [] : outcome.failed).toEqual(["Two figures could not be checked."]);
    expect((await read(article.id)).reviewStatus).toBe("pending");
    expect(await checkReleasable(article.id)).toEqual({ ok: false, reason: "pending_review" });

  });

  it("never releases an article nothing checked, whatever its review flag says", async () => {
    for (const research of [null, { status: "ready" }]) {
      const { article } = await heldFirst({ research, researchReviewRequired: false });
      expect(await releaseFirstArticleIfChecked(article.id)).toMatchObject({
        released: false,
        reason: "checks_failed",
        failed: ["No research is saved with this article, so its facts were not checked."],
      });
      expect((await read(article.id)).reviewStatus).toBe("pending");
    }
    // The flag does not hide an issue the evidence check found either.
    const flagged = { ...READY_RESEARCH, quality: { issues: ["Two figures could not be checked."], checked: true } };
    const { article } = await heldFirst({ research: flagged, researchReviewRequired: false });
    expect(failedChecks(article)).toEqual(["Two figures could not be checked."]);
  });

  it("releases a researched first article whose only flags are the research notes, covering its research too", async () => {
    // As every researched article is saved: notes for the writer, and researchReviewRequired set by them.
    const noted = { ...READY_RESEARCH, warnings: ["Prices change often: present them as approximate.", "No source names the business."] };
    const { article } = await heldFirst({ research: noted, researchReviewRequired: true });
    expect(failedChecks(await read(article.id))).toEqual([]);

    expect(await releaseFirstArticleIfChecked(article.id)).toEqual({ released: true });
    const row = await read(article.id);
    expect(row.reviewStatus).toBe("approved");
    expect(row.researchApprovedHash).toBe(reviewHash(row));
    expect(row.researchApprovedBy).toBe(AUTO_RELEASE_ACTOR);
    // Sendable now: without the research approval, the publish gate would still hold it.
    expect(await checkReleasable(article.id)).toEqual({ ok: true });
  });

  it("still holds a first article for a format hold, an unfinished evidence check, or a model under test", async () => {
    const formatNote = "The article does not deliver its format (listicle) after one automatic correction: Only 3 items. Review before publishing.";
    const heldFormat = { ...READY_RESEARCH, warnings: ["Prices change often.", formatNote] };
    expect(failed({ research: heldFormat })).toEqual([formatNote]);

    // Not researched: the format record says it.
    const formatCheck = { version: 1, verdict: "held", problems: ["Only 3 items."] };
    expect(failed({ research: null, formatCheck })).toEqual([
      "No research is saved with this article, so its facts were not checked.",
      "The article does not deliver its format after one automatic correction: Only 3 items.",
    ]);

    const unchecked = { ...READY_RESEARCH, warnings: ["A note."], quality: { issues: [], checked: false } };
    expect(failed({ research: unchecked })).toEqual(["The evidence check did not run to the end."]);
    const incomplete = { ...READY_RESEARCH, status: "incomplete" };
    expect(failed({ research: incomplete })).toEqual([
      "The research is incomplete: not enough sources were found.",
    ]);

    vi.stubEnv("ARTICLE_MODEL_BODY", "some-model-under-test");
    expect(failed({ research: READY_RESEARCH })).toEqual(["A model under test wrote part of this article."]);
    const { article } = await heldFirst({ research: READY_RESEARCH, researchReviewRequired: true });
    expect(await releaseFirstArticleIfChecked(article.id)).toMatchObject({ released: false, reason: "checks_failed" });
    expect((await read(article.id)).reviewStatus).toBe("pending");
  });

  it("leaves every later article to the team", async () => {
    const { websiteId, article } = await heldFirst();
    const [second] = await test.db
      .insert(articles)
      .values({ websiteId, title: "Second", bodyHtml: "<p>2</p>", status: "draft", reviewStatus: "pending" })
      .returning();
    await after(second.id, article.id);
    expect(await releaseFirstArticleIfChecked(second.id)).toMatchObject({ released: false, reason: "not_first" });

    // Once something of the website went out, its first is no longer waiting either.
    await test.db.update(websites).set({ firstArticleSentAt: new Date() }).where(eq(websites.id, websiteId));
    expect(await releaseFirstArticleIfChecked(article.id)).toMatchObject({ released: false, reason: "not_first" });
  });

  it("does nothing for an article that is not held, or with the setting off", async () => {
    const free = await heldFirst({ reviewStatus: null });
    expect(await releaseFirstArticleIfChecked(free.article.id)).toMatchObject({ released: false, reason: "not_held" });
    expect(await releaseFirstArticleIfChecked(randomUUID())).toMatchObject({ released: false, reason: "not_found" });

    const off = await heldFirst();
    await autoRelease(0);
    expect(await releaseFirstArticleIfChecked(off.article.id)).toMatchObject({ released: false, reason: "off" });
    expect((await read(off.article.id)).reviewStatus).toBe("pending");
  });

  it("manual review for every article (client, 2026-12-12): two-step on and auto-release off, even a first article that passed every check waits for a person", async () => {
    await test.db.insert(platformControls).values({ key: "two_step_articles", enabled: true });
    await autoRelease(0);
    const { websiteId, article } = await heldFirst();
    expect(failedChecks(article)).toEqual([]);

    expect(await releaseFirstArticleIfChecked(article.id)).toMatchObject({ released: false, reason: "off" });
    const row = await read(article.id);
    expect(row.reviewStatus).toBe("pending");
    expect(row.reviewApprovedBy).toBeNull();
    expect(row.approvedRevision).toBeNull();
    // The customer cannot read it, nothing can release it, and the first-article sweep has nothing to send.
    expect(heldFromCustomer(row)).toBe(true);
    expect(await checkReleasable(article.id)).toEqual({ ok: false, reason: "pending_review" });
    expect(await pendingFirstArticle(websiteId)).toBeNull();
    // Every sender ends at the dispatch claim: refused for each trigger, the plugin's pull included.
    for (const trigger of ["first_article", "automatic", "manual", "plugin"] as const) {
      expect(
        await claimDispatch({ articleId: article.id, websiteId, channel: trigger === "plugin" ? "plugin" : "direct", trigger }),
      ).toEqual({ ok: false, reason: "pending_review" });
    }
    const audits = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, article.id));
    expect(audits).toEqual([]);
  });

  it("under the two-step flow, keeps the customer's view private until released, then serves the approved revision", async () => {
    await test.db.insert(platformControls).values({ key: "two_step_articles", enabled: true });
    const { article } = await heldFirst();
    expect(heldFromCustomer(await read(article.id))).toBe(true);
    expect(await releaseFirstArticleIfChecked(article.id)).toEqual({ released: true });
    const row = await read(article.id);
    expect(heldFromCustomer(row)).toBe(false);
    // The approved revision is stored, as the team's approval stores it.
    expect((row.approvedRevision as { hash: string; source: string }).hash).toBe(reviewHash(row));
    expect((row.approvedRevision as { source: string }).source).toBe("approved");
  });
});
