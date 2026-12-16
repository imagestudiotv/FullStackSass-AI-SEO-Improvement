import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  articles,
  calendarItems,
  integrationKeys,
  integrations,
  networkSites,
  platformControls,
  publicationDispatches,
  publishLogs,
  siteImages,
  websites,
} from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";
import { NEW_SITE_DEFAULTS } from "@/lib/websites/new-site-defaults";

/**
 * The dispatch boundary (lib/publishing/dispatch.ts): every external send
 * re-checks the review gate, the exact revision, the schedule and the
 * freeze, in the transaction that records it as in flight - and edits wait
 * for it. Run against the real publish job with a simulated CMS whose calls
 * can do things mid-flight (an edit during the image upload, a lost answer).
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("@/lib/auth", () => ({ ensureOrganization: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/lib/websites/fetch-page", () => ({
  fetchPage: vi.fn(async () => new Response("<html><title>x</title></html>", { status: 200, headers: { "content-type": "text/html" } })),
}));
const inngestMock = vi.hoisted(() => ({
  send: vi.fn(async () => ({ ids: ["evt"] })),
  createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })),
}));
vi.mock("@/inngest/client", () => ({ inngest: inngestMock }));
vi.mock("@/lib/plugin/sync", () => ({ nudgePluginIfDue: vi.fn(async () => "nothing-due"), recordSyncUrl: vi.fn(), triggerPluginSync: vi.fn(async () => "synced") }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
vi.mock("@/lib/publishing/credentials", () => ({
  resolveIntegration: vi.fn(async () => ({ integrationId: cms.integrationId, providerId: "wordpress" })),
  loadCredentialsById: vi.fn(async () => ({ integrationId: cms.integrationId, providerId: "wordpress", credentials: {} })),
}));
/** The saved header image the job re-uploads to the CMS. */
vi.mock("@/lib/net/safe-fetch", () => ({
  safeFetch: vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "image/jpeg" } })),
}));

/** A simulated CMS. Each call can run a hook first - that is how "mid-flight" happens. */
const cms = vi.hoisted(() => ({
  integrationId: "",
  posts: new Map<string, { title: string; contentHtml: string; slug: string | null; status: string }>(),
  onUpload: null as null | (() => Promise<void>),
  onCreate: null as null | (() => Promise<void>),
  createError: null as null | Error,
  searchable: true,
  calls: [] as string[],
  /** Every upload's file name and alt text, in order. */
  uploads: [] as Array<{ filename: string; alt: string }>,
  /** What an upload returns; the one fixed media item when unset. */
  media: null as null | ((file: { filename: string }) => { id: string; url: string }),
  /** Uploads this refuses fail. */
  refuseUpload: null as null | ((file: { filename: string; alt: string }) => boolean),
  /** The site's media library, for findMedia: id -> address. */
  library: new Map<string, string>(),
}));
vi.mock("@/lib/publishing/registry", async () => {
  const { ProviderError } = await import("@/lib/publishing/provider");
  void ProviderError;
  const provider = {
    uploadMedia: vi.fn(async (_c: unknown, file: { filename: string; alt: string }) => {
      cms.calls.push("upload");
      cms.uploads.push({ filename: file.filename, alt: file.alt });
      if (cms.onUpload) await cms.onUpload();
      if (cms.refuseUpload?.(file)) throw new Error("The site refused the upload");
      return cms.media ? cms.media(file) : { id: "m1", url: "https://site.test/m1.jpg" };
    }),
    findMedia: vi.fn(async (_c: unknown, id: string) => {
      cms.calls.push(`find:${id}`);
      const url = cms.library.get(id);
      return url ? { id, url } : null;
    }),
    createPost: vi.fn(async (_c: unknown, input: { title: string; contentHtml: string; slug: string | null; status: string }) => {
      cms.calls.push("create");
      if (cms.onCreate) await cms.onCreate();
      const id = String(cms.posts.size + 1);
      cms.posts.set(id, input);
      if (cms.createError) throw cms.createError;
      return { remoteId: id, remoteUrl: `https://site.test/?p=${id}`, status: input.status };
    }),
    // Not saved on the site since it was sent. See lib/publishing/overwrite-guard.ts.
    readRemote: vi.fn(async () => ({ modifiedAt: "2020-01-01T00:00:00Z", hash: null, status: "publish", rawContent: null })),
    updatePost: vi.fn(async (_c: unknown, remoteId: string, input: { title: string; contentHtml: string; slug: string | null; status: string }) => {
      cms.calls.push(`update:${remoteId}`);
      cms.posts.set(remoteId, input);
      return { remoteId, remoteUrl: `https://site.test/?p=${remoteId}`, status: input.status };
    }),
    // The ownership lookup: WordPress's text search, returning stored content (lib/publishing/ownership.ts).
    searchPostsByMarker: vi.fn(async (_c: unknown, term: string) => {
      cms.calls.push(`search:${term}`);
      return [...cms.posts]
        .filter(([, post]) => post.contentHtml.includes(term))
        .map(([id, post]) => ({ remoteId: id, remoteUrl: `https://site.test/?p=${id}`, status: post.status, rawContent: post.contentHtml }));
    }),
  };
  return {
    getProvider: () => (cms.searchable ? provider : { ...provider, searchPostsByMarker: undefined }),
  };
});
const keyMock = vi.hoisted(() => ({ websiteId: "" }));
vi.mock("@/lib/plugin/keys", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/plugin/keys")>()),
  resolveIntegrationKey: vi.fn(async () => ({ keyId: "k", websiteId: keyMock.websiteId, organizationId: "o", websiteDomain: "host.test" })),
}));

