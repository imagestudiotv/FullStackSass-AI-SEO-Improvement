import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { adminAuditLog, blogProfiles, clubPosts, clubPostStats, clubPostUpvotes, clubProfiles, impactProjects, impactPublications, plans, subscriptions, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The Impact dashboard on a database made from the real migrations (0133
 * included): who may work on a project, how many a plan allows, what an
 * entered publication must be, that the dashboard and the public report show
 * the same numbers, and what YouTube's answer may and may not change. No
 * request leaves the computer: YouTube is a stand-in.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));
vi.mock("@/lib/admin/guard", () => ({ isAdminEmail: (email: string) => email.startsWith("boss") }));

import { interactions, socialOf, summary, total } from "./calc";
import { createProjectWithinPlan, impactAllowance, projectLimit } from "./limits";
import { isCounted } from "./manage-types";
import { actorProject, addLinks, clearReport, countArticleClick, decidePosts, deleteProject, publishProject, readManageProject, recordBrief, readyBrief, removeRow, saveBrief, saveCommitments, saveProject, saveResults, saveRow, setInReport, trackArticle, type Actor, type RowFields } from "./manage";
import { isSharedEvidence, readOwnReport, readPublicReport } from "./report";
import { snapshotProject } from "./snapshots";
import { fetchVideos, refreshProjectVideos, refreshVideoBatch } from "./youtube";

let test: TestDb;
const NOW = new Date("2026-12-20T12:00:00Z");
const tag = () => randomUUID().slice(0, 8);
/** The same day, a moment later each time, so rows keep the order they were added in. */
let moments = 0;
const tick = () => new Date(NOW.getTime() + (moments += 100));

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
}, 240_000);

type Account = { actor: Actor; orgId: string };

async function account(email?: string): Promise<Account> {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: email ?? `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: NOW });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: NOW });
  return { actor: { userId, admin: null }, orgId };
}

async function subscribe(who: Account, tier: string, status = "active") {
  await test.db.insert(plans).values({ name: tier, tier, priceCents: 100, articleLimit: 1, keywordLimit: 1, siteLimit: 1, monthlyCredits: 1 }).onConflictDoNothing();
  const [plan] = await test.db.select().from(plans).where(eq(plans.tier, tier)).limit(1);
  const domain = `${tag()}.example`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: who.orgId, url: `https://${domain}`, domain })
    .returning();
  await test.db.insert(subscriptions).values({ organizationId: who.orgId, websiteId: site.id, planId: plan.id, status });
}

const create = (who: Account, name = `Project ${tag()}`, networkTopic: string | null = null) =>
  createProjectWithinPlan({ userId: who.actor.userId, organizationId: who.orgId, project: { name, preparedBy: "Alpine Bakery", networkTopic }, now: NOW });

async function project(who: Account, topic: string | null = null) {
  const [row] = await test.db
    .insert(impactProjects)
    .values({ organizationId: who.orgId, name: "Bread week", preparedBy: "Alpine Bakery", slug: `p-${tag()}`, reportReference: `RGI-${tag()}`, networkTopic: topic, visibility: "public", publishedAt: NOW })
    .returning();
  return row;
}

const fields = (more: Partial<RowFields> = {}): RowFields => ({ url: `https://www.instagram.com/p/${tag()}/`, channel: "instagram", publisher: "Alpine Bakery", title: "Fresh bread", relationship: "owned", counts: ["", "", "", "", ""], recordedOn: "2026-12-19", inReport: true, ...more });

async function networkProfile(orgId: string | null, blogProfileId: string | null = null) {
  const handle = `biz-${tag()}`;
  const [row] = await test.db
    .insert(clubProfiles)
    .values({ organizationId: orgId, blogProfileId, handle, businessName: `Biz ${handle}`, websiteUrl: `https://${handle}.example` })
    .returning();
  return row;
}
async function networkPost(profileId: string, body: string, views = 0) {
  const [row] = await test.db.insert(clubPosts).values({ profileId, body, createdAt: new Date("2026-12-18T10:00:00Z") }).returning();
  if (views) await test.db.insert(clubPostStats).values({ postId: row.id, day: "2026-12-18", impressions: views });
  return row;
}

const look = async (who: Account, id: string) => (await readManageProject(who.actor, id, undefined, tick()))!.project;

