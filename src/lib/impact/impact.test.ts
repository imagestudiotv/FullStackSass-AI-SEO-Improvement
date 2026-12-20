import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { blogProfiles, clubComments, clubPosts, clubPostStats, clubPostUpvotes, clubProfiles, clubSaves, impactPostShares, impactProjects, impactPublications, impactSnapshots, platformControls } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * RepGet Impact on a database made from the real migrations (0130
 * included): which Network posts a project collects and what they count,
 * who may decide about them, what a public report shows and hides, one
 * share per person and day, and one snapshot per project and day.
 */

const state = vi.hoisted(() => ({ db: null as unknown, admin: false }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));
vi.mock("@/lib/admin/guard", () => ({ isAdmin: async () => state.admin }));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

import { IMPACT_CONTROL_KEY } from "./config";
import { projectNetworkPosts } from "./network-posts";
import { createImpactProject, decideNetworkPost, managedProject, setImpactVisibility } from "./projects";
import { listPublicImpact, readPublicReport } from "./report";
import { recordPostShare, sharePerson } from "./shares";
import { snapshotBatch } from "./snapshots";
import { impactAccess, impactEnabled, requireImpact } from "./switch";

let test: TestDb;
const NOW = new Date("2026-12-19T12:00:00Z");
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  process.env.BETTER_AUTH_SECRET = "test-secret";
}, 240_000);

async function account(name = "Owner") {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name, email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: NOW });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: NOW });
  return { userId, orgId };
}

async function profile(orgId: string | null, more: Partial<typeof clubProfiles.$inferInsert> = {}) {
  const handle = `biz-${tag()}`;
  const [row] = await test.db
    .insert(clubProfiles)
    .values({ organizationId: orgId, handle, businessName: `Biz ${handle}`, websiteUrl: `https://${handle}.example`, ...more })
    .returning();
  return row;
}

async function teamProfile(ownerUserId: string) {
  const slug = `team-${tag()}`;
  const [blog] = await test.db.insert(blogProfiles).values({ slug, name: slug, ownerUserId }).returning();
  return profile(null, { blogProfileId: blog.id });
}

async function post(author: { id: string }, body: string, more: Partial<typeof clubPosts.$inferInsert> = {}) {
  const [row] = await test.db
    .insert(clubPosts)
    .values({ profileId: author.id, body, createdAt: new Date("2026-12-18T10:00:00Z"), ...more })
    .returning();
  return row;
}

async function project(who: { userId: string; orgId: string }, topic: string, isPublic = true) {
  const made = await createImpactProject({ userId: who.userId, organizationId: who.orgId, project: { name: `Project ${tag()}`, preparedBy: "Alpine Bakery", networkTopic: topic }, now: NOW });
  if (!made.ok) throw new Error(made.error);
  if (isPublic) await setImpactVisibility({ userId: who.userId, projectId: made.id, visibility: "public", now: NOW });
  return made;
}

const scope = (who: { orgId: string }, made: { id: string }, topic: string) => ({ projectId: made.id, organizationId: who.orgId, topic });