import { GET as pluginArticles } from "@/app/api/plugin/articles/route";
import { POST as pluginPublished } from "@/app/api/plugin/published/route";
import { publishArticleJob } from "@/inngest/functions/publish-article";
import { publishDueDrafts } from "@/inngest/functions/scheduled-articles";
import { getAdminArticle } from "@/lib/admin/actions";
import { getArticle, listArticles, updateArticle } from "@/lib/articles/actions";
import { reviewHash } from "@/lib/articles/review";
import { approveArticle, reopenArticle } from "@/lib/backlinks/managed";
import { trialProgress, weeklySummary } from "@/lib/email/lifecycle-triggers";
import { confirmNotPublished, publishArticle } from "@/lib/publishing/actions";
import { writeControl } from "@/lib/publishing/controls";
import { claimDispatch, IN_FLIGHT_TIMEOUT_MS, OWN_PAGE_MESSAGE, settleDispatch } from "@/lib/publishing/dispatch";
import { ProviderError } from "@/lib/publishing/provider";

let test: TestDb;
const ADMIN = "admin@repget.test";

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(() => {
  cms.posts.clear();
  cms.calls.length = 0;
  cms.onUpload = null;
  cms.onCreate = null;
  cms.createError = null;
  cms.searchable = true;
  cms.uploads.length = 0;
  cms.media = null;
  cms.refuseUpload = null;
  cms.library.clear();
  inngestMock.send.mockClear();
});

afterEach(async () => {
  await test.db.delete(platformControls);
});

const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

/**
 * Inngest's replay: a step that finished is not run again - its recorded
 * result is returned - and a step that threw runs again on the next attempt.
 * Shared across attempts of one run.
 */
function replayingSteps() {
  const done = new Map<string, unknown>();
  return {
    run: async (id: string, fn: () => unknown) => {
      if (done.has(id)) return done.get(id);
      const result = await fn();
      done.set(id, result);
      return result;
    },
  };
}

async function scene(options: { reviewed?: boolean; plannedFor?: Date | null; autoPublish?: boolean; image?: boolean; slug?: string | null } = {}) {
  const { orgId, websiteId } = await seedWebsite(test);
  const domain = `d-${randomUUID().slice(0, 8)}.test`;
  await test.db
    .update(websites)
    .set({ ...NEW_SITE_DEFAULTS, url: `https://${domain}`, domain, autoPublish: options.autoPublish ?? true, poweredByLink: false })
    .where(eq(websites.id, websiteId));
  await test.db.insert(networkSites).values({ websiteId, acceptingLinks: true, monthlyCap: 3 });
  const [integration] = await test.db.insert(integrations).values({ websiteId, kind: "wordpress", status: "connected" }).returning();
  cms.integrationId = integration.id;
  // An earlier article went out already, so the first-article rule is spent.
  await test.db.update(websites).set({ firstArticleSentAt: new Date() }).where(eq(websites.id, websiteId));
  let calendarItemId: string | null = null;
  if (options.plannedFor !== undefined && options.plannedFor !== null) {
    const [item] = await test.db.insert(calendarItems).values({ websiteId, title: "Planned", scheduledFor: options.plannedFor }).returning();
    calendarItemId = item.id;
  }
  const [post] = await test.db
    .insert(articles)
    .values({
      websiteId,
      calendarItemId,
      title: "Wedding films",
      slug: options.slug === undefined ? `wedding-films-${randomUUID().slice(0, 6)}` : options.slug,
      status: "draft",
      bodyHtml: "<p>Wedding films last for decades.</p>",
      imageUrl: options.image ? "https://storage.test/header.jpg" : null,
      imageAlt: options.image ? "A couple" : null,
      reviewStatus: options.reviewed ? "pending" : null,
    })
    .returning();
  return { orgId, websiteId, post };
}

async function approve(articleId: string) {
  const [row] = await test.db.select().from(articles).where(eq(articles.id, articleId));
  await approveArticle({ articleId, expectedVersion: row.reviewVersion, expectedHash: reviewHash(row), actorEmail: ADMIN });
}

type Job = { handler: (ctx: unknown) => Promise<unknown> };
function run(
  s: { orgId: string; websiteId: string; post: { id: string } },
  steps = replayingSteps(),
  data: Record<string, unknown> = {},
) {
  return (publishArticleJob as unknown as Job).handler({
    event: { id: `evt-${randomUUID()}`, data: { articleId: s.post.id, websiteId: s.websiteId, organizationId: s.orgId, status: "publish", trigger: "manual", ...data } },
    step: steps,
    logger,
  });
}

async function dispatches(articleId: string) {
  return test.db.select().from(publicationDispatches).where(eq(publicationDispatches.articleId, articleId)).orderBy(publicationDispatches.claimedAt);
}

function asMember(userId: string, orgId: string) {
  state.session = { user: { id: userId, email: `${userId}@example.test`, emailVerified: true }, session: { id: `s_${userId}`, activeOrganizationId: orgId } };
}

/* ------------------------------------------------------------------------ */