describe("whose project it is", () => {
  it("answers not_found to everybody else, for every change", async () => {
    const [owner, stranger] = [await account(), await account()];
    const mine = await project(owner);
    const added = await saveRow(owner.actor, mine.id, null, fields(), undefined, tick());
    expect(added.ok).toBe(true);
    const ref = { recordId: added.ok ? added.id : "" };
    const answers = await Promise.all([
      saveProject(stranger.actor, mine.id, { name: "Mine now", preparedBy: "X" }),
      publishProject(stranger.actor, mine.id, false),
      saveRow(stranger.actor, mine.id, null, fields()),
      saveRow(stranger.actor, mine.id, ref, fields()),
      addLinks(stranger.actor, mine.id, { publisher: "X", relationship: "owned", urls: "https://example.com/a" }),
      setInReport(stranger.actor, mine.id, ref, false),
      removeRow(stranger.actor, mine.id, ref),
      clearReport(stranger.actor, mine.id),
      decidePosts(stranger.actor, mine.id, "pending", "approved"),
      saveCommitments(stranger.actor, mine.id, { instagram: 1 }),
      saveResults(stranger.actor, mine.id, { visits: 1, note: "x" }),
      trackArticle(stranger.actor, mine.id, { source: "https://example.com/a", relationship: "mention" }),
      saveBrief(stranger.actor, mine.id, null, { kind: "pitch", title: "x", audience: "x", targetUrl: "https://example.com", body: "x", sources: [] }),
      deleteProject(stranger.actor, mine.id),
      deleteProject(stranger.actor, "nonsense"),
    ]);
    expect(answers.every((answer) => !answer.ok && answer.error === "not_found")).toBe(true);
    expect(await readManageProject(stranger.actor, mine.id)).toBeNull();
    expect((await look(owner, mine.id)).rows).toHaveLength(1);
  });

  it("does not reach another project's row through one's own project", async () => {
    const owner = await account();
    const [one, two] = [await project(owner), await project(owner)];
    const added = await saveRow(owner.actor, one.id, null, fields(), undefined, tick());
    const ref = { recordId: added.ok ? added.id : "" };
    expect(await removeRow(owner.actor, two.id, ref)).toEqual({ ok: false, error: "not_found" });
    expect(await saveRow(owner.actor, two.id, ref, fields())).toEqual({ ok: false, error: "not_found" });
    // Evidence of another project cannot be named either.
    expect(await saveRow(owner.actor, two.id, null, fields({ evidence: `/api/impact/evidence/${one.id}/${randomUUID()}.webp` }))).toEqual({ ok: false, error: "evidence" });
  });

  it("lets an administrator work anywhere, and writes that down", async () => {
    const owner = await account();
    const boss: Actor = { userId: (await account()).actor.userId, admin: { email: "boss@mail.test" } };
    const theirs = await project(owner);
    expect((await actorProject(boss, theirs.id))?.guest).toBe(true);
    expect((await saveRow(boss, theirs.id, null, fields(), undefined, tick())).ok).toBe(true);
    // A refused change is not a change.
    expect((await saveRow(boss, theirs.id, null, fields({ title: " " }), undefined, tick())).ok).toBe(false);
    const log = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, theirs.id));
    expect(log).toMatchObject([{ action: "impact.project_changed", actorEmail: "boss@mail.test", organizationId: owner.orgId }]);
    await publishProject(owner.actor, theirs.id, false);
    expect(await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, theirs.id))).toHaveLength(1);
  });
});

