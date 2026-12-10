import { randomUUID } from "node:crypto";

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, user } from "@/lib/db/auth-tables";
import { articles, freePlanAccounts, platformControls } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedCalendarItem, seedWebsite } from "@/test/fixtures";

/**
 * Free stops writing while its written articles wait to be published
 * (Daniel, 10 Dec 2026: "if after 2 articles no one is published to stop the
 * article writing"). Since 1 December Free websites got 21 articles and
 * published 2.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const sent = vi.hoisted(() => ({
  sendEmail: vi.fn<(options: { to: string; subject: string; text: string; html: string }) => Promise<{ ok: true; id: string }>>(async () => ({
    ok: true as const,
    id: `msg_${Math.random().toString(36).slice(2)}`,
  })),
}));
vi.mock("@/lib/email/send", () => sent);
const queue = vi.hoisted(() => ({
  queueArticleForCalendarItem: vi.fn(async () => ({ ok: true as const, articleId: "new" })),
  requeueArticle: vi.fn(async () => ({ ok: true as const, articleId: "again" })),
}));
vi.mock("@/inngest/functions/generate-article", () => queue);
const editor = vi.hoisted(() => ({ siteId: "" }));
vi.mock("@/lib/websites/require-editor", () => ({
  requireEditor: vi.fn(async () => ({ ok: true, context: { site: { id: editor.siteId } } })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/inngest/client", () => ({
  inngest: { send: vi.fn(async () => ({ ids: [] })), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) },
}));

import { generateFromCalendarItem, regenerateArticle } from "@/lib/articles/actions";
import { LIFECYCLE_CONTROL_KEY } from "@/lib/email/lifecycle";
import { renderLifecycleEmail } from "@/lib/email/lifecycle-copy";
import { emailFreePublishHold } from "@/lib/email/lifecycle-triggers";
import { TRIAL_DAYS } from "./features";
import { FREE_PLAN_PUBLISH_FIRST, freePlanMessage, localiseFreePlanMessage } from "./free-plan";
import { FREE_WAITING_LIMIT, freePublishHold } from "./free-publish-hold";

process.env.BETTER_AUTH_SECRET = "test-secret-for-unsubscribe-links";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  sent.sendEmail.mockClear();
  queue.queueArticleForCalendarItem.mockClear();
  queue.requeueArticle.mockClear();
  await test.db
    .insert(platformControls)
    .values({ key: LIFECYCLE_CONTROL_KEY, enabled: true })
    .onConflictDoUpdate({ target: platformControls.key, set: { enabled: true } });
});

/** A website on Free, with its owner. */
async function freeSite() {
  const site = await seedWebsite(test, { status: null });
  const userId = `user_${randomUUID()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@example.test`, emailVerified: true });
  await test.db.insert(member).values({ id: randomUUID(), organizationId: site.orgId, userId, role: "owner", createdAt: new Date() });
  await test.db.insert(freePlanAccounts).values({ organizationId: site.orgId, websiteId: site.websiteId, userId, domain: `${site.orgId}.example` });
  return { ...site, userId };
}

type Shape = { written?: boolean; status?: string; live?: boolean; translationOf?: string; calendarItemId?: string };
async function article(websiteId: string, shape: Shape = {}) {
  const [row] = await test.db
    .insert(articles)
    .values({
      websiteId,
      title: `Article ${randomUUID().slice(0, 6)}`,
      bodyHtml: shape.written === false ? null : "<p>Written.</p>",
      status: shape.status ?? "ready",
      publishedUrl: shape.live ? `https://example.test/${randomUUID()}` : null,
      firstLiveAt: shape.live ? new Date() : null,
      translationOf: shape.translationOf ?? null,
      calendarItemId: shape.calendarItemId ?? null,
    })
    .returning({ id: articles.id });
  return row.id;
}

describe("freePublishHold", () => {
  it("holds a Free website once 2 written articles wait to be published", async () => {
    const site = await freeSite();
    expect(FREE_WAITING_LIMIT).toBe(2);
    expect(await freePublishHold(site.websiteId)).toEqual({ held: false });
    await article(site.websiteId);
    expect(await freePublishHold(site.websiteId)).toEqual({ held: false });
    const newest = await article(site.websiteId);
    expect(await freePublishHold(site.websiteId)).toEqual({ held: true, waiting: 2, newestArticleId: newest });
  });

  it("lets writing go on as soon as one is live - found on the website, or sent by RepGet", async () => {
    const found = await freeSite();
    await article(found.websiteId);
    await article(found.websiteId, { live: true });
    expect(await freePublishHold(found.websiteId)).toEqual({ held: false });

    const sentLive = await freeSite();
    await article(sentLive.websiteId);
    await article(sentLive.websiteId, { status: "published" });
    expect(await freePublishHold(sentLive.websiteId)).toEqual({ held: false });
  });

  it("holds again when 2 newer articles wait, even after an earlier one went live", async () => {
    const site = await freeSite();
    await article(site.websiteId, { live: true });
    await article(site.websiteId);
    await article(site.websiteId);
    expect(await freePublishHold(site.websiteId)).toMatchObject({ held: true, waiting: 2 });
  });

  it("does not count a failed or unwritten article, or a translation", async () => {
    const site = await freeSite();
    const original = await article(site.websiteId);
    await article(site.websiteId, { written: false, status: "failed" });
    await article(site.websiteId, { translationOf: original });
    expect(await freePublishHold(site.websiteId)).toEqual({ held: false });
  });

  it("never holds a paying website", async () => {
    const paid = await seedWebsite(test);
    for (let i = 0; i < 5; i += 1) await article(paid.websiteId);
    expect(await freePublishHold(paid.websiteId)).toEqual({ held: false });
  });
});