describe("an approval or revision that changes after preparation", () => {
  it("approved, then edited during the image upload: nothing is sent", async () => {
    const s = await scene({ reviewed: true, image: true });
    await approve(s.post.id);
    // The customer saves an edit while the job is uploading the image.
    cms.onUpload = async () => {
      cms.onUpload = null;
      await test.db.transaction(async (tx) => {
        const { lockForEdit } = await import("@/lib/publishing/dispatch");
        const { syncApproval } = await import("@/lib/articles/review");
        await lockForEdit(tx, s.post.id);
        await tx.update(articles).set({ bodyHtml: "<p>Edited after approval.</p>" }).where(eq(articles.id, s.post.id));
        await syncApproval(s.post.id, tx);
      });
    };
    await expect(run(s)).resolves.toEqual({ held: "pending_review" });
    expect(cms.calls).toEqual(["upload"]);
    expect(await dispatches(s.post.id)).toEqual([]);
  });

  it("approved, then reopened by an administrator during the image upload: nothing is sent", async () => {
    const s = await scene({ reviewed: true, image: true });
    await approve(s.post.id);
    cms.onUpload = async () => {
      cms.onUpload = null;
      const [row] = await test.db.select().from(articles).where(eq(articles.id, s.post.id));
      await reopenArticle({ articleId: s.post.id, expectedVersion: row.reviewVersion, actorEmail: ADMIN });
    };
    await expect(run(s)).resolves.toEqual({ held: "pending_review" });
    expect(cms.calls).toEqual(["upload"]);
  });

  it("an unreviewed article edited mid-job is not sent stale - a fresh job is queued for the new revision", async () => {
    const s = await scene({ image: true });
    cms.onUpload = async () => {
      cms.onUpload = null;
      await test.db.update(articles).set({ title: "A newer title" }).where(eq(articles.id, s.post.id));
    };
    await expect(run(s)).resolves.toEqual({ held: "revision_changed" });
    expect(cms.calls).toEqual(["upload"]);
    const requeued = inngestMock.send.mock.calls.flat() as Array<{ name: string; data: Record<string, unknown> }>;
    expect(requeued).toEqual([expect.objectContaining({ name: "article/publish.requested", data: expect.objectContaining({ articleId: s.post.id, trigger: "manual" }) })]);
    // The fresh job sends the new revision.
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });
    expect([...cms.posts.values()].map((p) => p.title)).toEqual(["A newer title"]);
  });

  it("a failed send retried after a reopen, with the earlier steps replayed from cache: the retry sends nothing", async () => {
    const s = await scene({ reviewed: true });
    await approve(s.post.id);
    const steps = replayingSteps();
    cms.createError = new ProviderError("Sorry, you are not allowed to publish", "permission", 403);
    await expect(run(s, steps)).rejects.toThrow(/not allowed/);
    // A refusal the site answered: provably nothing created, recorded as failed.
    expect((await dispatches(s.post.id)).map((d) => d.status)).toEqual(["failed"]);

    const [row] = await test.db.select().from(articles).where(eq(articles.id, s.post.id));
    await reopenArticle({ articleId: s.post.id, expectedVersion: row.reviewVersion, actorEmail: ADMIN });
    cms.createError = null;
    // Same run, next attempt: load-article and upload-image come from cache.
    await expect(run(s, steps)).resolves.toEqual({ held: "pending_review" });
    expect(cms.calls).toEqual(["create"]);
  });

  it("a failed send retried after the text changed: the old prepared HTML is never sent", async () => {
    const s = await scene();
    const steps = replayingSteps();
    cms.createError = new ProviderError("Bad Gateway", "unknown", 422);
    await expect(run(s, steps)).rejects.toThrow();
    await test.db.update(articles).set({ bodyHtml: "<p>Corrected text.</p>" }).where(eq(articles.id, s.post.id));
    cms.createError = null;
    cms.posts.clear();
    await expect(run(s, steps)).resolves.toEqual({ held: "revision_changed" });
    expect(cms.posts.size).toBe(0);
  });
});

describe("the schedule is checked at dispatch, for automatic sends", () => {
  it("a planned date moved later after the release was queued: held until the day", async () => {
    const s = await scene({ plannedFor: new Date(Date.now() - 86_400_000) });
    const steps = replayingSteps();
    // Queued automatically for today; the customer then moves the date.
    const [item] = await test.db.select({ id: articles.calendarItemId }).from(articles).where(eq(articles.id, s.post.id));
    await test.db.update(calendarItems).set({ scheduledFor: new Date(Date.now() + 3 * 86_400_000) }).where(eq(calendarItems.id, item.id!));
    await expect(run(s, steps, { trigger: "automatic" })).resolves.toEqual({ held: "not_due" });
    expect(cms.calls).toEqual([]);
  });

  it("automatic publishing switched off before dispatch: held", async () => {
    const s = await scene();
    await test.db.update(websites).set({ autoPublish: false }).where(eq(websites.id, s.websiteId));
    await expect(run(s, replayingSteps(), { trigger: "automatic" })).resolves.toEqual({ held: "auto_publish_off" });
  });

  it("a Publish press is the customer's decision: no date rule, but the gate still applies", async () => {
    const s = await scene({ plannedFor: new Date(Date.now() + 5 * 86_400_000), autoPublish: false });
    await expect(run(s, replayingSteps(), { trigger: "manual" })).resolves.toMatchObject({ status: "publish" });
    const reviewed = await scene({ reviewed: true });
    await expect(run(reviewed, replayingSteps(), { trigger: "manual" })).resolves.toEqual({ held: "pending_review" });
  });

  it("an event from the previous build (no trigger) gets the strict automatic rule, never a press's - and the gate", async () => {
    // Nothing says whether a person pressed Publish or a schedule queued it.
    const s = await scene({ plannedFor: new Date(Date.now() + 5 * 86_400_000) });
    await expect(run(s, replayingSteps(), { trigger: undefined })).resolves.toEqual({ held: "not_due" });
    const due = await scene({ plannedFor: new Date(Date.now() - 86_400_000) });
    await expect(run(due, replayingSteps(), { trigger: undefined })).resolves.toMatchObject({ status: "publish" });
    const reviewed = await scene({ reviewed: true });
    await expect(run(reviewed, replayingSteps(), { trigger: undefined })).resolves.toEqual({ held: "pending_review" });
  });
});

describe("one revision, one send", () => {
  it("two claims for the same article: one wins; a repeat of the sent revision sends nothing", async () => {
    const s = await scene();
    const claim = () =>
      claimDispatch({ articleId: s.post.id, websiteId: s.websiteId, channel: "direct", trigger: "manual", requestedStatus: "publish" });
    const [a, b] = await Promise.all([claim(), claim()]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    const loser = (a.ok ? b : a) as { ok: false; reason: string };
    expect(loser.reason).toBe("in_flight");
    const winner = (a.ok ? a : b) as { ok: true; dispatchId: string };
    await settleDispatch(winner.dispatchId, { status: "sent", remoteId: "9", remoteUrl: "https://site.test/?p=9" });
    await expect(claim()).resolves.toEqual({ ok: false, reason: "already_sent" });
  });

  it("the job run twice for the same revision creates one post", async () => {
    const s = await scene();
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });
    await expect(run(s)).resolves.toEqual({ held: "already_sent" });
    expect(cms.calls).toEqual(["create"]);
  });

  it("a new revision of a published article is an update of the same post", async () => {
    const s = await scene();
    await run(s);
    await test.db.update(articles).set({ title: "Updated" }).where(eq(articles.id, s.post.id));
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });
    expect(cms.calls).toEqual(["create", "update:1"]);
  });
});