describe("how many projects a plan has", () => {
  it.each([
    ["starter", 1],
    ["grow", 5],
    ["grow_visibility", 5],
    ["scale", 20],
  ])("%s: %i", async (tier, limit) => {
    const who = await account();
    await subscribe(who, tier, tier === "grow" ? "trialing" : "active");
    expect(await projectLimit(who.orgId)).toBe(limit);
  });

  it("adds up the websites, and gives none without a paid plan", async () => {
    const who = await account();
    expect(await create(who)).toEqual({ ok: false, error: "plan" });
    await subscribe(who, "grow", "canceled");
    expect(await projectLimit(who.orgId)).toBe(0);
    await subscribe(who, "starter");
    await subscribe(who, "grow");
    expect(await projectLimit(who.orgId)).toBe(6);
  });

  it("counts a free Grow period as Grow while it runs", async () => {
    const who = await account();
    // The table another part of this release adds (0132); here with the columns this reads.
    await test.client.exec(`create table if not exists plan_grants (id uuid primary key default gen_random_uuid(), organization_id text, website_id uuid, domain text not null default 'x.example', tier text not null default 'grow', source text not null default 'admin', days integer not null default 7, starts_at timestamp not null, ends_at timestamp not null, stopped_at timestamp);`);
    const grant = (from: string, to: string, stopped: string | null = null) =>
      test.client.exec(`insert into plan_grants (organization_id, domain, tier, source, days, starts_at, ends_at, stopped_at) values ('${who.orgId}', 'x.example', 'grow', 'admin', 7, '${from}', '${to}', ${stopped ? `'${stopped}'` : "null"});`);
    await grant("2026-12-01", "2026-12-08");
    await grant("2026-12-18", "2026-12-25", "2026-12-19");
    expect(await projectLimit(who.orgId, undefined, tick())).toBe(0);
    await grant("2026-12-18", "2026-12-25");
    expect(await projectLimit(who.orgId, undefined, tick())).toBe(5);
    await subscribe(who, "scale");
    expect(await projectLimit(who.orgId, undefined, tick())).toBe(20);
  });

  it("has no limit for RepGet's own", async () => {
    const boss = await account(`boss-${tag()}@mail.test`);
    expect(await impactAllowance(boss.orgId)).toEqual({ limit: null, used: 0 });
    expect((await create(boss)).ok).toBe(true);
  });

  it("lets only one of two requests at once take the last place, and takes nothing away after a downgrade", async () => {
    const who = await account();
    await subscribe(who, "starter");
    const both = await Promise.all([create(who), create(who)]);
    expect(both.filter((answer) => answer.ok)).toHaveLength(1);
    expect(both.find((answer) => !answer.ok)).toEqual({ ok: false, error: "limit" });
    await test.db.update(subscriptions).set({ status: "canceled" }).where(eq(subscriptions.organizationId, who.orgId));
    const kept = both.find((answer) => answer.ok)!;
    const id = kept.ok ? kept.id : "";
    // Still theirs to work on and to publish; only a new one waits.
    expect((await saveRow(who.actor, id, null, fields(), undefined, tick())).ok).toBe(true);
    expect((await publishProject(who.actor, id, true)).ok).toBe(true);
    expect(await create(who)).toEqual({ ok: false, error: "plan" });
  });
});