describe("a project's Network posts", () => {
  it("finds its hashtag in any case, and only the whole hashtag", async () => {
    const owner = await account();
    const mine = await profile(owner.orgId);
    const found = [await post(mine, "Our mural #HORAproject"), await post(mine, "#horaPROJECT, day two"), await post(mine, "More (#horaproject).")];
    await post(mine, "Not this: #horaprojects or #myhoraproject or horaproject");
    const made = await project(owner, "#HORAproject");
    const posts = await projectNetworkPosts(scope(owner, made, "HORAproject"), undefined, NOW);
    expect(posts.map((item) => item.postId).sort()).toEqual(found.map((item) => item.id).sort());
    expect(posts.every((item) => item.own && item.approval === "approved" && item.included && item.relationship === "owned")).toBe(true);
    expect(await projectNetworkPosts(scope(owner, made, ""), undefined, NOW)).toEqual([]);
  });

  it("never counts deleted, removed or future posts, or the posts of a hidden or left-behind profile", async () => {
    const owner = await account();
    const topic = `t${tag()}`;
    const mine = await profile(owner.orgId);
    const hidden = await profile(owner.orgId, { visibility: "hidden" });
    const orphan = await profile(null);
    const live = await post(mine, `#${topic}`);
    await post(mine, `#${topic}`, { deletedAt: NOW });
    await post(mine, `#${topic}`, { removedAt: NOW });
    await post(mine, `#${topic}`, { createdAt: new Date("2026-12-20T10:00:00Z") });
    await post(hidden, `#${topic}`);
    await post(orphan, `#${topic}`);
    const made = await project(owner, topic);
    expect((await projectNetworkPosts(scope(owner, made, topic), undefined, NOW)).map((item) => item.postId)).toEqual([live.id]);
  });

  it("reads likes, comments, views, shares and saves, without RepGet's automatic upvotes", async () => {
    const owner = await account();
    const reader = await account();
    const team = [await teamProfile(reader.userId), await teamProfile(reader.userId), await teamProfile(reader.userId)];
    const topic = `t${tag()}`;
    const mine = await profile(owner.orgId);
    const fan = await profile(reader.orgId);
    const item = await post(mine, `#${topic}`);
    await test.db.insert(clubPostUpvotes).values([
      // The daily round's three, and one a team member gave by hand: only the round's are left out (0131).
      ...team.slice(1).map((voter) => ({ postId: item.id, userId: reader.userId, voterProfileId: voter.id, automatic: true })),
      { postId: item.id, userId: reader.userId, voterProfileId: team[0].id },
      { postId: item.id, userId: reader.userId, voterProfileId: fan.id },
      // A member without a profile.
      { postId: item.id, userId: owner.userId, voterProfileId: null },
    ]);
    await test.db.insert(clubComments).values([
      { postId: item.id, profileId: fan.id, userId: reader.userId, body: "Lovely" },
      { postId: item.id, profileId: fan.id, userId: reader.userId, body: "Deleted", deletedAt: NOW },
      { postId: item.id, profileId: fan.id, userId: reader.userId, body: "Spam", removedAt: NOW },
    ]);
    await test.db.insert(clubPostStats).values([
      { postId: item.id, day: "2026-12-18", impressions: 30 },
      { postId: item.id, day: "2026-12-19", impressions: 12 },
    ]);
    await test.db.insert(clubSaves).values({ userId: reader.userId, targetType: "post", targetId: item.id });
    await recordPostShare({ postId: item.id, who: "account:a", now: NOW });
    const made = await project(owner, topic);
    const [read] = await projectNetworkPosts(scope(owner, made, topic), undefined, NOW);
    expect(read.counts).toEqual([42, 3, 1, 1, 1]);
  });

  it("counts RepGet's own profiles as the project's when their account owns the workspace, not when it only works in it", async () => {
    const owner = await account();
    const team = await teamProfile(owner.userId);
    const topic = `t${tag()}`;
    await post(team, `#${topic}`);
    const made = await project(owner, topic);
    expect((await projectNetworkPosts(scope(owner, made, topic), undefined, NOW))[0]).toMatchObject({ own: true, approval: "approved" });

    const customer = await account();
    await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: customer.orgId, userId: owner.userId, role: "member", createdAt: NOW });
    const theirs = await project(customer, topic);
    expect((await projectNetworkPosts(scope(customer, theirs, topic), undefined, NOW))[0]).toMatchObject({ own: false, approval: "pending" });
  });
});