describe("edits wait while a revision is in flight", () => {
  it("a customer edit and an administrator reopen are refused mid-send, and allowed once it is settled", async () => {
    const s = await scene({ reviewed: true });
    await approve(s.post.id);
    const claim = await claimDispatch({ articleId: s.post.id, websiteId: s.websiteId, channel: "direct", trigger: "manual", requestedStatus: "publish" });
    if (!claim.ok) throw new Error(claim.reason);

    asMember("u_editor", s.orgId);
    const { member, user } = await import("@/lib/db/auth-tables");
    await test.db.insert(user).values({ id: "u_editor_" + s.orgId, name: "E", email: `${randomUUID()}@e.test`, emailVerified: true, createdAt: new Date(), updatedAt: new Date() });
    await test.db.insert(member).values({ id: `m_${randomUUID()}`, organizationId: s.orgId, userId: "u_editor_" + s.orgId, role: "owner", createdAt: new Date() });
    asMember("u_editor_" + s.orgId, s.orgId);
    await expect(updateArticle(s.websiteId, s.post.id, { title: "Too late" })).resolves.toEqual({
      ok: false,
      error: expect.stringMatching(/being delivered/),
    });
    const [row] = await test.db.select().from(articles).where(eq(articles.id, s.post.id));
    await expect(reopenArticle({ articleId: s.post.id, expectedVersion: row.reviewVersion, actorEmail: ADMIN })).rejects.toThrow(/can no longer be recalled/);
    expect(row.title).toBe("Wedding films");

    await settleDispatch(claim.dispatchId, { status: "sent", remoteId: "1", remoteUrl: "https://site.test/?p=1" });
    await expect(updateArticle(s.websiteId, s.post.id, { title: "After delivery" })).resolves.toEqual({ ok: true, data: null });
    const [after] = await test.db.select().from(articles).where(eq(articles.id, s.post.id));
    // Changed after approval: back in the review queue.
    expect(after).toMatchObject({ title: "After delivery", reviewStatus: "pending" });
  });

  it("a claim nobody settled stops blocking after the timeout, and its outcome is recorded as unknown", async () => {
    const s = await scene();
    const t0 = new Date();
    const claim = await claimDispatch({ articleId: s.post.id, websiteId: s.websiteId, channel: "direct", trigger: "manual", requestedStatus: "publish", now: t0 });
    expect(claim.ok).toBe(true);
    const later = new Date(t0.getTime() + IN_FLIGHT_TIMEOUT_MS + 1000);
    const again = await claimDispatch({ articleId: s.post.id, websiteId: s.websiteId, channel: "direct", trigger: "manual", requestedStatus: "publish", now: later, refuseAfterUncertain: true });
    expect(again).toEqual({ ok: false, reason: "uncertain_previous" });
    expect((await dispatches(s.post.id)).map((d) => d.status)).toEqual(["uncertain"]);
  });
});

describe("a send whose answer was lost", () => {
  it("is reconciled on the site before anything is created again", async () => {
    const s = await scene();
    const steps = replayingSteps();
    // The site created the post, but the answer never came back.
    cms.createError = new ProviderError("The site took too long to respond", "unreachable");
    await expect(run(s, steps)).rejects.toThrow(/too long/);
    expect((await dispatches(s.post.id)).map((d) => d.status)).toEqual(["uncertain"]);
    expect(cms.posts.size).toBe(1);

    cms.createError = null;
    await expect(run(s, steps)).resolves.toMatchObject({ status: "publish", remoteUrl: "https://site.test/?p=1" });
    // Found by its dispatch's marker - the same revision, so nothing is sent again, and no second post.
    expect(cms.calls.filter((c) => c === "create")).toHaveLength(1);
    expect(cms.posts.size).toBe(1);
    expect((await dispatches(s.post.id)).map((d) => d.status)).toEqual(["sent"]);
    const [row] = await test.db.select().from(articles).where(eq(articles.id, s.post.id));
    expect(row).toMatchObject({ status: "published", publishedUrl: "https://site.test/?p=1" });

    // A later revision is an UPDATE of that post.
    await test.db.update(articles).set({ title: "Revised" }).where(eq(articles.id, s.post.id));
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });
    expect(cms.calls).toContain("update:1");
    expect(cms.posts.size).toBe(1);
  });

  it("a lookup that finds nothing is not proof: nothing is created, and it stays uncertain for a later lookup or a person", async () => {
    const s = await scene();
    const steps = replayingSteps();
    cms.createError = new ProviderError("Bad gateway", "unknown", 502);
    await expect(run(s, steps)).rejects.toThrow();
    // A 5xx that did NOT create it - but nothing on our side can know that.
    cms.posts.clear();
    cms.createError = null;
    await expect(run(s, steps)).resolves.toEqual({ held: "uncertain_previous" });
    expect(cms.calls.filter((c) => c === "create")).toHaveLength(1);
    expect((await dispatches(s.post.id)).map((d) => [d.status, d.lookupResult])).toEqual([["uncertain", "none"]]);
  });

  it("a site that cannot be searched waits for a person; their confirmation allows a new attempt", async () => {
    const s = await scene();
    cms.searchable = false;
    cms.createError = new ProviderError("connection reset", "unreachable");
    await expect(run(s)).rejects.toThrow();
    cms.createError = null;
    await expect(run(s)).resolves.toEqual({ held: "uncertain_previous" });
    const [held] = await test.db.select({ error: articles.error }).from(articles).where(eq(articles.id, s.post.id));
    expect(held.error).toMatch(/may already exist/);

    const { member, user } = await import("@/lib/db/auth-tables");
    const uid = `u_${randomUUID().slice(0, 8)}`;
    await test.db.insert(user).values({ id: uid, name: "E", email: `${uid}@e.test`, emailVerified: true, createdAt: new Date(), updatedAt: new Date() });
    await test.db.insert(member).values({ id: `m_${randomUUID()}`, organizationId: s.orgId, userId: uid, role: "owner", createdAt: new Date() });
    asMember(uid, s.orgId);
    await expect(confirmNotPublished(s.websiteId, s.post.id)).resolves.toEqual({ ok: true, data: null });
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });
  });
});