describe("entering publications", () => {
  it("keeps what is empty as not known, and refuses what is not a number, a date or a public link", async () => {
    const who = await account();
    const mine = await project(who);
    const add = (more: Partial<RowFields>) => saveRow(who.actor, mine.id, null, fields(more), undefined, tick());
    expect(await add({ counts: ["0", "", "7", null, " "] })).toMatchObject({ ok: true });
    expect((await look(who, mine.id)).rows[0].counts).toEqual([0, null, 7, null, null]);
    for (const [more, error] of [
      [{ counts: ["-1"] }, "number"],
      [{ counts: ["1.5"] }, "number"],
      [{ counts: ["1e13"] }, "number"],
      [{ recordedOn: "2026-12-21" }, "date"],
      [{ recordedOn: "2026-02-30" }, "date"],
      [{ title: "  " }, "title"],
      [{ publisher: "" }, "publisher"],
      [{ url: "" }, "url"],
      [{ url: "javascript:alert(1)" }, "url"],
      [{ url: "ftp://example.com/a" }, "url"],
      [{ url: "http://localhost:3000/a" }, "url"],
      [{ url: "http://10.0.0.1/a" }, "url"],
      [{ url: "https://intranet/a" }, "url"],
      [{ url: "https://name:word@example.com/a" }, "url"],
      [{ url: "https://www.tiktok.com/@a/video/1" }, "channel"],
      [{ channel: "article", relationship: "repost", url: "https://paper.example/a" }, "article_repost"],
      [{ shareEvidence: true }, "evidence_missing"],
      [{ evidence: "http://stats.example/a" }, "evidence"],
      [{ evidence: "https://stats.example/a?access_token=abc" }, "evidence_secret"],
      [{ url: "https://www.instagram.com/p/same/", evidence: "https://instagram.com/p/same" }, "evidence_same"],
    ] as const) {
      expect(await add(more as Partial<RowFields>), JSON.stringify(more)).toMatchObject({ ok: false, error });
    }
  });

  it("adds a link once, however it is written, and keeps no secret in it", async () => {
    const who = await account();
    const mine = await project(who);
    const paste = (urls: string, more = {}) => addLinks(who.actor, mine.id, { publisher: "Alpine Bakery", relationship: "owned", urls, ...more }, undefined, tick());
    const first = await paste("https://www.youtube.com/watch?v=abcdefghijk&utm_source=mail\nyoutu.be/abcdefghijk https://youtube.com/shorts/abcdefghijk\nhttps://paper.example/bread-week?token=abc&page=2");
    expect(first).toMatchObject({ ok: true, skipped: 2, secret: true, youtube: 1 });
    const rows = (await look(who, mine.id)).rows;
    expect(rows.map((row) => [row.channel, row.url, row.inReport])).toEqual([
      ["youtube", "https://www.youtube.com/watch?v=abcdefghijk", false],
      ["article", "https://paper.example/bread-week?page=2", false],
    ]);
    expect(rows[1].title).toBe("Bread week");
    expect(await paste("https://youtube.com/live/abcdefghijk")).toEqual({ ok: false, error: "duplicate" });
    expect(await paste("https://one.example/a https://two.example")).toMatchObject({ ok: true });
    // One bad address: none of the paste goes in.
    expect(await paste("https://three.example/a http://192.168.0.1/b")).toMatchObject({ ok: false, error: "url", detail: "http://192.168.0.1/b" });
    expect(await paste(Array.from({ length: 51 }, (_, i) => `https://many.example/${i}`).join("\n"))).toEqual({ ok: false, error: "too_many" });
    expect((await look(who, mine.id)).rows).toHaveLength(4);
  });

  it("links a repost to its original, and keeps the original an original", async () => {
    const who = await account();
    const mine = await project(who);
    const original = await saveRow(who.actor, mine.id, null, fields({ title: "The oven" }), undefined, tick());
    const id = original.ok ? original.id : "";
    const repost = await saveRow(who.actor, mine.id, null, fields({ relationship: "repost", original: id, publisher: "Friends" }), undefined, tick());
    expect(repost.ok).toBe(true);
    expect((await look(who, mine.id)).rows[1]).toMatchObject({ originalId: id, original: "The oven" });
    expect(await saveRow(who.actor, mine.id, { recordId: id }, fields({ relationship: "repost" }), undefined, tick())).toEqual({ ok: false, error: "has_reposts" });
    expect(await saveRow(who.actor, mine.id, null, fields({ relationship: "repost", original: repost.ok ? repost.id : "" }), undefined, tick())).toEqual({ ok: false, error: "original" });
    await removeRow(who.actor, mine.id, { recordId: id }, undefined, tick());
    expect((await look(who, mine.id)).rows).toMatchObject([{ relationship: "repost", originalId: null, original: null }]);
  });

  it("takes shared evidence back when the numbers behind it change", async () => {
    const who = await account();
    const mine = await project(who);
    const row = fields({ counts: ["10"], evidence: `/api/impact/evidence/${mine.id}/${randomUUID()}.webp`, shareEvidence: true });
    const added = await saveRow(who.actor, mine.id, null, row, undefined, tick());
    const ref = { recordId: added.ok ? added.id : "" };
    expect((await readPublicReport(mine.slug, undefined, tick()))?.rows[0].evidenceUrl).toBe(row.evidence);
    expect(await isSharedEvidence(mine.id, row.evidence!)).toBe(true);
    expect(await saveRow(who.actor, mine.id, ref, { ...row, counts: ["20"] }, undefined, tick())).toMatchObject({ ok: true, review: true });
    expect((await readPublicReport(mine.slug, undefined, tick()))?.rows[0].evidenceUrl).toBeNull();
    expect(await isSharedEvidence(mine.id, row.evidence!)).toBe(false);
    // Looked at again, it is shared again; taken out of the report, nobody opens it.
    expect(await saveRow(who.actor, mine.id, ref, { ...row, counts: ["20"] }, undefined, tick())).toMatchObject({ ok: true, review: false });
    expect(await isSharedEvidence(mine.id, row.evidence!)).toBe(true);
    await setInReport(who.actor, mine.id, ref, false);
    expect(await isSharedEvidence(mine.id, row.evidence!)).toBe(false);
  });

  it("wants a source for business results, and a whole number for the plan", async () => {
    const who = await account();
    const mine = await project(who);
    expect(await saveResults(who.actor, mine.id, { visits: "12" })).toEqual({ ok: false, error: "note" });
    expect(await saveResults(who.actor, mine.id, { visits: "12", bookings: "", note: "Counted by hand" })).toEqual({ ok: true });
    expect(await saveCommitments(who.actor, mine.id, { instagram: "2", tiktok: "", article: "0" })).toEqual({ ok: true });
    expect(await saveCommitments(who.actor, mine.id, { instagram: "10000" })).toEqual({ ok: false, error: "number" });
    expect(await look(who, mine.id)).toMatchObject({ results: { visits: 12, inquiries: null, bookings: null, note: "Counted by hand" }, commitments: [{ channel: "instagram", agreed: 2 }] });
  });

  it("gives a project the address its owner wants, when it is free", async () => {
    const who = await account();
    const [one, two] = [await project(who), await project(who)];
    const address = `bread-${tag()}`;
    const save = (id: string, slug: string) => saveProject(who.actor, id, { name: "Bread", preparedBy: "Alpine", slug, networkTopic: "#Bread week!" });
    expect(await save(one.id, address)).toEqual({ ok: true, slug: address });
    expect(await save(two.id, address)).toEqual({ ok: false, error: "address_taken" });
    expect(await save(two.id, "verify")).toEqual({ ok: false, error: "address" });
    expect(await save(two.id, "../x")).toEqual({ ok: false, error: "address" });
    expect(await saveProject(who.actor, one.id, { name: "Bread", preparedBy: "Alpine", coverUrl: "https://elsewhere.example/a.jpg" })).toEqual({ ok: false, error: "cover" });
    expect((await look(who, one.id)).topic).toBe("Breadweek");
  });
});