describe("approving other people's posts", () => {
  async function setup() {
    const owner = await account();
    const other = await account();
    const topic = `t${tag()}`;
    const theirs = await profile(other.orgId);
    const item = await post(theirs, `Seen in town #${topic}`);
    const made = await project(owner, topic);
    return { owner, other, item, made };
  }
  const reportOf = async (slug: string) => (await readPublicReport(slug, undefined, NOW))!.rows.map((row) => [row.id, row.relationship]);

  it("keeps them out of the report until the owner approves, and takes them out again", async () => {
    const { owner, item, made } = await setup();
    expect(await reportOf(made.slug)).toEqual([]);
    expect(await test.db.select().from(impactPublications).where(eq(impactPublications.projectId, made.id))).toEqual([]);
    expect(await decideNetworkPost({ userId: owner.userId, projectId: made.id, postId: item.id, approval: "approved", now: NOW })).toEqual({ ok: true });
    expect(await reportOf(made.slug)).toEqual([[item.id, "mention"]]);
    await decideNetworkPost({ userId: owner.userId, projectId: made.id, postId: item.id, approval: "approved", relationship: "contributor", now: NOW });
    expect(await reportOf(made.slug)).toEqual([[item.id, "contributor"]]);
    await decideNetworkPost({ userId: owner.userId, projectId: made.id, postId: item.id, approval: "hidden", now: NOW });
    expect(await reportOf(made.slug)).toEqual([]);
    // One decision per post, however often it changes.
    expect(await test.db.select().from(impactPublications).where(eq(impactPublications.projectId, made.id))).toHaveLength(1);
  });

  it("is the workspace's alone", async () => {
    const { other, item, made } = await setup();
    expect(await decideNetworkPost({ userId: other.userId, projectId: made.id, postId: item.id, approval: "approved", now: NOW })).toEqual({ ok: false, error: "not_found" });
    expect(await managedProject(other.userId, made.id)).toBeNull();
    expect(await setImpactVisibility({ userId: other.userId, projectId: made.id, visibility: "private" })).toEqual({ ok: false });
    expect(await createImpactProject({ userId: other.userId, organizationId: (await managedProjectOrg(made.id))!, project: { name: "X", preparedBy: "Y" } })).toEqual({ ok: false, error: "not_found" });
    expect(await reportOf(made.slug)).toEqual([]);
  });

  it("refuses a post without the hashtag", async () => {
    const { owner, made, other } = await setup();
    const elsewhere = await post(await profile(other.orgId), "Nothing to do with it");
    expect(await decideNetworkPost({ userId: owner.userId, projectId: made.id, postId: elsewhere.id, approval: "approved", now: NOW })).toEqual({ ok: false, error: "not_found" });
  });

  const managedProjectOrg = async (id: string) => (await test.db.select().from(impactProjects).where(eq(impactProjects.id, id)))[0]?.organizationId;
});

describe("projects", () => {
  it("start private, with an address and a reference nobody else has", async () => {
    const owner = await account();
    const make = () => createImpactProject({ userId: owner.userId, organizationId: owner.orgId, project: { name: "Lake Como wedding", preparedBy: " Alpine  Bakery ", networkTopic: "#Lake Como" }, now: NOW });
    const [one, two] = [await make(), await make()];
    expect(one).toMatchObject({ ok: true, slug: "lake-como-wedding", reference: "RGI-LAKECOMOWEDD-2026" });
    expect(two).toMatchObject({ ok: true, slug: "lake-como-wedding-2", reference: "RGI-LAKECOMOWEDD-2026-2" });
    const [row] = await test.db.select().from(impactProjects).where(eq(impactProjects.slug, "lake-como-wedding"));
    expect(row).toMatchObject({ visibility: "private", publishedAt: null, networkTopic: "LakeComo", preparedBy: "Alpine Bakery", isSample: false });
    expect(await createImpactProject({ userId: owner.userId, organizationId: owner.orgId, project: { name: " ", preparedBy: "x" } })).toEqual({ ok: false, error: "name" });
    expect(await createImpactProject({ userId: owner.userId, organizationId: owner.orgId, project: { name: "x", preparedBy: "x", periodStart: "2026-12-02", periodEnd: "2026-12-01" } })).toEqual({ ok: false, error: "period" });
  });
});