/** Makes the signed-in customer an owner of the workspace. */
async function signInAsOwner(orgId: string) {
  const { member, user } = await import("@/lib/db/auth-tables");
  const uid = `u_${randomUUID().slice(0, 8)}`;
  await test.db.insert(user).values({ id: uid, name: "E", email: `${uid}@e.test`, emailVerified: true, createdAt: new Date(), updatedAt: new Date() });
  await test.db.insert(member).values({ id: `m_${randomUUID()}`, organizationId: orgId, userId: uid, role: "owner", createdAt: new Date() });
  asMember(uid, orgId);
}

describe("an article its owner published on the website themselves (client, 16 Dec 2026)", () => {
  /** Found live by the daily check: address and first-live date, the status left as it was. */
  const seenLive = (articleId: string, url: string) =>
    test.db.update(articles).set({ publishedUrl: url, firstLiveAt: new Date(Date.now() + 1000) }).where(eq(articles.id, articleId));

  it("delivered as a draft and published by hand: shown as published everywhere, and a press updates that same post", async () => {
    const s = await scene({ autoPublish: false });
    await expect(run(s, replayingSteps(), { status: "draft" })).resolves.toMatchObject({ status: "draft" });
    expect(cms.calls).toEqual(["create"]);
    await signInAsOwner(s.orgId);
    const asAdmin = async () => {
      const customer = state.session;
      state.session = { user: { id: "u_admin", email: ADMIN, emailVerified: true }, session: { id: "s_admin", activeOrganizationId: null } };
      const status = (await getAdminArticle(s.post.id))?.status;
      state.session = customer;
      return status;
    };
    const shown = async () => ({
      list: (await listArticles(s.websiteId))[0].status,
      page: (await getArticle(s.websiteId, s.post.id))?.status,
      trial: (await trialProgress(s.websiteId)).articlesLive,
      week: (await weeklySummary(s.orgId, new Date(Date.now() + 5000))).liveArticles,
      admin: await asAdmin(),
    });
    // The WordPress draft has an address already: that alone says nothing.
    expect((await test.db.select({ url: articles.publishedUrl }).from(articles).where(eq(articles.id, s.post.id)))[0].url).toBeTruthy();
    expect(await shown()).toMatchObject({ trial: 0, week: 0, admin: "draft" });

    await seenLive(s.post.id, "https://site.test/wedding-films/");
    expect(await shown()).toEqual({ list: "published", page: "published", trial: 1, week: 1, admin: "published" });

    // Edited here and pressed: the same post, never a second one, and it stays public.
    await test.db.update(articles).set({ bodyHtml: "<p>Wedding films, edited.</p>" }).where(eq(articles.id, s.post.id));
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });
    expect(cms.calls.filter((call) => call === "create")).toHaveLength(1);
    expect(cms.calls.at(-1)).toBe("update:1");
    expect(cms.posts.get("1")).toMatchObject({ status: "publish" });
  });

  it("nothing automatic sends it as a draft again: that would take the owner's page offline", async () => {
    const s = await scene({ plannedFor: new Date(Date.now() - 86_400_000) });
    await run(s, replayingSteps(), { status: "draft" });
    await seenLive(s.post.id, "https://site.test/wedding-films/");
    await test.db.update(articles).set({ bodyHtml: "<p>Rewritten.</p>" }).where(eq(articles.id, s.post.id));
    const calls = cms.calls.length;
    await test.db.update(websites).set({ publishAs: "draft" }).where(eq(websites.id, s.websiteId));
    await expect(run(s, replayingSteps(), { trigger: "automatic", status: "draft" })).resolves.toEqual({ held: "owner_published" });
    expect(cms.calls).toHaveLength(calls);
    // The release does not queue it every day either.
    expect(await publishDueDrafts()).toBe(0);
  });

  it("copied by hand and never delivered: no send may make a second post, a press included, and the press says why", async () => {
    const s = await scene({ plannedFor: new Date(Date.now() - 86_400_000) });
    await seenLive(s.post.id, "https://site.test/my-own-page/");
    await expect(run(s)).resolves.toEqual({ held: "owner_published" });
    await expect(run(s, replayingSteps(), { trigger: "automatic" })).resolves.toEqual({ held: "owner_published" });
    expect(cms.posts.size).toBe(0);
    expect(await publishDueDrafts()).toBe(0);
    await signInAsOwner(s.orgId);
    await expect(publishArticle(s.websiteId, s.post.id, "publish")).resolves.toEqual({ ok: false, error: OWN_PAGE_MESSAGE });
  });

  it("a post RepGet itself published is updated as before after a rewrite", async () => {
    const s = await scene();
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });
    await test.db.update(articles).set({ status: "draft", bodyHtml: "<p>Rewritten.</p>" }).where(eq(articles.id, s.post.id));
    await expect(run(s, replayingSteps(), { trigger: "automatic" })).resolves.toMatchObject({ status: "publish" });
    expect(cms.calls).toEqual(["create", "update:1"]);
  });
});