describe("the dashboard and the public report", () => {
  it("show the same numbers, and only checked rows reach the report", async () => {
    const [who, other] = [await account(), await account()];
    const topic = `bread${tag()}`;
    const mine = await project(who, topic);
    const [own, theirs] = [await networkProfile(who.orgId), await networkProfile(other.orgId)];
    await networkPost(own.id, `Ours #${topic}`, 40);
    const waiting = await networkPost(theirs.id, `About them #${topic}`, 30);
    await networkPost(theirs.id, `Another #${topic}`, 5);
    for (const more of [
      { counts: ["100", "10", "1", "2", "3"] },
      { counts: ["50", "5", "", "1", ""], inReport: false },
      { counts: ["20", "2", "2", "9", ""], relationship: "repost" },
      { url: "https://paper.example/a", channel: "article", relationship: "mention", counts: ["700"] },
    ])
      expect((await saveRow(who.actor, mine.id, null, fields(more), undefined, tick())).ok).toBe(true);
    expect((await decidePosts(who.actor, mine.id, [waiting.id], "approved", undefined, tick())).ok).toBe(true);

    const { rows } = await look(who, mine.id);
    const report = (await readPublicReport(mine.slug, undefined, tick()))!;
    const shown = rows.filter((row) => row.approval === "approved" && row.inReport);
    expect(report.rows.map((row) => row.id)).toEqual(shown.map((row) => row.id));
    expect(summary(shown)).toEqual(summary(report.rows));
    expect(total(socialOf(report.rows), 0)).toBe(100 + 20 + 40 + 30);
    // The repost's 9 shares are in neither.
    expect(interactions(socialOf(report.rows))).toBe(10 + 1 + 2 + 3 + 2 + 2);
    // The workspace adds the private row, and leaves the post that waits out.
    expect(total(socialOf(rows.filter(isCounted)), 0)).toBe(100 + 20 + 40 + 30 + 50);
    expect(rows.filter((row) => row.approval === "pending")).toHaveLength(1);
    // Nothing private crosses over.
    expect(Object.keys(report.rows[0]).sort()).toEqual(["backlink", "channel", "counts", "credit", "evidenceUrl", "handle", "id", "original", "publisher", "recordedOn", "relationship", "source", "summary", "title", "url"]);
    // The daily total is the report's as well.
    await snapshotProject(mine, "2026-12-20", undefined, tick());
    expect((await look(who, mine.id)).trend).toEqual([{ day: "2026-12-20", views: 190 }]);
    await clearReport(who.actor, mine.id, undefined, tick());
    expect((await readPublicReport(mine.slug, undefined, tick()))?.rows).toEqual([]);
  });

  it("opens a private report for its own people and administrators only", async () => {
    const [who, other] = [await account(), await account()];
    const mine = await project(who);
    await publishProject(who.actor, mine.id, false);
    expect(await readPublicReport(mine.slug, undefined, tick())).toBeNull();
    expect(await readOwnReport(mine.slug, { userId: who.actor.userId, admin: false }, undefined, tick())).toMatchObject({ slug: mine.slug, ownerOnly: true });
    expect(await readOwnReport(mine.slug, { userId: other.actor.userId, admin: false }, undefined, tick())).toBeNull();
    expect(await readOwnReport(mine.slug, { userId: other.actor.userId, admin: true }, undefined, tick())).not.toBeNull();
  });
});

