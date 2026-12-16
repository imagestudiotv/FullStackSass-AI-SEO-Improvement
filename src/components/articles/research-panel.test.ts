import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";
import { articles } from "@/lib/db/schema";
import { reviewHash } from "@/lib/articles/review";
import { CONTENT_COPY } from "@/lib/i18n/content-improvements";
import { ARTICLES_APPROVAL_COPY } from "@/lib/i18n/dec17-articles-approval";
const state = vi.hoisted(() => ({ db: null as unknown, access: "viewer" }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/tenant", () => ({ requireWebsite: async (id: string) => ({ site: { id }, access: state.access }) }));
vi.mock("./research-approval", () => ({ ResearchApproval: () => "Research approval control" }));
import { ResearchPanel } from "./research-panel";

let test: TestDb;
beforeAll(async () => { test = await createTestDb(); state.db = test.db; });
afterAll(async () => { await test.client.close(); });
beforeEach(() => { state.access = "viewer"; });
it.each(["draft", "published", "generating"])("shows an editor's approval control only for a finished %s revision", async status => {
  const site = await seedWebsite(test);
  const [article] = await test.db.insert(articles).values({ websiteId: site.websiteId, title: "Changed article", bodyHtml: "<p>Saved content</p>", status, researchReviewRequired: true }).returning();
  const props = { websiteId: site.websiteId, articleId: article.id, locale: "en" as const };
  expect(renderToStaticMarkup(await ResearchPanel(props))).not.toContain("Research approval control");
  state.access = "editor";
  const html = renderToStaticMarkup(await ResearchPanel(props));
  expect(html.includes("Research approval control")).toBe(status !== "generating");
});
it("an article the automatic checks hold is the team's: the customer reads who has it, with no approval and no finding", async () => {
  state.access = "editor";
  const site = await seedWebsite(test);
  const [article] = await test.db.insert(articles).values({ websiteId: site.websiteId, title: "Party platters", bodyHtml: "<p>Order from Rival Platters.</p>", status: "draft", reviewStatus: "pending", researchReviewRequired: true }).returning();
  const set = (values: Partial<typeof articles.$inferInsert>) => test.db.update(articles).set(values).where(eq(articles.id, article.id));
  await set({
    assessment: {
      version: 1, policy: "test", revision: reviewHash(article), assessedAt: "2026-12-16T10:00:00.000Z",
      checks: [{ component: "competitors", status: "block", code: "competitor_named", field: "body", detail: "Internal finding", excerpt: "Rival Platters" }],
      basis: {
        topic: { title: "Party platters", targetKeyword: null, intent: null }, language: "en",
        seller: { ownNames: [], ownHosts: ["shop.example"], industry: null, services: [], country: null, language: "en", area: null, places: [], servesWidely: false, competitors: [], allowedCompetitors: [] },
        excludedSellers: [], offers: [], ownStatements: [], voice: { person: "we", basis: "default" },
        links: { allowedUrls: [], internalLinkTarget: 0, sources: false },
      },
    },
  });
  for (const locale of Object.keys(CONTENT_COPY) as (keyof typeof CONTENT_COPY)[]) {
    const html = renderToStaticMarkup(await ResearchPanel({ websiteId: site.websiteId, articleId: article.id, locale }));
    expect(html).toContain(ARTICLES_APPROVAL_COPY[locale].teamHasIt);
    for (const hidden of ["Research approval control", "Internal finding", "Rival Platters"]) expect(html).not.toContain(hidden);
  }
  await set({ reviewStatus: "approved", reviewApprovedHash: reviewHash(article) });
  const approved = renderToStaticMarkup(await ResearchPanel({ websiteId: site.websiteId, articleId: article.id, locale: "en" }));
  expect(approved).toContain(CONTENT_COPY.en.teamChecked);
  expect(approved).not.toContain("Internal finding");
});
describe("automatic correction disclosure", () => {
  it.each([true, false])("distinguishes applied=%s and retains initial findings without replacing the latest check", async applied => {
    const site = await seedWebsite(test);
    const [article] = await test.db.insert(articles).values({
      websiteId: site.websiteId, title: "Example", bodyHtml: "<p>Saved draft</p>", researchReviewRequired: true,
      research: { version: 1, mode: "pilot", status: "ready", question: "Question", intent: "informational",
        businessAngle: "", subquestions: [], sources: [], claims: [], warnings: [], checkedAt: "2026-10-20",
        quality: { checked: true, issues: ["Latest issue"] },
        correction: { attempted: true, applied, initialIssues: ["Earlier issue <script>bad()</script>"],
          followUp: { applied, issues: ["Finding after the first revision"] } } },
    }).returning();
    for (const locale of Object.keys(CONTENT_COPY) as (keyof typeof CONTENT_COPY)[]) {
      const html = renderToStaticMarkup(await ResearchPanel({ websiteId: site.websiteId, articleId: article.id, locale }));
      expect(html).toContain(CONTENT_COPY[locale][applied ? "corrected" : "correctionFailed"]);
      expect(html).toContain("Latest issue");
      expect(html).toContain("Earlier issue &lt;script&gt;");
      expect(html).toContain(CONTENT_COPY[locale].followUpFindings);
      expect(html).toContain("Finding after the first revision");
      if (!applied) expect(html).toContain(CONTENT_COPY[locale].followUpFailed);
      expect(html).not.toContain("<script>");
      expect(html).toContain(CONTENT_COPY[locale].held);
    }
  });
});