describe("the publication freeze", () => {
  it("holds direct sends, the plugin feed and the scheduled release", async () => {
    const s = await scene({ plannedFor: new Date(Date.now() - 86_400_000) });
    await writeControl("publication_freeze", true, { reason: "rollback", actor: ADMIN });

    await expect(run(s, replayingSteps(), { trigger: "automatic" })).resolves.toEqual({ held: "frozen" });
    expect(await publishDueDrafts()).toBe(0);
    keyMock.websiteId = s.websiteId;
    await test.db.insert(integrationKeys).values({ websiteId: s.websiteId, keyHash: randomUUID(), keyPrefix: "seo_x" });
    const feed = await (await pluginArticles(new NextRequest("https://app.test/api/plugin/articles", { headers: { "x-integration-key": "seo_k" } }))).json();
    expect(feed.articles).toEqual([]);
    expect(cms.calls).toEqual([]);

    await writeControl("publication_freeze", false, { reason: "done", actor: ADMIN });
    await expect(run(s, replayingSteps(), { trigger: "automatic" })).resolves.toMatchObject({ status: "publish" });
  });
});

describe("the plugin hand-over", () => {
  async function pluginScene() {
    const s = await scene({ plannedFor: new Date(Date.now() - 86_400_000) });
    // Plugin sites have no direct connection.
    await test.db.delete(integrations).where(eq(integrations.websiteId, s.websiteId));
    await test.db.insert(integrationKeys).values({ websiteId: s.websiteId, keyHash: randomUUID(), keyPrefix: "seo_x" });
    keyMock.websiteId = s.websiteId;
    return s;
  }
  const poll = async () =>
    (await (await pluginArticles(new NextRequest("https://app.test/api/plugin/articles", { headers: { "x-integration-key": "seo_k" } }))).json()) as {
      articles: Array<{ id: string; title: string; html: string }>;
    };
  const ack = (body: Record<string, unknown>) =>
    pluginPublished(new NextRequest("https://app.test/api/plugin/published", { method: "POST", headers: { "x-integration-key": "seo_k" }, body: JSON.stringify(body) }));

  it("is a dispatch: in flight until acknowledged, edits wait, and the acknowledgement settles it", async () => {
    const s = await pluginScene();
    const first = await poll();
    expect(first.articles.map((a) => a.id)).toEqual([s.post.id]);
    expect((await dispatches(s.post.id)).map((d) => [d.channel, d.status])).toEqual([["plugin", "in_flight"]]);
    // Not handed out twice while the plugin works on it.
    expect((await poll()).articles).toEqual([]);

    await ack({ articleId: s.post.id, url: "https://site.test/wedding-films/", remoteId: 44, status: "publish" });
    expect((await dispatches(s.post.id)).map((d) => [d.status, d.remoteId])).toEqual([["sent", "44"]]);
  });

  it("an unacknowledged hand-over is offered again after the timeout, under the same dispatch for an older plugin", async () => {
    const s = await pluginScene();
    await poll();
    await test.db
      .update(publicationDispatches)
      .set({ claimedAt: new Date(Date.now() - IN_FLIGHT_TIMEOUT_MS - 60_000) })
      .where(eq(publicationDispatches.articleId, s.post.id));
    expect((await poll()).articles.map((a) => a.id)).toEqual([s.post.id]);
    // A pre-1.6 plugin reports by article only: the same revision stays one hand-over.
    expect((await dispatches(s.post.id)).map((d) => [d.status, d.protocol])).toEqual([["in_flight", "plugin_legacy"]]);
  });

  it("sends the revision it claimed: an article held for review is not handed over", async () => {
    const s = await pluginScene();
    await test.db.update(articles).set({ reviewStatus: "pending" }).where(eq(articles.id, s.post.id));
    expect((await poll()).articles).toEqual([]);
    await approve(s.post.id);
    const [row] = await test.db.select().from(articles).where(eq(articles.id, s.post.id));
    const [sent] = (await poll()).articles;
    expect(sent.title).toBe(row.title);
    const [d] = await test.db.select().from(publicationDispatches).where(and(eq(publicationDispatches.articleId, s.post.id), eq(publicationDispatches.status, "in_flight")));
    expect(d.revisionHash).toBe(reviewHash(row));
  });
});

describe("the record of what was sent", () => {
  it("every send records its revision, and the published log names the post", async () => {
    const s = await scene();
    await run(s);
    const [d] = await dispatches(s.post.id);
    const [row] = await test.db.select().from(articles).where(eq(articles.id, s.post.id));
    expect(d).toMatchObject({ status: "sent", channel: "direct", trigger: "manual", revisionHash: reviewHash(row), remoteId: "1" });
    const logs = await test.db.select().from(publishLogs).where(eq(publishLogs.articleId, s.post.id));
    expect(logs.map((l) => [l.status, l.remoteId])).toEqual([["published", "1"]]);
  });
});