describe("RepGet Network posts", () => {
  it("count a person's upvote and not the daily round's, also from a team profile", async () => {
    const who = await account();
    const topic = `votes${tag()}`;
    const mine = await project(who, topic);
    const post = await networkPost((await networkProfile(who.orgId)).id, `#${topic}`);
    const [blogs] = [await Promise.all([0, 1].map(async () => (await test.db.insert(blogProfiles).values({ slug: `t-${tag()}`, name: "Team", ownerUserId: who.actor.userId }).returning())[0]))];
    const [handVote, roundVote] = [await networkProfile(null, blogs[0].id), await networkProfile(null, blogs[1].id)];
    await test.db.insert(clubPostUpvotes).values([
      { postId: post.id, userId: who.actor.userId, voterProfileId: handVote.id },
      { postId: post.id, userId: who.actor.userId, voterProfileId: roundVote.id, automatic: true },
    ]);
    expect((await look(who, mine.id)).rows[0].counts[1]).toBe(1);
  });

  it("linked by hand bring their own numbers without the hashtag, and hide instead of going away", async () => {
    const [who, other] = [await account(), await account()];
    const mine = await project(who);
    const post = await networkPost((await networkProfile(other.orgId)).id, "No hashtag at all", 12);
    const url = `https://www.repget.com/post/${post.id}`;
    expect(await addLinks(who.actor, mine.id, { publisher: "", relationship: "mention", urls: url, inReport: true }, undefined, tick())).toMatchObject({ ok: true });
    expect((await look(who, mine.id)).rows).toMatchObject([{ networkPostId: post.id, channel: "network", counts: [12, 0, 0, 0, 0], source: "automatic", relationship: "mention", inReport: true }]);
    expect(await addLinks(who.actor, mine.id, { publisher: "", relationship: "mention", urls: url }, undefined, tick())).toEqual({ ok: false, error: "duplicate" });
    expect(await addLinks(who.actor, mine.id, { publisher: "", relationship: "mention", urls: `https://www.repget.com/post/${randomUUID()}` }, undefined, tick())).toMatchObject({ ok: false, error: "network_post" });
    expect(await addLinks(who.actor, mine.id, { publisher: "", relationship: "mention", urls: "https://www.repget.com/network/trending" }, undefined, tick())).toMatchObject({ ok: false, error: "network_post" });
    await removeRow(who.actor, mine.id, { networkPostId: post.id }, undefined, tick());
    expect((await look(who, mine.id)).rows).toMatchObject([{ approval: "hidden", inReport: false }]);
    expect((await addLinks(who.actor, mine.id, { publisher: "", relationship: "mention", urls: url }, undefined, tick())).ok).toBe(true);
    expect((await look(who, mine.id)).rows).toMatchObject([{ approval: "approved" }]);
  });

  it("wait one by one or all together", async () => {
    const [who, other] = [await account(), await account()];
    const topic = `wait${tag()}`;
    const mine = await project(who, topic);
    const author = await networkProfile(other.orgId);
    const posts = [await networkPost(author.id, `#${topic} 1`), await networkPost(author.id, `#${topic} 2`), await networkPost(author.id, `#${topic} 3`)];
    expect(await decidePosts(who.actor, mine.id, [posts[0].id], "hidden", undefined, tick())).toEqual({ ok: true, count: 1 });
    expect(await decidePosts(who.actor, mine.id, "pending", "approved", undefined, tick())).toEqual({ ok: true, count: 2 });
    expect(await decidePosts(who.actor, mine.id, [randomUUID()], "approved", undefined, tick())).toEqual({ ok: false, error: "not_found" });
    expect((await look(who, mine.id)).rows.map((row) => row.approval).sort()).toEqual(["approved", "approved", "hidden"]);
  });
});