describe("the public report", () => {
  it("is not there for a private, unknown or taken-down project", async () => {
    const owner = await account();
    const made = await project(owner, `t${tag()}`, false);
    expect(await readPublicReport(made.slug)).toBeNull();
    expect(await readPublicReport("no-such-project")).toBeNull();
    expect(await readPublicReport("../admin")).toBeNull();
    await setImpactVisibility({ userId: owner.userId, projectId: made.id, visibility: "public", now: NOW });
    expect(await readPublicReport(made.slug)).not.toBeNull();
    await test.db.update(impactProjects).set({ removedAt: NOW }).where(eq(impactProjects.id, made.id));
    expect(await readPublicReport(made.slug)).toBeNull();
    expect((await listPublicImpact()).cards.map((card) => card.slug)).not.toContain(made.slug);
  });

  it("shows only what was approved for it, and evidence only where it is shared", async () => {
    const owner = await account();
    const made = await project(owner, `t${tag()}`);
    const base = { projectId: made.id, channel: "instagram", publisher: "Alpine Bakery", recordedOn: "2026-12-18", views: 10, evidenceUrl: "https://example.com/proof.png" };
    const [first] = await test.db.insert(impactPublications).values({ ...base, title: "Shown", inPublicReport: true, shareEvidence: true, createdAt: new Date("2026-12-01T00:00:00Z") }).returning();
    await test.db.insert(impactPublications).values([
      { ...base, title: "Secret proof", inPublicReport: true, url: "javascript:alert(1)" },
      { ...base, title: "A repost", relationship: "repost", originalId: first.id, inPublicReport: true, shares: 7 },
      { ...base, title: "Not chosen" },
      { ...base, title: "Waiting", approval: "pending", inPublicReport: true },
      { ...base, title: "Taken out", approval: "hidden", inPublicReport: true },
    ]);
    const { rows } = (await readPublicReport(made.slug, undefined, NOW))!;
    expect(rows.map((row) => row.title).sort()).toEqual(["A repost", "Secret proof", "Shown"]);
    expect(rows.find((row) => row.title === "Shown")?.evidenceUrl).toBe("https://example.com/proof.png");
    expect(rows.find((row) => row.title === "Secret proof")).toMatchObject({ evidenceUrl: null, url: null });
    expect(rows.find((row) => row.title === "A repost")?.original).toBe("Shown");
    // Nothing that names an account or a workspace leaves the server.
    expect(JSON.stringify(rows)).not.toMatch(new RegExp(`${owner.userId}|${owner.orgId}`));
  });

  it("counts a Network post once when it was also linked by hand", async () => {
    const owner = await account();
    const topic = `t${tag()}`;
    const item = await post(await profile(owner.orgId), `#${topic}`);
    await test.db.insert(clubPostStats).values({ postId: item.id, day: "2026-12-18", impressions: 5 });
    const made = await project(owner, topic);
    await test.db.insert(impactPublications).values({ projectId: made.id, channel: "network", publisher: "x", title: "By hand", url: `https://www.repget.com/post/${item.id}`, recordedOn: "2026-12-18", views: 999, inPublicReport: true });
    const { rows } = (await readPublicReport(made.slug, undefined, NOW))!;
    expect(rows.map((row) => row.counts[0])).toEqual([5]);
  });
});

describe("shares", () => {
  it("count once per person, post and day", async () => {
    const owner = await account();
    const mine = await profile(owner.orgId);
    const [one, two] = [await post(mine, "one"), await post(mine, "two")];
    const at = (iso: string) => new Date(iso);
    const share = (postId: string, who: string, iso = "2026-12-19T10:00:00Z") => recordPostShare({ postId, who, now: at(iso) });
    expect(await share(one.id, "account:a")).toBe(true);
    expect(await share(one.id, "account:a", "2026-12-19T23:59:00Z")).toBe(false);
    expect(await share(one.id, "account:b")).toBe(true);
    expect(await share(one.id, "account:a", "2026-12-20T00:01:00Z")).toBe(true);
    expect(await share(two.id, "account:a")).toBe(true);
    expect(await test.db.select().from(impactPostShares).where(eq(impactPostShares.postId, one.id))).toHaveLength(3);
    // Two at the same moment are one.
    const twice = await Promise.all([share(two.id, "account:c"), share(two.id, "account:c")]);
    expect(twice.filter(Boolean)).toHaveLength(1);
  });

  it("are not counted for a post nobody can see, and name nobody", async () => {
    const owner = await account();
    const gone = await post(await profile(owner.orgId), "gone", { deletedAt: NOW });
    expect(await recordPostShare({ postId: gone.id, who: "account:a", now: NOW })).toBe(false);
    expect(await recordPostShare({ postId: randomUUID(), who: "account:a", now: NOW })).toBe(false);
    const person = sharePerson("account:a", "p1", "2026-12-19", "k");
    expect(person).not.toContain("account");
    // Not the same person on another post, on another day, or with another secret.
    expect(new Set([person, sharePerson("account:a", "p2", "2026-12-19", "k"), sharePerson("account:a", "p1", "2026-12-20", "k"), sharePerson("account:a", "p1", "2026-12-19", "j")]).size).toBe(4);
    expect(sharePerson("account:a", "p1", "2026-12-19", null)).toBeNull();
  });
});