describe("pictures inside the article (client, 2026-10-16)", () => {
  const STORAGE = "https://store.test/storage/v1/object/public/article-images/";

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://store.test/");
    cms.media = (file) => ({ id: String(100 + cms.uploads.length), url: `https://site.test/wp-content/uploads/${file.filename}` });
  });
  afterEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  });

  async function pictured() {
    const s = await scene({ slug: "music-video-crew" });
    const a = `${STORAGE}${s.websiteId}/${s.post.id}/1791986572090-96wum8.jpg`;
    const b = `${STORAGE}${s.websiteId}/${s.post.id}/1791986573111-ab12cd.jpg`;
    const body = [
      `<h2>Roles</h2><p>Who does what.</p><img src="${a}" alt="Director coordinating a shoot" width="1280" height="720">`,
      `<h2>Budget</h2><p>What it costs.</p><img src="${b}" alt="">`,
      `<p>Their own photo:</p><img src="https://elsewhere.test/own.jpg" alt="Own">`,
    ].join("");
    await test.db.update(articles).set({ bodyHtml: body }).where(eq(articles.id, s.post.id));
    return { s, a, b };
  }

  it("a direct send uploads each RepGet picture, under a readable name, and the post points at the uploads", async () => {
    const { s, a, b } = await pictured();
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });

    expect(cms.uploads).toEqual([
      { filename: "director-coordinating-a-shoot.jpg", alt: "Director coordinating a shoot" },
      // No alt text: named after the article and the picture's place in it.
      { filename: "music-video-crew-2.jpg", alt: "" },
    ]);
    const [post] = [...cms.posts.values()];
    expect(post.contentHtml).not.toContain(STORAGE);
    expect(post.contentHtml).toContain('src="https://site.test/wp-content/uploads/director-coordinating-a-shoot.jpg"');
    expect(post.contentHtml).toContain('class="wp-image-101"');
    expect(post.contentHtml).toContain('src="https://site.test/wp-content/uploads/music-video-crew-2.jpg"');
    expect(post.contentHtml).toContain('class="wp-image-102"');
    // A picture that is not RepGet's is left as it is.
    expect(post.contentHtml).toContain('src="https://elsewhere.test/own.jpg"');
    // The stored article keeps RepGet's addresses: it is what RepGet shows and edits.
    const [row] = await test.db.select().from(articles).where(eq(articles.id, s.post.id));
    expect(row.bodyHtml).toContain(a);
    const [d] = await dispatches(s.post.id);
    expect(d.requestSnapshot).toMatchObject({
      pictures: {
        [a]: { id: "101", url: "https://site.test/wp-content/uploads/director-coordinating-a-shoot.jpg" },
        [b]: { id: "102", url: "https://site.test/wp-content/uploads/music-video-crew-2.jpg" },
      },
    });
  });

  it("the next send of the article points at the same uploads instead of uploading again", async () => {
    const { s } = await pictured();
    await run(s);
    expect(cms.uploads).toHaveLength(2);

    const [row] = await test.db.select().from(articles).where(eq(articles.id, s.post.id));
    await test.db.update(articles).set({ bodyHtml: `${row.bodyHtml}<p>A new closing line.</p>` }).where(eq(articles.id, s.post.id));
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });

    expect(cms.calls.filter((call) => call === "upload")).toHaveLength(2);
    expect(cms.calls).toContain("update:1");
    const updated = cms.posts.get("1");
    expect(updated?.contentHtml).toContain("A new closing line.");
    expect(updated?.contentHtml).not.toContain(STORAGE);
    expect(updated?.contentHtml).toContain('class="wp-image-101"');
    // ...and that send keeps them too, for the one after.
    const second = (await dispatches(s.post.id)).at(-1);
    expect(Object.keys((second?.requestSnapshot as { pictures?: object })?.pictures ?? {})).toHaveLength(2);
  });

  it("a picture the site refuses goes out as it was; the article is not held back", async () => {
    const { s, a, b } = await pictured();
    cms.refuseUpload = (file) => file.alt === "";
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });

    const [post] = [...cms.posts.values()];
    expect(post.contentHtml).not.toContain(`src="${a}"`);
    expect(post.contentHtml).toContain(`src="${b}"`);
    const [d] = await dispatches(s.post.id);
    expect(Object.keys((d.requestSnapshot as { pictures: object }).pictures)).toEqual([a]);
  });

  it("without picture storage nothing is uploaded and the text goes as it was", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const { s, a } = await pictured();
    await run(s);
    expect(cms.uploads).toEqual([]);
    expect([...cms.posts.values()][0].contentHtml).toContain(`src="${a}"`);
  });

  it("the plugin's check is told where RepGet keeps its pictures", async () => {
    const s = await scene();
    await test.db.delete(integrations).where(eq(integrations.websiteId, s.websiteId));
    await test.db.insert(integrationKeys).values({ websiteId: s.websiteId, keyHash: randomUUID(), keyPrefix: "seo_x" });
    keyMock.websiteId = s.websiteId;
    const feed = await (await pluginArticles(new NextRequest("https://app.test/api/plugin/articles", { headers: { "x-integration-key": "seo_k" } }))).json();
    expect(feed.storage).toEqual([STORAGE]);
  });
});

