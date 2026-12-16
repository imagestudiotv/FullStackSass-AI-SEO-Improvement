import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { articles, publicationDispatches, publishLogs } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * "Is this article on the website?" (client, 16 Dec 2026: "I publish articles
 * on the website but our system don't mark as published"): one rule, in
 * TypeScript (live-state.ts) for rows already read and in SQL (review.ts) for
 * queries. Every case below is asked of both, on a real Postgres engine.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { isLiveOnSite, shownStatus } from "./live-state";
import { deliveredSql, liveOnSiteAs, liveOnSiteSql, ownerPublishedSql, shownStatusSql, takenOfflineSql } from "./review";
import { sql } from "drizzle-orm";

let test: TestDb;
let websiteId: string;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  websiteId = (await seedWebsite(test)).websiteId;
});

const HOUR = 3_600_000;
const URL = "https://brightframe.example/stories/prices/";
type Case = {
  name: string;
  row: Partial<typeof articles.$inferInsert>;
  /** RepGet's deliveries, oldest first: what the CMS stored, hours ago. */
  sent?: { remoteStatus: string | null; hoursAgo: number; late?: boolean }[];
  expected: { live: boolean; shown: string; owner: boolean; delivered: boolean };
  /** liveOnSiteSql also knows a post up from its last delivery while a rewrite is under way: the row alone cannot. */
  onlySql?: boolean;
};

const CASES: Case[] = [
  { name: "a draft, never sent", row: { status: "draft" }, expected: { live: false, shown: "draft", owner: false, delivered: false } },
  {
    name: "a WordPress draft with its future address: the address alone never says published",
    row: { status: "draft", publishedUrl: URL },
    sent: [{ remoteStatus: "draft", hoursAgo: 30 }],
    expected: { live: false, shown: "draft", owner: false, delivered: true },
  },
  {
    name: "that draft, published by its owner and seen live",
    row: { status: "draft", publishedUrl: URL, firstLiveAt: new Date(Date.now() - HOUR) },
    sent: [{ remoteStatus: "draft", hoursAgo: 30 }],
    expected: { live: true, shown: "published", owner: true, delivered: true },
  },
  {
    name: "copied by hand onto a site that is not connected, and seen live",
    row: { status: "draft", publishedUrl: URL, firstLiveAt: new Date() },
    expected: { live: true, shown: "published", owner: true, delivered: false },
  },
  {
    name: "sent live by RepGet",
    row: { status: "published", publishedUrl: URL, firstLiveAt: new Date(Date.now() - 30 * HOUR) },
    sent: [{ remoteStatus: "publish", hoursAgo: 30 }],
    expected: { live: true, shown: "published", owner: false, delivered: true },
  },
  {
    name: "sent live, then rewritten here: the post stays up",
    row: { status: "draft", publishedUrl: URL, firstLiveAt: new Date(Date.now() - 30 * HOUR) },
    sent: [{ remoteStatus: "publish", hoursAgo: 30 }],
    expected: { live: true, shown: "published", owner: false, delivered: true },
  },
  {
    name: "sent live before first-live dates were kept, then rewritten",
    row: { status: "draft", publishedUrl: URL },
    sent: [{ remoteStatus: "publish", hoursAgo: 30 }],
    expected: { live: true, shown: "published", owner: false, delivered: true },
    onlySql: true,
  },
  {
    name: "live, then saved as a draft by RepGet's own later delivery",
    row: { status: "draft", publishedUrl: URL, firstLiveAt: new Date(Date.now() - 30 * HOUR) },
    sent: [{ remoteStatus: "publish", hoursAgo: 30 }, { remoteStatus: "draft", hoursAgo: 2 }],
    expected: { live: false, shown: "draft", owner: false, delivered: true },
  },
  {
    name: "a late answer about an older delivery changes nothing",
    row: { status: "published", publishedUrl: URL, firstLiveAt: new Date(Date.now() - 30 * HOUR) },
    sent: [{ remoteStatus: "publish", hoursAgo: 30 }, { remoteStatus: "draft", hoursAgo: 2, late: true }],
    expected: { live: true, shown: "published", owner: false, delivered: true },
  },
  {
    name: "a delivery whose stored status was never recorded is not called the owner's",
    row: { status: "draft", publishedUrl: URL, firstLiveAt: new Date(Date.now() - HOUR) },
    sent: [{ remoteStatus: null, hoursAgo: 30 }],
    expected: { live: true, shown: "published", owner: false, delivered: true },
  },
  {
    name: "being written again while the older version is up: its own words",
    row: { status: "generating", publishedUrl: URL, firstLiveAt: new Date(Date.now() - 30 * HOUR) },
    sent: [{ remoteStatus: "publish", hoursAgo: 30 }],
    expected: { live: true, shown: "generating", owner: false, delivered: true },
  },
  {
    name: "a first-live date without an address is nothing to show",
    row: { status: "draft", firstLiveAt: new Date() },
    expected: { live: false, shown: "draft", owner: false, delivered: false },
  },
];

describe("is this article on the website?", () => {
  it.each(CASES)("$name", async ({ row, sent, expected, onlySql }) => {
    const [article] = await test.db.insert(articles).values({ websiteId, title: "Prices", bodyHtml: "<p>x</p>", status: "draft", ...row }).returning();
    for (const delivery of sent ?? []) {
      const at = new Date(Date.now() - delivery.hoursAgo * HOUR);
      await test.db.insert(publicationDispatches).values({
        articleId: article.id,
        websiteId,
        channel: "plugin",
        trigger: "plugin",
        revisionHash: "h",
        requestedStatus: "draft",
        status: "sent",
        remoteStatus: delivery.remoteStatus,
        late: delivery.late ?? false,
        claimedAt: at,
        completedAt: at,
      });
    }
    const [read] = await test.db
      .select({ live: liveOnSiteSql, shown: shownStatusSql, owner: ownerPublishedSql, delivered: deliveredSql, takenOffline: takenOfflineSql })
      .from(articles)
      .where(eq(articles.id, article.id));
    const { takenOffline, ...answers } = read;
    expect(answers).toEqual(expected);

    const byAlias = await test.db.execute(sql`select ${liveOnSiteAs("a")} as live from articles a where a.id = ${article.id}`);
    expect((byAlias as unknown as { rows: { live: boolean }[] }).rows[0].live).toBe(expected.live);

    if (onlySql) return;
    const facts = { status: article.status, publishedUrl: article.publishedUrl, firstLiveAt: article.firstLiveAt, takenOffline };
    expect(isLiveOnSite(facts)).toBe(expected.live);
    expect(shownStatus(facts)).toBe(expected.shown);
  });

  it("an old delivery known only from the publishing log is a delivery", async () => {
    const [article] = await test.db.insert(articles).values({ websiteId, title: "Prices", bodyHtml: "<p>x</p>", status: "draft", publishedUrl: URL, firstLiveAt: new Date() }).returning();
    await test.db.insert(publishLogs).values({ articleId: article.id, status: "published", remoteId: "5", remoteUrl: URL });
    const [read] = await test.db.select({ owner: ownerPublishedSql, delivered: deliveredSql }).from(articles).where(eq(articles.id, article.id));
    expect(read).toEqual({ owner: false, delivered: true });
  });
});