describe("the daily totals", () => {
  beforeEach(async () => {
    await test.db.delete(impactProjects);
  });

  it("write one row per project and day, however often they run", async () => {
    const owner = await account();
    const topic = `t${tag()}`;
    const item = await post(await profile(owner.orgId), `#${topic}`);
    const made = await project(owner, topic, false);
    const empty = await project(owner, `t${tag()}`);
    await test.db.insert(impactPublications).values([
      { projectId: made.id, channel: "instagram", publisher: "x", title: "a", recordedOn: "2026-12-18", views: 100, likes: 9, shares: 4, inPublicReport: true },
      { projectId: made.id, channel: "facebook", relationship: "repost", publisher: "x", title: "b", recordedOn: "2026-12-18", views: 10, shares: 50, inPublicReport: true },
      { projectId: made.id, channel: "article", relationship: "mention", publisher: "x", title: "c", recordedOn: "2026-12-18", views: 7000, inPublicReport: true },
    ]);
    expect(await snapshotBatch({ day: "2026-12-18" }, undefined, NOW)).toEqual({ written: 1, failed: [], next: null });
    await test.db.insert(clubPostStats).values({ postId: item.id, day: "2026-12-18", impressions: 5 });
    await snapshotBatch({ day: "2026-12-18" }, undefined, NOW);
    await snapshotBatch({ day: "2026-12-19" }, undefined, NOW);
    const rows = await test.db.select().from(impactSnapshots);
    expect(rows.map((row) => row.day).sort()).toEqual(["2026-12-18", "2026-12-19"]);
    // Articles and the shares on a repost stay out; a private project is measured too.
    expect(rows[0]).toMatchObject({ projectId: made.id, views: 115, likes: 9, comments: 0, shares: 4, saves: 0, posts: 3, articles: 1 });
    expect(rows.some((row) => row.projectId === empty.id)).toBe(false);
  });

  it("go through every project in batches, and leave a sample alone", async () => {
    const owner = await account();
    const topic = `t${tag()}`;
    await post(await profile(owner.orgId), `#${topic}`);
    for (let n = 0; n < 3; n += 1) await project(owner, topic);
    const sample = await project(owner, topic);
    await test.db.update(impactProjects).set({ isSample: true }).where(eq(impactProjects.id, sample.id));
    const first = await snapshotBatch({ day: "2026-12-19", limit: 2 }, undefined, NOW);
    expect(first).toMatchObject({ written: 2, failed: [] });
    expect(await snapshotBatch({ day: "2026-12-19", limit: 2, after: first.next }, undefined, NOW)).toEqual({ written: 1, failed: [], next: null });
    expect((await test.db.select().from(impactSnapshots)).some((row) => row.projectId === sample.id)).toBe(false);
  });

  it("make the chart: the measured days, then today's number", async () => {
    const owner = await account();
    const topic = `t${tag()}`;
    const item = await post(await profile(owner.orgId), `#${topic}`);
    await test.db.insert(clubPostStats).values({ postId: item.id, day: "2026-12-18", impressions: 8 });
    const made = await project(owner, topic);
    expect((await readPublicReport(made.slug, undefined, NOW))?.trend).toEqual([{ day: "2026-12-19", views: 8 }]);
    await test.db.insert(impactSnapshots).values([{ projectId: made.id, day: "2026-12-17", views: 3 }, { projectId: made.id, day: "2026-12-19", views: 6 }]);
    expect((await readPublicReport(made.slug, undefined, NOW))?.trend).toEqual([{ day: "2026-12-17", views: 3 }, { day: "2026-12-19", views: 8 }]);
    expect((await listPublicImpact()).cards[0]).toMatchObject({ slug: made.slug, numbers: { day: "2026-12-19", views: 6 } });
  });
});

describe("the switch", () => {
  it("is off until somebody turns it on, and lets administrators in", async () => {
    state.admin = false;
    expect(await impactEnabled()).toBe(false);
    expect(await impactAccess()).toEqual({ open: false, preview: false });
    await expect(requireImpact()).rejects.toThrow();
    state.admin = true;
    expect(await requireImpact()).toEqual({ preview: true });
    state.admin = false;
    await test.db.insert(platformControls).values({ key: IMPACT_CONTROL_KEY, enabled: true });
    expect(await requireImpact()).toEqual({ preview: false });
  });
});