describe("writing an article by hand on a held Free website", () => {
  it("refuses Write and a second try with the publish-first line, and starts nothing", async () => {
    const site = await freeSite();
    editor.siteId = site.websiteId;
    await article(site.websiteId);
    await article(site.websiteId);
    // A third whose writing failed: trying it again would write one more.
    const failed = await article(site.websiteId, { written: false, status: "failed", calendarItemId: await seedCalendarItem(test, site.websiteId) });

    expect(await generateFromCalendarItem(site.websiteId, randomUUID())).toEqual({ ok: false, error: FREE_PLAN_PUBLISH_FIRST });
    expect(await regenerateArticle(site.websiteId, failed)).toEqual({ ok: false, error: FREE_PLAN_PUBLISH_FIRST });
    expect(queue.queueArticleForCalendarItem).not.toHaveBeenCalled();
    expect(queue.requeueArticle).not.toHaveBeenCalled();
  });

  it("writes as before once one of them is live", async () => {
    const site = await freeSite();
    editor.siteId = site.websiteId;
    await article(site.websiteId);
    await article(site.websiteId, { live: true });
    expect(await generateFromCalendarItem(site.websiteId, randomUUID())).toMatchObject({ ok: true });
    expect(queue.queueArticleForCalendarItem).toHaveBeenCalledTimes(1);
  });

  it("says it in the reader's language", () => {
    expect(FREE_PLAN_PUBLISH_FIRST).toBe(freePlanMessage("publishFirst"));
    expect(FREE_PLAN_PUBLISH_FIRST).toContain("Paste its link on the article page");
    expect(localiseFreePlanMessage(FREE_PLAN_PUBLISH_FIRST, "fr")).toBe(freePlanMessage("publishFirst", "fr"));
    expect(localiseFreePlanMessage(FREE_PLAN_PUBLISH_FIRST, "ro")).not.toBe(FREE_PLAN_PUBLISH_FIRST);
  });
});

describe("emailFreePublishHold", () => {
  it("tells the owner once per hold, how to restart, with a link to the articles", async () => {
    const site = await freeSite();
    await article(site.websiteId);
    const newest = await article(site.websiteId);
    const input = { websiteId: site.websiteId, organizationId: site.orgId, articleId: newest };
    expect(await emailFreePublishHold(input)).toMatchObject({ status: "sent" });
    expect(await emailFreePublishHold(input)).toEqual({ status: "duplicate" });
    const mail = sent.sendEmail.mock.calls[0][0];
    expect(mail.to).toBe(`${site.userId}@example.test`);
    expect(mail.subject).toBe(`Publish an article to keep getting new ones for ${site.orgId}.example`);
    expect(mail.text).toContain("RepGet has written 2 articles");
    expect(mail.text).toContain("paste its link");
    expect(mail.text).toContain(`/websites/${site.websiteId}/content?tab=articles&filter=ready`);
  });

  it("sends nothing once one was published in the meantime", async () => {
    const site = await freeSite();
    const first = await article(site.websiteId);
    await article(site.websiteId, { live: true });
    expect(await emailFreePublishHold({ websiteId: site.websiteId, organizationId: site.orgId, articleId: first })).toEqual({
      status: "skipped",
      reason: "not_held",
    });
    expect(sent.sendEmail).not.toHaveBeenCalled();
  });

  it("has its words in every language", () => {
    for (const locale of ["en", "es", "fr", "it", "de", "ro"] as const) {
      const email = renderLifecycleEmail(
        { kind: "free_publish_hold", websiteId: "w1", domain: "example.com", waiting: 2 },
        { locale, name: null, appUrl: "https://app.test", unsubscribeUrl: null },
      );
      expect(email.subject).toContain("example.com");
      expect(email.text).toMatch(/\b2\b/);
      expect(email.text).toContain(String(TRIAL_DAYS));
      expect(email.text).not.toMatch(/\{[a-z]+\}/);
    }
  });
});
