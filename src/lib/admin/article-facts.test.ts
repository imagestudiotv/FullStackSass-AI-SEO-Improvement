import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it, vi } from "vitest";

import { adminAuditLog, articles, pipelineEvents, publicationDispatches, spendReservations } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** Admin -> Websites: one state per article, on a real Postgres engine. */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { websiteArticleFacts } from "./article-facts";
import { emptyArticleCounts, type ArticleFact } from "./article-state";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const ADDRESS = "https://shop.example/post/";
const CASES: [ArticleFact, Partial<typeof articles.$inferInsert>, (string | null)?][] = [
  ["queued", { status: "queued", bodyHtml: null }],
  ["writing", { status: "generating", bodyHtml: null }],
  ["failed", { status: "failed", bodyHtml: null }],
  ["empty", { bodyHtml: null }],
  ["ready", {}],
  ["held", { reviewStatus: "pending" }],
  // Delivered: what the website stored of it. An address alone is not "live".
  ["draft", { publishedUrl: ADDRESS }, "draft"],
  ["scheduled", { publishedUrl: ADDRESS }, "future"],
  ["offline", { publishedUrl: ADDRESS }, "trash"],
  ["unconfirmed", { publishedUrl: ADDRESS }, null],
  ["live", { publishedUrl: ADDRESS }, "publish"],
  // The owner published the draft by hand, and its page was seen.
  ["live", { publishedUrl: ADDRESS, firstLiveAt: new Date() }, "draft"],
];

async function add(websiteId: string, values: Partial<typeof articles.$inferInsert>, stored?: string | null) {
  const [row] = await test.db.insert(articles).values({ websiteId, title: "Garden chairs", bodyHtml: "<p>Text</p>", status: "draft", ...values }).returning({ id: articles.id });
  if (stored === undefined) return;
  const at = new Date(Date.now() - 86_400_000);
  await test.db.insert(publicationDispatches).values({ articleId: row.id, websiteId, channel: "plugin", trigger: "plugin", revisionHash: "h", requestedStatus: "draft", status: "sent", remoteId: "40", remoteUrl: ADDRESS, remoteStatus: stored, claimedAt: at, completedAt: at });
}

describe("websiteArticleFacts", () => {
  it.each(CASES)("%s", async (fact, values, stored) => {
    const { websiteId } = await seedWebsite(test);
    await add(websiteId, values, stored);
    expect((await websiteArticleFacts([websiteId])).get(websiteId)).toEqual({ counts: { ...emptyArticleCounts(), [fact]: 1 }, deletedByTeam: 0, lookupFailed: false });
  });

  it("the team's deletions, and a check that got no answer, of that website only", async () => {
    const { websiteId, orgId } = await seedWebsite(test);
    const other = await seedWebsite(test);
    const [byTeam, byCustomer] = [randomUUID(), randomUUID()];
    await test.db.insert(spendReservations).values([byTeam, byCustomer].map((subjectId) => ({ key: `articles:${websiteId}`, operation: "article.generate", organizationId: orgId, websiteId, state: "consumed", limitValue: 10, subjectId })));
    await test.db.insert(adminAuditLog).values({ actorEmail: "ops@repget.test", action: "article.deleted", targetType: "article", targetId: byTeam, summary: "Deleted" });
    await test.db.insert(pipelineEvents).values({ stage: "delivery", code: "live_lookup_failed", level: "warning", websiteId });

    const facts = await websiteArticleFacts([websiteId, other.websiteId]);
    expect(facts.get(websiteId)).toEqual({ counts: emptyArticleCounts(), deletedByTeam: 1, lookupFailed: true });
    expect(facts.get(other.websiteId)).toEqual({ counts: emptyArticleCounts(), deletedByTeam: 0, lookupFailed: false });
    // Two days later the failure says nothing any more.
    expect((await websiteArticleFacts([websiteId], new Date(Date.now() + 2 * 86_400_000))).get(websiteId)?.lookupFailed).toBe(false);
    expect((await websiteArticleFacts([])).size).toBe(0);
  });
});
