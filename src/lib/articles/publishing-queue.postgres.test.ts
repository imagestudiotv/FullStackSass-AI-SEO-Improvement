import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

/**
 * loadPublishingQueue on a REAL Postgres (its SQL: the held rule, the research
 * hash, the plan rows without an article), flow off and on: what the dashboard
 * card, reminder and Planned Articles banner count (client, 2026-12-04).
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { organization } from "@/lib/db/auth-tables";
import { articles, calendarItems, keywords, platformControls, websites } from "@/lib/db/schema";
import { reviewHash } from "@/lib/articles/review";
import { loadPublishingQueue } from "@/lib/articles/publishing-queue";
import { emptyCounts } from "@/lib/articles/publishing-queue-state";

describe.skipIf(!testPostgresUrl())("loadPublishingQueue on PostgreSQL", () => {
  type Db = typeof import("@/lib/db").db;
  let db: Db;
  let dispose: () => Promise<void>;

  beforeAll(async () => {
    const created = await createPostgresTestDb(1, { prefix: "queue_test" });
    db = created.dbs[0] as unknown as Db;
    state.db = db;
    dispose = created.dispose;
  }, 300_000);
  afterAll(async () => {
    await dispose?.();
  }, 180_000);

  async function website() {
    const orgId = `org_${randomUUID().slice(0, 8)}`;
    await db.insert(organization).values({ id: orgId, name: "O", slug: orgId, createdAt: new Date() });
    const [site] = await db.insert(websites).values({ organizationId: orgId, url: `https://${orgId}.test`, domain: `${orgId}.test`, autoPublish: true, publishAs: "draft" }).returning();
    return site.id;
  }
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000);

  async function article(websiteId: string, title: string, fields: Partial<typeof articles.$inferInsert> = {}, plannedFor?: Date) {
    const [item] = plannedFor ? await db.insert(calendarItems).values({ websiteId, title: `Plan: ${title}`, scheduledFor: plannedFor }).returning() : [null];
    const [row] = await db
      .insert(articles)
      .values({ websiteId, calendarItemId: item?.id ?? null, title, slug: title.toLowerCase(), status: "draft", bodyHtml: `<p>${title}</p>`, ...fields })
      .returning();
    if (row.reviewStatus === "approved") await db.update(articles).set({ reviewApprovedHash: reviewHash(row) }).where(eq(articles.id, row.id));
    return row.id;
  }

  it("counts every state once, planned = plan rows with no article, translations and other websites left out", async () => {
    const websiteId = await website();
    const approved = await article(websiteId, "Approved", { reviewStatus: "approved", targetKeyword: "approved kw" }, day(3));
    await db.insert(keywords).values({ websiteId, term: "approved kw", volume: 500 });
    const review = await article(websiteId, "Review", {}, day(1));
    const withTeam = await article(websiteId, "With team", { reviewStatus: "pending" });
    const failed = await article(websiteId, "Failed", { status: "failed" });
    const live = await article(websiteId, "Live", { status: "published", publishedUrl: "https://site.test/live", firstLiveAt: day(-2) });
    const sources = await article(websiteId, "Sources", { researchReviewRequired: true });
    const wpDraft = await article(websiteId, "WP draft", { publishedUrl: "https://site.test/?p=7" });
    // Follows its original; never a row of its own.
    const translation = await article(websiteId, "Traduzione", { translationOf: review, languageCode: "it" });
    // Two topics on the plan not written yet.
    await db.insert(calendarItems).values([
      { websiteId, title: "Planned one", scheduledFor: day(5) },
      { websiteId, title: "Planned two", scheduledFor: null },
    ]);
    // Another website's rows are not this one's.
    const other = await website();
    await article(other, "Elsewhere", { reviewStatus: "approved" }, day(2));
    await db.insert(calendarItems).values({ websiteId: other, title: "Other plan" });

    const off = await loadPublishingQueue(websiteId);
    expect(off.counts).toEqual({ ...emptyCounts(), approved: 1, review: 2, writing: 1, warning: 2, published: 1, planned: 2 });
    expect(off.ready).toBe(3);
    expect(off.written).toBe(7);
    expect(off.byArticle).toEqual({
      [approved]: "approved", [review]: "review", [withTeam]: "writing", [failed]: "warning",
      [live]: "published", [sources]: "warning", [wpDraft]: "review",
    });
    expect(off.byArticle).not.toHaveProperty(translation);
    // Ready to publish first, then by planned day, undated last.
    expect(off.next).toEqual([
      { id: approved, title: "Approved", state: "approved", readyAt: expect.any(String), plannedDay: day(3).toISOString().slice(0, 10), volume: 500 },
      { id: review, title: "Review", state: "review", readyAt: expect.any(String), plannedDay: day(1).toISOString().slice(0, 10), volume: null },
      { id: wpDraft, title: "WP draft", state: "review", readyAt: expect.any(String), plannedDay: null, volume: null },
    ]);

    // Flow on: the pending one is the team's (held), and the team's approval covers sources, so nothing to check.
    await db.insert(platformControls).values({ key: "two_step_articles", enabled: true });
    try {
      const on = await loadPublishingQueue(websiteId);
      expect(on.counts).toEqual({ ...emptyCounts(), approved: 1, review: 3, writing: 1, warning: 1, published: 1, planned: 2 });
      expect(on.byArticle[sources]).toBe("review");
      expect(on.byArticle[withTeam]).toBe("writing");
    } finally {
      await db.delete(platformControls).where(eq(platformControls.key, "two_step_articles"));
    }
  });
});
