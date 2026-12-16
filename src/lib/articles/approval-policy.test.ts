import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, articles } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Who may let an article with saved automatic checks go: RepGet itself only
 * on a complete, current, positive result; an administrator over anything but
 * a serious finding, and over that only with a written reason; the customer
 * never over a serious finding. All on a website outside the Partner Network
 * with the two-step flow off, the case that used to have no way forward.
 */

const ADMIN = "admin@repget.test";
const state = vi.hoisted(() => ({ db: null as unknown, context: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/auth-guard", () => ({
  getSession: async () => ({ user: { id: "admin_user", email: "admin@repget.test", emailVerified: true }, session: { id: "s", activeOrganizationId: null } }),
}));
vi.mock("@/lib/auth", () => ({ ensureOrganization: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: () => {}, notFound: () => {} }));
vi.mock("@/inngest/client", () => ({ inngest: { send: vi.fn(async () => ({ ids: [] })), createFunction: vi.fn() } }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
vi.mock("@/lib/email/lifecycle-triggers", () => ({ emailFirstArticleReady: vi.fn(async () => undefined) }));
vi.mock("@/lib/websites/require-editor", () => ({ requireEditor: async () => ({ ok: true, context: state.context }) }));
vi.mock("@/lib/i18n/app-locale", () => ({ resolveAppLocale: async () => "en" }));
// The local rules have their own tests (final-check.test.ts). Here one stands in for them: naming the rival is serious.
vi.mock("./final-check", () => ({
  reassessArticle: (previous: ArticleAssessment, article: ReviewFields) => ({
    ...previous,
    revision: reviewHash(article),
    checks: checksOf(article.bodyHtml ?? ""),
  }),
}));

import { approveForRelease, checkArticleAgain, getReviewArticle, getReviewQueue, saveReviewEdit } from "@/lib/admin/network";

import { automaticApprovalIssues } from "./approval-policy";
import { ASSESSMENT_POLICY, MANDATORY_COMPONENTS, readAssessment, type ArticleAssessment, type AssessmentCheck } from "./guard-types";
import { approveArticleResearch } from "./research-actions";
import { checkReleasable, reviewHash, type ReviewFields } from "./review";

const pass = (component: AssessmentCheck["component"]): AssessmentCheck => ({ component, status: "pass", code: "ok", field: null, detail: "Checked.", excerpt: null });
const rival: AssessmentCheck = { component: "competitors", status: "block", code: "competitor_named", field: "body", detail: "The text names another seller.", excerpt: "Rival Platters" };
function checksOf(html: string): AssessmentCheck[] {
  return MANDATORY_COMPONENTS.map((component) => (component === "competitors" && html.includes("Rival Platters") ? rival : pass(component)));
}

const FIELDS: ReviewFields = { title: "Party platters", slug: "party-platters", metaDescription: null, bodyHtml: "<p>Platters from our kitchen.</p>", imageUrl: null, imageAlt: null };
const BLOCKED = { ...FIELDS, bodyHtml: "<p>Order from Rival Platters today.</p>" };

function assessment(of: ReviewFields, over: Partial<ArticleAssessment> = {}): ArticleAssessment {
  return {
    version: 1,
    policy: ASSESSMENT_POLICY,
    revision: reviewHash(of),
    assessedAt: "2026-12-16T10:00:00.000Z",
    checks: checksOf(of.bodyHtml ?? ""),
    basis: {
      topic: { title: "Party platters", targetKeyword: "party platters", intent: null },
      language: "en",
      seller: {
        ownNames: ["Platouri Demo"], ownHosts: ["shop.example"], industry: null, services: [], country: null, language: "en", area: null, places: [],
        servesWidely: false, competitors: [{ name: "Rival Platters", host: "rival.example" }], allowedCompetitors: [],
      },
      excludedSellers: [], offers: [], ownStatements: [], voice: { person: "we", basis: "default" },
      links: { allowedUrls: [], internalLinkTarget: 0, sources: false },
    },
    ...over,
  };
}

describe("automatic approval of an article with an assessment", () => {
  const warning: AssessmentCheck = { ...pass("links"), status: "warning", code: "w", detail: "A link to check." };
  it.each([
    ["every check clear for this text", assessment(FIELDS), []],
    ["checks of another text", assessment(BLOCKED, { checks: checksOf("") }), ["The text changed after the automatic checks, so this version is not checked."]],
    ["a mandatory check without a result", assessment(FIELDS, { checks: checksOf("").filter((check) => check.component !== "prices") }), ["These checks have no result: Prices."]],
    ["a warning", assessment(FIELDS, { checks: [...checksOf(""), warning] }), ["A link to check."]],
    ["no checks at all", assessment(FIELDS, { checks: [] }), [expect.stringMatching(/^These checks have no result/)]],
    ["a malformed one", { version: 1 }, ["The saved automatic checks could not be read."]],
  ])("%s", (_name, stored, expected) => {
    expect(automaticApprovalIssues({ ...FIELDS, research: null, assessment: stored }, { modelExperiment: false })).toEqual(expected);
  });
});

describe("approval by a person", () => {
  let test: TestDb;
  beforeAll(async () => {
    vi.stubEnv("ADMIN_EMAILS", ADMIN);
    test = await createTestDb();
    state.db = test.db;
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await test.client.close();
  });
  beforeEach(async () => {
    await test.db.delete(adminAuditLog);
  });

  const read = async (id: string) => (await test.db.select().from(articles).where(eq(articles.id, id)))[0];
  async function saved(fields: ReviewFields, over: Partial<typeof articles.$inferInsert> = {}) {
    const site = await seedWebsite(test);
    state.context = { ownerOrgId: site.orgId, userId: "customer", site: { id: site.websiteId } };
    const [row] = await test.db
      .insert(articles)
      .values({ websiteId: site.websiteId, ...fields, status: "draft", reviewStatus: "pending", researchReviewRequired: true, assessment: assessment(fields), ...over })
      .returning();
    return row;
  }
  async function approve(id: string, accept: { acceptFindings?: boolean; acceptReason?: string } = {}) {
    const row = await read(id);
    return approveForRelease({ articleId: id, expectedVersion: row.reviewVersion, expectedHash: reviewHash(row), note: "", ...accept });
  }

  it("a serious finding needs acceptance with a reason, kept in the audit log by its code", async () => {
    const article = await saved(BLOCKED);
    expect((await getReviewQueue()).articles.map((row) => row.id)).toContain(article.id);
    const review = await getReviewArticle(article.id);
    expect(review?.checks).toMatchObject({ verdict: "blocked", stale: false, findings: [{ status: "block", label: "Other sellers", field: "Text" }] });
    // The comparison data stays on the server.
    expect(JSON.stringify(review)).not.toContain("rival.example");

    expect(await approve(article.id)).toMatchObject({ ok: false, error: expect.stringMatching(/serious problem/) });
    expect(await approve(article.id, { acceptFindings: true, acceptReason: "fine" })).toMatchObject({ ok: false, error: expect.stringMatching(/at least 10/) });
    expect((await read(article.id)).reviewStatus).toBe("pending");

    expect(await approve(article.id, { acceptFindings: true, acceptReason: "The customer asked for this comparison." })).toMatchObject({ ok: true });
    // One approval is enough outside the two-step flow too: it covers the research hold.
    expect(await checkReleasable(article.id)).toEqual({ ok: true });
    const [audit] = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, article.id));
    expect(audit.detail).toMatchObject({ acceptedFindings: ["competitors:competitor_named"], acceptReason: "The customer asked for this comparison." });
    expect(JSON.stringify(audit.detail)).not.toContain("Rival Platters");
  });

  it("an edit that corrects the finding checks the text again, and it is approved without accepting anything", async () => {
    const article = await saved(BLOCKED);
    const edit = { title: BLOCKED.title, slug: BLOCKED.slug ?? "", metaDescription: "", bodyHtml: FIELDS.bodyHtml ?? "" };
    expect(await saveReviewEdit({ articleId: article.id, expectedVersion: article.reviewVersion, expectedHash: reviewHash(article), ...edit })).toMatchObject({ ok: true });
    expect((await getReviewArticle(article.id))?.checks).toMatchObject({ verdict: "clear", stale: false });
    expect(await approve(article.id)).toMatchObject({ ok: true });
  });

  it("checks the current text, not the saved verdict: a problem added later cannot be accepted unseen", async () => {
    const article = await saved(FIELDS);
    await test.db.update(articles).set({ bodyHtml: BLOCKED.bodyHtml }).where(eq(articles.id, article.id));
    expect((await getReviewArticle(article.id))?.checks).toMatchObject({ stale: true, verdict: "review" });
    expect(await approve(article.id, { acceptFindings: true, acceptReason: "Looks fine to me." })).toMatchObject({ ok: false, error: expect.stringMatching(/Not all of them/) });
    // The refusal kept what it found, so the page shows it now; "Check again" says the same.
    expect((await getReviewArticle(article.id))?.checks).toMatchObject({ stale: false, verdict: "blocked" });
    expect(await checkArticleAgain(article.id)).toEqual({ ok: true, data: null });
    expect((await read(article.id)).reviewVersion).toBe(article.reviewVersion);
  });

  it("warnings and unreadable checks are a person's to decide", async () => {
    const unreadable = await saved(FIELDS, { assessment: { version: 1 } });
    expect((await getReviewArticle(unreadable.id))?.checks).toMatchObject({ verdict: "unreadable" });
    expect(await approve(unreadable.id)).toMatchObject({ ok: true });
    expect(await checkReleasable(unreadable.id)).toEqual({ ok: true });

    // Without an assessment nothing is new: the page has no panel, and the customer's research hold stays.
    const before = await saved(FIELDS, { assessment: null });
    expect((await getReviewArticle(before.id))?.checks).toBeNull();
    expect(await approve(before.id)).toMatchObject({ ok: true });
    expect(await checkReleasable(before.id)).toEqual({ ok: false, reason: "pending_review" });
  });

  it("the customer cannot approve a serious finding: the article goes to the team's queue", async () => {
    const form = (row: ReviewFields) => {
      const data = new FormData();
      data.set("revision", reviewHash(row));
      data.set("reviewed", "yes");
      return data;
    };
    const article = await saved(BLOCKED, { reviewStatus: null });
    await expect(approveArticleResearch(article.websiteId, article.id, form(article))).rejects.toThrow(/RepGet team is checking this article/);
    expect(await read(article.id)).toMatchObject({ reviewStatus: "pending", researchApprovedHash: null });
    expect(readAssessment((await read(article.id)).assessment)).not.toBeNull();

    const fine = await saved(FIELDS, { reviewStatus: null });
    await approveArticleResearch(fine.websiteId, fine.id, form(fine));
    expect(await checkReleasable(fine.id)).toEqual({ ok: true });
  });
});