describe("articles, backlinks and briefs", () => {
  it("tracks an article once, and marks one that is there", async () => {
    const who = await account();
    const mine = await project(who);
    await saveRow(who.actor, mine.id, null, fields({ url: "https://paper.example/a", channel: "article", relationship: "mention" }), undefined, tick());
    const track = (source: string, more = {}) => trackArticle(who.actor, mine.id, { source, relationship: "mention", ...more }, undefined, tick());
    expect(await track("paper.example/a", { target: "https://alpine.example/bread" })).toMatchObject({ ok: true, added: false, inReport: true });
    expect(await track("https://paper.example/a")).toEqual({ ok: false, error: "tracked" });
    expect(await track("https://paper.example/b", { target: "https://www.paper.example/b/" })).toEqual({ ok: false, error: "target_same" });
    expect(await track("https://www.instagram.com/p/1/")).toEqual({ ok: false, error: "not_article" });
    expect(await track("https://magazine.example/the-best-bread.html")).toMatchObject({ ok: true, added: true, inReport: false });
    expect((await look(who, mine.id)).rows.map((row) => [row.title, row.publisher, row.backlink])).toEqual([
      ["Fresh bread", "Alpine Bakery", true],
      ["The best bread", "magazine.example", true],
    ]);
  });

  it("takes a brief from a draft to a recorded placement", async () => {
    const who = await account();
    const mine = await project(who);
    const article = await saveRow(who.actor, mine.id, null, fields({ url: "https://paper.example/a", channel: "article", relationship: "mention" }), undefined, tick());
    const source = article.ok ? article.id : "";
    const brief = { kind: "pitch", title: "Bread for a village", audience: "Food", targetUrl: "https://alpine.example/bread", body: "Why it matters.", sources: [source, randomUUID()] };
    expect(await saveBrief(who.actor, mine.id, null, { ...brief, targetUrl: "https://paper.example/a" }, undefined, tick())).toEqual({ ok: false, error: "target_same" });
    expect(await saveBrief(who.actor, mine.id, null, { ...brief, kind: "follow_up" }, undefined, tick())).toEqual({ ok: false, error: "follow_up" });
    const saved = await saveBrief(who.actor, mine.id, null, brief, undefined, tick());
    const id = saved.ok ? saved.id : "";
    expect((await look(who, mine.id)).briefs).toMatchObject([{ stage: "draft", sources: [source] }]);
    expect(await recordBrief(who.actor, mine.id, id, "https://magazine.example/x", undefined, tick())).toEqual({ ok: false, error: "not_found" });
    expect(await readyBrief(who.actor, mine.id, id)).toEqual({ ok: true });
    expect(await recordBrief(who.actor, mine.id, id, "https://alpine.example/bread/", undefined, tick())).toEqual({ ok: false, error: "live_url" });
    expect(await recordBrief(who.actor, mine.id, id, "https://paper.example/a", undefined, tick())).toEqual({ ok: false, error: "duplicate" });
    expect(await recordBrief(who.actor, mine.id, id, "https://magazine.example/x", undefined, tick())).toEqual({ ok: true });
    const after = await look(who, mine.id);
    expect(after.briefs).toMatchObject([{ stage: "recorded", liveUrl: "https://magazine.example/x" }]);
    expect(after.rows[1]).toMatchObject({ relationship: "placement", backlink: true, inReport: false, destinationUrl: "https://alpine.example/bread" });
  });

  it("counts an opened article from the report only while the report shows it", async () => {
    const [who, other] = [await account(), await account()];
    const mine = await project(who);
    const article = await saveRow(who.actor, mine.id, null, fields({ url: "https://paper.example/a", channel: "article", relationship: "mention" }), undefined, tick());
    const recordId = article.ok ? article.id : "";
    expect(await countArticleClick({ recordId, from: "report", actor: null })).toBe(true);
    expect(await countArticleClick({ recordId, from: "workspace", actor: null })).toBe(false);
    expect(await countArticleClick({ recordId, from: "workspace", actor: other.actor })).toBe(false);
    expect(await countArticleClick({ recordId, from: "workspace", actor: who.actor })).toBe(true);
    await setInReport(who.actor, mine.id, { recordId }, false);
    expect(await countArticleClick({ recordId, from: "report", actor: null })).toBe(false);
    expect((await look(who, mine.id)).rows[0]).toMatchObject({ reportClicks: 1, workspaceClicks: 1 });
  });
});

