import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, integrationKeys, integrations, jobOutbox, pipelineEvents, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * What the team is told after an approval is what really happened: the publish
 * job sent, written down for later, or not written down at all; the plugin
 * asked, not reachable, or not there. The outbox, the plugin call and the
 * dispatch records are the real ones; only the queue and the network are not.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const queue = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@/inngest/client", () => ({ inngest: queue }));
vi.mock("@/lib/email/lifecycle-triggers", () => ({ emailFirstArticleReady: vi.fn() }));
const net = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/lib/net/safe-fetch", () => ({ safeFetch: net.fetch }));

import { emailFirstArticleReady } from "@/lib/email/lifecycle-triggers";
import { claimDispatch } from "@/lib/publishing/dispatch";
import { notifyReady, releaseAfterApproval, type ReleaseOutcome } from "./release";
import { checkReleasable, reviewHash } from "./review";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  queue.send.mockReset().mockResolvedValue({ ids: [] });
  net.fetch.mockReset();
  vi.mocked(emailFirstArticleReady).mockClear();
});

/** An approved, due article on a website that publishes by itself. */
async function approved() {
  const { websiteId } = await seedWebsite(test);
  await test.db.update(websites).set({ autoPublish: true, firstArticleSentAt: new Date() }).where(eq(websites.id, websiteId));
  const [article] = await test.db.insert(articles).values({ websiteId, title: "How to choose", slug: "how-to-choose", status: "draft", bodyHtml: "<p>Text</p>", researchReviewRequired: true }).returning();
  const hash = reviewHash(article);
  await test.db.update(articles).set({ reviewStatus: "approved", reviewApprovedHash: hash, researchApprovedHash: hash }).where(eq(articles.id, article.id));
  return { websiteId, articleId: article.id };
}
const jobsOf = async (articleId: string) => (await test.db.select().from(jobOutbox)).filter((row) => (row.data as { articleId?: string }).articleId === articleId);

describe("a direct connection", () => {
  async function connected() {
    const s = await approved();
    await test.db.insert(integrations).values({ websiteId: s.websiteId, kind: "webhook", status: "connected" });
    return s;
  }

  it("is queued once, whether the queue takes the job now or later, and a job given up on can be asked for again", async () => {
    const s = await connected();
    queue.send.mockRejectedValue(new Error("queue down"));
    expect(await releaseAfterApproval(s.articleId)).toBe("queued");
    expect(await jobsOf(s.articleId)).toMatchObject([{ status: "pending" }]);

    await test.db.update(jobOutbox).set({ status: "failed", attempts: 10, failedAt: new Date() });
    queue.send.mockReset().mockResolvedValue({ ids: [] });
    expect(await releaseAfterApproval(s.articleId)).toBe("queued");
    // Sent already: asking once more sends nothing.
    expect(await releaseAfterApproval(s.articleId)).toBe("queued");
    expect(await jobsOf(s.articleId)).toMatchObject([{ status: "sent", failedAt: null }]);
    expect(queue.send).toHaveBeenCalledTimes(1);
  });

  it("is not 'queued' when the job could not be written down; the approval stands and it can be sent again", async () => {
    const s = await connected();
    await test.client.exec("alter table job_outbox rename to job_outbox_away");
    let outcome: ReleaseOutcome;
    try {
      outcome = await releaseAfterApproval(s.articleId);
    } finally {
      await test.client.exec("alter table job_outbox_away rename to job_outbox");
    }
    expect(outcome).toBe("not_queued");
    expect(queue.send).not.toHaveBeenCalled();
    expect(await checkReleasable(s.articleId)).toEqual({ ok: true });
    expect(await test.db.select().from(pipelineEvents).where(eq(pipelineEvents.articleId, s.articleId))).toMatchObject([{ stage: "delivery", code: "publish_job_not_recorded", level: "error" }]);
    // Nobody is told it is being published.
    await notifyReady(s.articleId, outcome);
    expect(emailFirstArticleReady).toHaveBeenCalledWith({ articleId: s.articleId, publishing: false });

    expect(await releaseAfterApproval(s.articleId)).toBe("queued");
    expect(await jobsOf(s.articleId)).toHaveLength(1);
  });
});

describe("the WordPress plugin", () => {
  const answer = (body: object, status = 200) => async () => new Response(JSON.stringify(body), { status });
  const claim = (s: { articleId: string; websiteId: string }, now?: Date) => claimDispatch({ ...s, channel: "plugin", trigger: "plugin", protocol: "plugin_v2", now });

  it.each<{ name: string; key: "none" | "revoked" | "no address" | "address"; reply?: (s: { articleId: string; websiteId: string }) => Promise<Response>; before?: typeof claim; expected: ReleaseOutcome }>([
    { name: "no key", key: "none", expected: "nothing_connected" },
    { name: "a revoked key", key: "revoked", expected: "nothing_connected" },
    { name: "connected, with no address to ask", key: "no address", expected: "plugin_waiting" },
    { name: "the site refuses", key: "address", reply: answer({}, 403), expected: "plugin_waiting" },
    { name: "the plugin ran its check", key: "address", reply: answer({ success: true }), expected: "plugin" },
    { name: "it collected the article, and its answer was lost", key: "address", reply: async (s) => { await claim(s); throw new Error("timeout"); }, expected: "plugin" },
    { name: "handed over earlier and not reported: nothing to collect", key: "address", before: (s) => claim(s, new Date(Date.now() - 5 * 60_000)), expected: "plugin_nothing_due" },
  ])("$name: $expected", async ({ key, reply, before, expected }) => {
    const s = await approved();
    if (key !== "none") {
      await test.db.insert(integrationKeys).values({
        websiteId: s.websiteId, keyHash: randomUUID(), keyPrefix: "k", lastUsedAt: new Date(),
        revokedAt: key === "revoked" ? new Date() : null,
        syncUrl: key === "address" ? "https://shop.example/wp-admin/admin-ajax.php" : null,
      });
    }
    if (reply) net.fetch.mockImplementation(() => reply(s));
    await before?.(s);
    expect(await releaseAfterApproval(s.articleId)).toBe(expected);
    expect(net.fetch).toHaveBeenCalledTimes(reply ? 1 : 0);
    expect(await jobsOf(s.articleId)).toEqual([]);
  });
});