describe("the site's own photographs (client, 2026-10-20)", () => {
  /*
    "Use photos from my website": the article points at photographs already
    in the site's media library (lib/sites/library-media.ts). Nothing is
    uploaded again; the cover is set from its attachment and the pictures in
    the text carry the attachment's class.
  */
  const COVER = "https://site.test/wp-content/uploads/2024/05/couple-boat-lake-como.jpg";
  const INSIDE = "https://site.test/wp-content/uploads/2023/09/villa-ceremony.jpg";

  async function ownPictured(s: { websiteId: string; post: { id: string } }) {
    await test.db.insert(siteImages).values([
      { websiteId: s.websiteId, remoteId: 512, url: COVER, alt: "Couple on a boat", width: 1600, height: 1067 },
      { websiteId: s.websiteId, remoteId: 733, url: INSIDE, alt: "Villa ceremony", width: 1600, height: 1067 },
    ]);
    await test.db
      .update(articles)
      .set({
        imageUrl: COVER,
        imageAlt: "Coppia in barca sul lago",
        bodyHtml: `<h2>Villas</h2><p>Where to marry.</p><img src="${INSIDE}" alt="Cerimonia in villa" width="1600" height="1067"><p>Elsewhere:</p><img src="https://elsewhere.test/own.jpg" alt="Other">`,
      })
      .where(eq(articles.id, s.post.id));
  }

  it("the plugin is told which attachment the cover is, and the text's photograph carries its class", async () => {
    const s = await scene({ plannedFor: new Date(Date.now() - 86_400_000) });
    await test.db.delete(integrations).where(eq(integrations.websiteId, s.websiteId));
    await test.db.insert(integrationKeys).values({ websiteId: s.websiteId, keyHash: randomUUID(), keyPrefix: "seo_x" });
    keyMock.websiteId = s.websiteId;
    await ownPictured(s);

    const feed = (await (await pluginArticles(new NextRequest("https://app.test/api/plugin/articles", { headers: { "x-integration-key": "seo_k" } }))).json()) as {
      articles: Array<{ id: string; html: string; image: { url: string; alt: string; attachmentId?: number } | null }>;
    };
    const [sent] = feed.articles;
    expect(sent.image).toEqual({ url: COVER, alt: "Coppia in barca sul lago", attachmentId: 512 });
    expect(sent.html).toMatch(new RegExp(`<img src="${INSIDE}"[^>]*class="wp-image-733"`));
    // A picture that is not in the site's library is left as it is.
    expect(sent.html).toMatch(/<img src="https:\/\/elsewhere\.test\/own\.jpg"(?![^>]*wp-image-)[^>]*>/);
  });

  it("a cover that is not one of the site's photographs carries no attachment", async () => {
    const s = await scene({ plannedFor: new Date(Date.now() - 86_400_000), image: true });
    await test.db.delete(integrations).where(eq(integrations.websiteId, s.websiteId));
    await test.db.insert(integrationKeys).values({ websiteId: s.websiteId, keyHash: randomUUID(), keyPrefix: "seo_x" });
    keyMock.websiteId = s.websiteId;
    const feed = (await (await pluginArticles(new NextRequest("https://app.test/api/plugin/articles", { headers: { "x-integration-key": "seo_k" } }))).json()) as {
      articles: Array<{ image: Record<string, unknown> | null }>;
    };
    expect(feed.articles[0].image).toEqual({ url: "https://storage.test/header.jpg", alt: "A couple" });
  });

  it("a direct send sets the cover from the site's own photograph, once the site confirms it has it - nothing is uploaded", async () => {
    const s = await scene();
    await ownPictured(s);
    // WordPress may answer with the other scheme: still the same picture.
    cms.library.set("512", COVER.replace("https:", "http:"));
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });

    expect(cms.uploads).toEqual([]);
    expect(cms.calls).toContain("find:512");
    const [post] = [...cms.posts.values()] as Array<{ contentHtml: string; featuredMediaId?: string | null }>;
    expect(post.featuredMediaId).toBe("512");
    expect(post.contentHtml).toMatch(new RegExp(`<img src="${INSIDE}"[^>]*class="wp-image-733"`));
    // Only uploads are kept with the send: the site's own photographs are not copies.
    const [d] = await dispatches(s.post.id);
    expect((d.requestSnapshot as { pictures?: object }).pictures ?? {}).toEqual({});
  });

  it("a photograph the site no longer has is uploaded as before, so the post is never refused", async () => {
    const s = await scene();
    await ownPictured(s);
    await expect(run(s)).resolves.toMatchObject({ status: "publish" });

    expect(cms.calls).toContain("find:512");
    expect(cms.uploads).toHaveLength(1);
    const [post] = [...cms.posts.values()] as Array<{ featuredMediaId?: string | null }>;
    expect(post.featuredMediaId).toBe("m1");
  });
});

describe("translations (client, 2026-10-20)", () => {
  /*
    The article in another of the website's languages (lib/articles/
    translations.ts): delivered by the plugin 1.9.0+ only, once the original
    is live, and never by a direct connection, which would make it one more
    post in the site's main language.
  */
  async function translated(options: { originalLive?: boolean } = {}) {
    const s = await scene();
    if (options.originalLive !== false) {
      await test.db.update(articles).set({ status: "published", publishedUrl: "https://site.test/wedding-films/" }).where(eq(articles.id, s.post.id));
    }
    const [translation] = await test.db
      .insert(articles)
      .values({ websiteId: s.websiteId, translationOf: s.post.id, languageCode: "it", title: "Film di matrimonio", slug: "film-di-matrimonio", status: "draft", bodyHtml: "<p>I film di matrimonio durano decenni.</p>" })
      .returning();
    return { s, translation };
  }
  async function asPluginSite(websiteId: string) {
    await test.db.delete(integrations).where(eq(integrations.websiteId, websiteId));
    await test.db.insert(integrationKeys).values({ websiteId, keyHash: randomUUID(), keyPrefix: "seo_x" });
    keyMock.websiteId = websiteId;
  }
  const poll = async (version: string) =>
    (await (await pluginArticles(new NextRequest("https://app.test/api/plugin/articles", { headers: { "x-integration-key": "seo_k", "x-repget-plugin-version": version } }))).json()) as {
      articles: Array<{ id: string; translationOf?: string; language?: string }>;
    };

  it("the plugin 1.9.0 is handed it once the original is live, with the original and the language", async () => {
    const { s, translation } = await translated();
    await asPluginSite(s.websiteId);
    const feed = await poll("1.9.0");
    expect(feed.articles).toEqual([expect.objectContaining({ id: translation.id, translationOf: s.post.id, language: "it" })]);
  });

  it("an older plugin never is: it would publish it in the site's main language", async () => {
    const { s } = await translated();
    await asPluginSite(s.websiteId);
    expect((await poll("1.8.0")).articles).toEqual([]);
    expect(await dispatches(s.post.id)).toEqual([]);
  });

  it("not before the original is live", async () => {
    const { s, translation } = await translated({ originalLive: false });
    await asPluginSite(s.websiteId);
    const feed = await poll("1.9.0");
    // The original goes; its translation waits for it.
    expect(feed.articles.map((a) => a.id)).toEqual([s.post.id]);
    expect(feed.articles.map((a) => a.id)).not.toContain(translation.id);
  });

  it("the plugin's WPML languages are kept for the website, to offer each in Article Settings", async () => {
    const { s } = await translated();
    await asPluginSite(s.websiteId);
    await pluginArticles(new NextRequest("https://app.test/api/plugin/articles", { headers: { "x-integration-key": "seo_k", "x-repget-plugin-version": "1.9.0", "x-repget-languages": "en,it,es" } }));
    const [site] = await test.db.select({ languages: websites.pluginLanguages }).from(websites).where(eq(websites.id, s.websiteId));
    expect(site.languages).toEqual(["en", "it", "es"]);
  });

  it("a direct connection holds it: nothing is created on the site", async () => {
    const { s, translation } = await translated();
    await expect(run({ ...s, post: translation })).resolves.toMatchObject({ held: "translation_needs_plugin" });
    expect(cms.posts.size).toBe(0);
  });
});