describe("YouTube", () => {
  beforeEach(() => vi.stubEnv("YOUTUBE_API_KEY", "test-key"));
  afterEach(() => vi.unstubAllEnvs());

  type Item = { id: string; title?: string; viewCount?: string; likeCount?: string; commentCount?: string };
  const youtube = (items: Item[], status = 200) =>
    vi.fn(async (...[]: Parameters<typeof fetch>) =>
      Response.json({ items: items.map(({ id, title, ...statistics }) => ({ id, snippet: { title }, statistics })) }, { status }),
    );

  const video = async (who: Account, projectId: string, id: string, counts: unknown[] = []) => {
    const added = await saveRow(who.actor, projectId, null, fields({ url: `https://youtu.be/${id}`, channel: "youtube", counts }), undefined, tick());
    return added.ok ? added.id : "";
  };

  it("asks for 50 videos at a time, with the key out of the address", async () => {
    const fetcher = youtube([]);
    await fetchVideos(
      Array.from({ length: 120 }, (_, i) => `video${String(i).padStart(6, "0")}`),
      fetcher,
    );
    expect(fetcher).toHaveBeenCalledTimes(3);
    const [url, init] = fetcher.mock.calls[0];
    expect(String(url)).toMatch(/^https:\/\/www\.googleapis\.com\/youtube\/v3\/videos\?/);
    expect(String(url)).not.toContain("test-key");
    expect(init?.headers).toEqual({ "X-goog-api-key": "test-key" });
    expect(new URL(String(url)).searchParams.get("id")?.split(",")).toHaveLength(50);
  });

  it("never replaces a number with an empty one, and leaves shares and saves to the owner", async () => {
    const who = await account();
    const mine = await project(who);
    const [known, gone, hidden] = [await video(who, mine.id, "aaaaaaaaaaa", ["5", "4", "3", "2", "1"]), await video(who, mine.id, "bbbbbbbbbbb", ["9"]), await video(who, mine.id, "ccccccccccc", ["7", "6"])];
    const fetcher = youtube([{ id: "aaaaaaaaaaa", title: "Bread", viewCount: "500", likeCount: "40", commentCount: "0" }, { id: "ccccccccccc", viewCount: "70" }]);
    const later = new Date(NOW.getTime() + 24 * 3_600_000);
    expect(await refreshProjectVideos({ projectId: mine.id, which: "all" }, undefined, later, fetcher)).toEqual({ state: "done", checked: 3, updated: 2, missing: 1 });
    const rows = new Map((await look(who, mine.id)).rows.map((row) => [row.recordId, row]));
    expect(rows.get(known)).toMatchObject({ counts: [500, 40, 0, 2, 1], source: "youtube", recordedOn: "2026-12-21", title: "Fresh bread" });
    expect(rows.get(gone)).toMatchObject({ counts: [9, null, null, null, null], source: "manual", recordedOn: "2026-12-19" });
    expect(rows.get(hidden)).toMatchObject({ counts: [70, 6, null, null, null], source: "youtube" });
    // YouTube's three stay YouTube's; the other two are the owner's.
    await saveRow(who.actor, mine.id, { recordId: known }, fields({ url: "https://youtu.be/aaaaaaaaaaa", channel: "youtube", counts: ["1", "1", "1", "8", "9"] }), undefined, later);
    expect((await look(who, mine.id)).rows[0].counts).toEqual([500, 40, 0, 8, 9]);
  });

  it("changes nothing without a key or when it is refused", async () => {
    const who = await account();
    const mine = await project(who);
    await video(who, mine.id, "ddddddddddd", ["5"]);
    const refused = youtube([], 403);
    expect((await refreshProjectVideos({ projectId: mine.id, which: "all" }, undefined, tick(), refused)).state).toBe("refused");
    vi.stubEnv("YOUTUBE_API_KEY", "");
    const never = youtube([]);
    expect((await refreshProjectVideos({ projectId: mine.id, which: "all" }, undefined, tick(), never)).state).toBe("no_key");
    expect((await refreshVideoBatch(10, undefined, tick(), never)).state).toBe("no_key");
    expect(never).not.toHaveBeenCalled();
    expect((await look(who, mine.id)).rows[0]).toMatchObject({ counts: [5, null, null, null, null], source: "manual" });
  });

  it("refreshes by hand once in a while, and asks about new links at once", async () => {
    const who = await account();
    const mine = await project(who);
    await video(who, mine.id, "eeeeeeeeeee");
    const fetcher = youtube([]);
    const both = await Promise.all([refreshProjectVideos({ projectId: mine.id, which: "all" }, undefined, tick(), fetcher), refreshProjectVideos({ projectId: mine.id, which: "all" }, undefined, tick(), fetcher)]);
    expect(both.map((answer) => answer.state).sort()).toEqual(["done", "wait"]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await video(who, mine.id, "fffffffffff");
    expect(await refreshProjectVideos({ projectId: mine.id, which: "new" }, undefined, tick(), fetcher)).toMatchObject({ checked: 1 });
    expect((await refreshProjectVideos({ projectId: mine.id, which: "all" }, undefined, new Date(NOW.getTime() + 16 * 60_000), fetcher)).state).toBe("done");
  });

  it("goes through every project once a day, samples aside", async () => {
    await test.db.delete(impactPublications).where(eq(impactPublications.channel, "youtube"));
    const who = await account();
    const [mine, sample] = [await project(who), await project(who)];
    const id = await video(who, mine.id, "ggggggggggg");
    await video(who, sample.id, "hhhhhhhhhhh");
    await test.db.update(impactProjects).set({ isSample: true }).where(eq(impactProjects.id, sample.id));
    const fetcher = youtube([{ id: "ggggggggggg", viewCount: "3" }]);
    expect(await refreshVideoBatch(10, undefined, tick(), fetcher)).toEqual({ state: "done", checked: 1, updated: 1, missing: 0, more: false });
    expect((await refreshVideoBatch(10, undefined, tick(), fetcher)).state).toBe("none");
    expect(await test.db.select({ views: impactPublications.views }).from(impactPublications).where(and(eq(impactPublications.id, id)))).toEqual([{ views: 3 }]);
  });
});
