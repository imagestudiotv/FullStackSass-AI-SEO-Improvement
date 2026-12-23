import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { impactProjects, impactPublications, socialAccounts, socialTeams, websites } from "@/lib/db/schema";
import type { ImportedNumbers, ImportedPost, PostImport } from "@/lib/social/bundle";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The platforms' numbers in RepGet Impact through the workspace's connected
 * accounts (bundle.social's post import), on a database made from the real
 * migrations (0134 included). bundle.social is a stand-in: no request leaves
 * the computer.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));

import { connectedLinks, connectedSent, FIRST_IMPORT, importOlderPosts, NEXT_IMPORT, OLDER_STEP, refreshConnectedBatch, refreshProjectConnected, type ConnectedApi } from "./connected";
import { urlKey } from "./links";
import { readManageProject, saveRow, type Actor, type RowFields } from "./manage";

let test: TestDb;
const NOW = new Date("2026-12-21T12:00:00Z");
const tag = () => randomUUID().slice(0, 8);
let moments = 0;
const tick = () => new Date(NOW.getTime() + (moments += 100));
const hours = (n: number) => new Date(NOW.getTime() + n * 3_600_000);

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
}, 240_000);

beforeEach(() => vi.stubEnv("BUNDLE_SOCIAL_API_KEY", "test-key"));
afterEach(() => vi.unstubAllEnvs());

type Workspace = { actor: Actor; orgId: string; websiteId: string; teamId: string };

async function workspace(connected: boolean | string[] = true): Promise<Workspace> {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: NOW });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: NOW });
  const domain = `${tag()}.example`;
  const [site] = await test.db.insert(websites).values({ organizationId: orgId, url: `https://${domain}`, domain }).returning();
  const teamId = `team_${tag()}`;
  await test.db.insert(socialTeams).values({ websiteId: site.id, teamId });
  const platforms = connected === true ? ["instagram"] : connected || [];
  for (const platform of platforms) await test.db.insert(socialAccounts).values({ websiteId: site.id, platform, username: "bakery", bundleAccountId: `acc_${tag()}`, warmupEndsAt: NOW });
  return { actor: { userId, admin: null }, orgId, websiteId: site.id, teamId };
}

async function project(who: Workspace, sample = false) {
  const [row] = await test.db
    .insert(impactProjects)
    .values({ organizationId: who.orgId, name: "Bread week", preparedBy: "Alpine Bakery", slug: `p-${tag()}`, reportReference: `RGI-${tag()}`, isSample: sample })
    .returning();
  return row;
}

const fields = (url: string, counts: string[] = ["", "", "", "", ""], channel = "instagram"): RowFields => ({ url, channel, publisher: "Alpine Bakery", title: "Fresh bread", relationship: "owned", counts, recordedOn: "2026-12-19", inReport: true });

async function link(who: Workspace, projectId: string, url: string, counts?: string[], channel = "instagram") {
  const added = await saveRow(who.actor, projectId, null, fields(url, counts, channel), undefined, tick());
  if (!added.ok) throw new Error(added.error);
  return added.id;
}

const numbers = (views: number, at: string | null = NOW.toISOString()): ImportedNumbers => ({ views, likes: Math.floor(views / 10), comments: 2, shares: 3, saves: 4, at });
const post = (code: string, values: ImportedNumbers | null, kind = "p"): ImportedPost => ({ id: `imp_${code}`, permalink: `https://www.instagram.com/${kind}/${code}/`, externalId: null, numbers: values });

/** bundle.social with these imported posts and this import history. */
function bundle(posts: ImportedPost[], imports: PostImport[] = [], fail = false) {
  return {
    importedPosts: vi.fn(async (_team: string, _type: string, offset: number, limit: number) => {
      if (fail) throw new Error("bundle.social GET failed (500)");
      return { posts: posts.slice(offset, offset + limit), total: posts.length };
    }),
    postImports: vi.fn(async () => imports),
    startPostImport: vi.fn<ConnectedApi["startPostImport"]>(async () => ({ id: "import_new", status: "PENDING", createdAt: NOW.toISOString(), error: null })),
    refreshImportedPost: vi.fn(async () => numbers(999)),
  } satisfies ConnectedApi;
}

/** The imports started for this workspace's team: the daily job also reads the other tests' workspaces. */
const importsFor = (api: ReturnType<typeof bundle>, who: Workspace) => api.startPostImport.mock.calls.filter(([input]) => input.teamId === who.teamId);

const rowsOf = async (who: Workspace, projectId: string) => new Map((await readManageProject(who.actor, projectId, undefined, tick()))!.project.rows.map((row) => [row.recordId, row]));

describe("Instagram numbers from the connected account", () => {
  it("fills the five numbers of the account's own posts, whatever way the link is written", async () => {
    const who = await workspace();
    const mine = await project(who);
    const reel = await link(who, mine.id, "https://www.instagram.com/bakery/reel/ReelCode1/?igsh=abc");
    const photo = await link(who, mine.id, "https://instagram.com/p/PhotoCode2", ["7"]);
    const api = bundle([post("ReelCode1", numbers(1200), "reel"), post("PhotoCode2", numbers(300))]);
    expect(await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "all" }, undefined, NOW, api)).toEqual({ state: "done", checked: 2, updated: 2, missing: 0, unreadable: 0, importing: false });
    const rows = await rowsOf(who, mine.id);
    expect(rows.get(reel)).toMatchObject({ counts: [1200, 120, 2, 3, 4], source: "connected", recordedOn: "2026-12-21" });
    expect(rows.get(photo)).toMatchObject({ counts: [300, 30, 2, 3, 4], source: "connected" });
    // Nothing imported when every link was found.
    expect(api.startPostImport).not.toHaveBeenCalled();
    expect(api.refreshImportedPost).not.toHaveBeenCalled();
  });

  it("imports the newest posts when a link is not found, and keeps the typed numbers meanwhile", async () => {
    const who = await workspace();
    const mine = await project(who);
    const missing = await link(who, mine.id, "https://www.instagram.com/p/NotYet123/", ["50", "5"]);
    const api = bundle([]);
    expect(await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "new" }, undefined, NOW, api)).toEqual({ state: "done", checked: 1, updated: 0, missing: 1, unreadable: 0, importing: true });
    expect(api.startPostImport).toHaveBeenCalledWith({ teamId: who.teamId, type: "INSTAGRAM", count: FIRST_IMPORT, onlyLatest: false });
    expect((await rowsOf(who, mine.id)).get(missing)).toMatchObject({ counts: [50, 5, null, null, null], source: "manual" });

    // A running import is waited for; a finished one is not repeated for 12 hours, then only the newest few.
    const running = bundle([], [{ id: "i1", status: "FETCHING_POSTS", createdAt: NOW.toISOString(), error: null }]);
    expect((await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "new" }, undefined, NOW, running)).importing).toBe(true);
    expect(running.startPostImport).not.toHaveBeenCalled();
    const done = [{ id: "i1", status: "COMPLETED", createdAt: NOW.toISOString(), error: null }];
    const soon = bundle([], done);
    expect((await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "new" }, undefined, hours(2), soon)).importing).toBe(false);
    expect(soon.startPostImport).not.toHaveBeenCalled();
    // Its one import was had: the same link never starts another, so a post that is never there cannot use up the allowance.
    const later = bundle([], done);
    expect(await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "new" }, undefined, hours(13), later)).toMatchObject({ missing: 1, importing: false });
    expect(later.startPostImport).not.toHaveBeenCalled();
    await refreshConnectedBatch(undefined, hours(40), later);
    expect(importsFor(later, who)).toHaveLength(0);
  });

  it("starts one import a link: a new link has its own, and so has a changed one", async () => {
    const who = await workspace();
    const mine = await project(who);
    const first = await link(who, mine.id, "https://www.instagram.com/p/Missing001/");
    const started = bundle([]);
    await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "new" }, undefined, NOW, started);
    expect(started.startPostImport).toHaveBeenCalledTimes(1);
    const done = [{ id: "i1", status: "COMPLETED", createdAt: NOW.toISOString(), error: null }];

    // A link saved while an import runs keeps its own import for later: the running one may have missed it.
    const second = await link(who, mine.id, "https://www.instagram.com/p/Missing002/");
    const running = bundle([], [{ id: "i1", status: "FETCHING_POSTS", createdAt: NOW.toISOString(), error: null }]);
    expect((await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "new" }, undefined, hours(1), running)).importing).toBe(true);
    expect(running.startPostImport).not.toHaveBeenCalled();
    const next = bundle([], done);
    await refreshConnectedBatch(undefined, hours(13), next);
    expect(importsFor(next, who)).toEqual([[{ teamId: who.teamId, type: "INSTAGRAM", count: NEXT_IMPORT, onlyLatest: true }]]);
    const asked = await test.db.select({ id: impactPublications.id, at: impactPublications.importAskedAt }).from(impactPublications).where(eq(impactPublications.projectId, mine.id));
    expect(new Map(asked.map((row) => [row.id, row.at?.toISOString()]))).toEqual(new Map([[first, NOW.toISOString()], [second, hours(13).toISOString()]]));

    // Both had theirs: nothing more, whatever the day.
    const quiet = bundle([], [{ id: "i2", status: "COMPLETED", createdAt: hours(13).toISOString(), error: null }]);
    await refreshConnectedBatch(undefined, hours(60), quiet);
    expect(importsFor(quiet, who)).toHaveLength(0);

    // The owner pastes another address: that link has an import again.
    const edited = await saveRow(who.actor, mine.id, { recordId: first }, fields("https://www.instagram.com/p/Missing003/"), undefined, tick());
    expect(edited.ok).toBe(true);
    const again = bundle([], [{ id: "i2", status: "COMPLETED", createdAt: hours(13).toISOString(), error: null }]);
    await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "new" }, undefined, hours(61), again);
    expect(again.startPostImport).toHaveBeenCalledTimes(1);
  });

  it("asks for fresh numbers when the imported ones are old", async () => {
    const who = await workspace();
    const mine = await project(who);
    const old = await link(who, mine.id, "https://www.instagram.com/p/OldNumbers/");
    const api = bundle([post("OldNumbers", numbers(10, "2026-12-10T00:00:00Z"))]);
    await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "all" }, undefined, NOW, api);
    expect(api.refreshImportedPost).toHaveBeenCalledWith("imp_OldNumbers");
    expect((await rowsOf(who, mine.id)).get(old)).toMatchObject({ counts: [999, 99, 2, 3, 4], source: "connected" });
  });

  it("keeps the connected likes and comments when the row is edited, until the link is another one", async () => {
    const who = await workspace();
    const mine = await project(who);
    const id = await link(who, mine.id, "https://www.instagram.com/p/KeepMine1/");
    await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "all" }, undefined, NOW, bundle([post("KeepMine1", numbers(500))]));
    await saveRow(who.actor, mine.id, { recordId: id }, fields("https://www.instagram.com/p/KeepMine1/", ["1", "1", "1", "1", "1"]), undefined, tick());
    // Views, shares and saves can be typed: Instagram does not always give them.
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [1, 50, 2, 1, 1], source: "connected" });
    await saveRow(who.actor, mine.id, { recordId: id }, fields("https://www.instagram.com/p/Another12/", ["1", "1", "1", "1", "1"]), undefined, tick());
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [1, 1, 1, 1, 1], source: "manual" });
  });

  it("never writes 0 views over a number: 0 is Instagram giving no insights yet", async () => {
    const who = await workspace();
    const mine = await project(who);
    const id = await link(who, mine.id, "https://www.instagram.com/p/NoViews12/", ["1001", "67", "16", "5", "2"]);
    const blind: ImportedNumbers = { views: 0, likes: 68, comments: 16, shares: 0, saves: 0, at: NOW.toISOString() };
    const api = { ...bundle([post("NoViews12", blind)]), refreshImportedPost: vi.fn(async () => blind) };
    expect(await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "all" }, undefined, NOW, api)).toMatchObject({ state: "done", updated: 1 });
    // Fresh numbers were asked for once; still none, so the typed views, shares and saves stay.
    expect(api.refreshImportedPost).toHaveBeenCalledWith("imp_NoViews12");
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [1001, 68, 16, 5, 2], source: "connected" });

    // They can still be typed by hand on the connected row, and Instagram's own views replace them once it gives them.
    await saveRow(who.actor, mine.id, { recordId: id }, fields("https://www.instagram.com/p/NoViews12/", ["1200", "1", "1", "6", "3"]), undefined, tick());
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [1200, 68, 16, 6, 3], source: "connected" });
    await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "all" }, undefined, hours(1), bundle([post("NoViews12", blind)]));
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [999, 99, 2, 3, 4], source: "connected" });
  });

  it("changes nothing without a connected Instagram, without bundle.social, or when it does not answer", async () => {
    const lonely = await workspace(false);
    const theirs = await project(lonely);
    await link(lonely, theirs.id, "https://www.instagram.com/p/NoAccount1/", ["8"]);
    const api = bundle([post("NoAccount1", numbers(100))]);
    expect((await refreshProjectConnected({ projectId: theirs.id, channel: "instagram", which: "all" }, undefined, NOW, api)).state).toBe("not_connected");
    expect(api.importedPosts).not.toHaveBeenCalled();
    expect((await connectedLinks(lonely.orgId)).channels.instagram).toEqual({ connected: false, connectHref: `/websites/${lonely.websiteId}/videos?tab=settings` });

    const who = await workspace();
    const mine = await project(who);
    const id = await link(who, mine.id, "https://www.instagram.com/p/Refused12/", ["8"]);
    expect((await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "all" }, undefined, NOW, bundle([], [], true))).state).toBe("refused");
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [8, null, null, null, null], source: "manual" });
    expect(await connectedLinks(who.orgId)).toMatchObject({ on: true, channels: { instagram: { connected: true }, tiktok: { connected: false } } });

    vi.stubEnv("BUNDLE_SOCIAL_API_KEY", "");
    const never = bundle([post("Refused12", numbers(100))]);
    expect((await refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "all" }, undefined, hours(1), never)).state).toBe("off");
    expect(await refreshConnectedBatch(undefined, NOW, never)).toEqual({ workspaces: 0, updated: 0, more: false });
    expect(never.importedPosts).not.toHaveBeenCalled();
    expect(await connectedLinks(who.orgId)).toMatchObject({ on: false, channels: { instagram: { connected: false, connectHref: null } } });
  });

  it("refreshes by hand once in 15 minutes", async () => {
    const who = await workspace();
    const mine = await project(who);
    await link(who, mine.id, "https://www.instagram.com/p/Twice1234/");
    const api = bundle([post("Twice1234", numbers(5))]);
    const both = await Promise.all([refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "all" }, undefined, NOW, api), refreshProjectConnected({ projectId: mine.id, channel: "instagram", which: "all" }, undefined, NOW, api)]);
    expect(both.map((answer) => answer.state).sort()).toEqual(["done", "wait"]);
  });

  it("reads every workspace once a day in the daily job, not the demo projects", async () => {
    const who = await workspace();
    const mine = await project(who);
    const demo = await project(who, true);
    const id = await link(who, mine.id, "https://www.instagram.com/p/DailyOne1/");
    await test.db.insert(impactPublications).values({ projectId: demo.id, channel: "instagram", publisher: "Demo", title: "Demo", url: "https://www.instagram.com/p/DemoPost1/", recordedOn: "2026-12-21", views: 1 });
    const api = bundle([post("DailyOne1", numbers(40)), post("DemoPost1", numbers(7777))]);
    const first = await refreshConnectedBatch(undefined, NOW, api);
    expect(first.updated).toBeGreaterThanOrEqual(1);
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [40, 4, 2, 3, 4], source: "connected" });
    const [demoRow] = await test.db.select().from(impactPublications).where(eq(impactPublications.projectId, demo.id));
    expect(demoRow).toMatchObject({ views: 1, source: "manual" });
    // Asked: the same workspace waits 12 hours.
    const again = bundle([post("DailyOne1", numbers(41))]);
    await refreshConnectedBatch(undefined, hours(1), again);
    expect(again.importedPosts.mock.calls.some(([team]) => team === who.teamId)).toBe(false);
    await refreshConnectedBatch(undefined, hours(13), again);
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [41, 4, 2, 3, 4] });
  });
});

/** A post of another platform, as bundle.social imports it. */
const imported = (id: string, permalink: string | null, externalId: string | null, values: ImportedNumbers | null): ImportedPost => ({ id, permalink, externalId, numbers: values });

describe("the other platforms' numbers from the connected accounts", () => {
  it("writes only the numbers each platform gives, matched by its own post id", async () => {
    const who = await workspace(["tiktok", "linkedin", "reddit", "bluesky"]);
    const mine = await project(who);
    const tiktok = await link(who, mine.id, "https://www.tiktok.com/@bakery/video/7312345678901234567?lang=en", ["", "", "", "", "9"], "tiktok");
    const linkedin = await link(who, mine.id, "https://www.linkedin.com/feed/update/urn:li:share:7100000000000000001/", ["", "", "", "", "3"], "linkedin");
    const reddit = await link(who, mine.id, "https://old.reddit.com/r/baking/comments/abc123/fresh_bread/", undefined, "reddit");
    const bluesky = await link(who, mine.id, "https://bsky.app/profile/bakery.bsky.social/post/3kabcdefg2x", ["100"], "bluesky");
    const counts = { views: 500, likes: 40, comments: 6, shares: 7, saves: 8, at: NOW.toISOString() };
    const posts: Record<string, ImportedPost[]> = {
      TIKTOK: [imported("t1", null, "7312345678901234567", counts)],
      LINKEDIN: [imported("l1", null, "urn:li:share:7100000000000000001", counts)],
      REDDIT: [imported("r1", "/r/baking/comments/abc123/fresh_bread/", null, counts)],
      BLUESKY: [imported("b1", null, "at://did:plc:abc123/app.bsky.feed.post/3kabcdefg2x", { ...counts, views: 0 })],
    };
    const api = { ...bundle([]), importedPosts: vi.fn(async (_team: string, type: string) => ({ posts: posts[type] ?? [], total: (posts[type] ?? []).length })) };
    for (const channel of ["tiktok", "linkedin", "reddit", "bluesky"] as const) {
      expect(await refreshProjectConnected({ projectId: mine.id, channel, which: "all" }, undefined, NOW, api)).toMatchObject({ state: "done", updated: 1, missing: 0 });
    }
    const rows = await rowsOf(who, mine.id);
    // TikTok, LinkedIn: no saves, so the typed ones stay.
    expect(rows.get(tiktok)).toMatchObject({ counts: [500, 40, 6, 7, 9], source: "connected" });
    expect(rows.get(linkedin)).toMatchObject({ counts: [500, 40, 6, 7, 3], source: "connected" });
    expect(rows.get(reddit)).toMatchObject({ counts: [500, 40, 6, 7, null], source: "connected" });
    // Bluesky has no real views: the typed ones stay, and nobody asks for fresh numbers for them.
    expect(rows.get(bluesky)).toMatchObject({ counts: [100, 40, 6, 7, null], source: "connected" });
    expect(api.refreshImportedPost).not.toHaveBeenCalled();
    expect(api.startPostImport).not.toHaveBeenCalled();

    // On a connected row the platform's own numbers cannot be typed over; the others can.
    await saveRow(who.actor, mine.id, { recordId: tiktok }, fields("https://www.tiktok.com/@bakery/video/7312345678901234567?lang=en", ["1", "1", "1", "1", "1"], "tiktok"), undefined, tick());
    expect((await rowsOf(who, mine.id)).get(tiktok)).toMatchObject({ counts: [1, 40, 6, 7, 1], source: "connected" });
  });

  it("matches a LinkedIn activity link to the post the account gives by another number, made at the same moment", async () => {
    // Made-up ids: LinkedIn's numbers carry the moment the post was made in their top bits.
    const made = Date.parse("2026-03-04T10:00:00.000Z");
    const id = (ms: number, low: number) => ((BigInt(ms) << BigInt(22)) | BigInt(low)).toString();
    const who = await workspace(["linkedin"]);
    const mine = await project(who);
    const byShare = await link(who, mine.id, `https://www.linkedin.com/feed/update/urn:li:activity:${id(made, 11)}/`, undefined, "linkedin");
    const byDate = await link(who, mine.id, `https://www.linkedin.com/posts/bakery_fresh-bread-activity-${id(made + 3_600_000, 22)}-AbCd`, undefined, "linkedin");
    const counts = { views: 300, likes: 20, comments: 4, shares: 2, saves: 0, at: NOW.toISOString() };
    const posts: ImportedPost[] = [
      // The same post, by its share number: made 1 ms later.
      imported("l1", null, `urn:li:share:${id(made + 1, 33)}`, counts),
      // Another post by its ugcPost number and with its publishing time, an hour later.
      { ...imported("l2", null, "urn:li:ugcPost:1234", { ...counts, views: 900 }), publishedAt: new Date(made + 3_600_000 + 400).toISOString() },
      // A post of another day: never matched.
      imported("l3", null, `urn:li:share:${id(made - 86_400_000, 44)}`, { ...counts, views: 5 }),
    ];
    const api = { ...bundle([]), importedPosts: vi.fn(async () => ({ posts, total: posts.length })) };
    expect(await refreshProjectConnected({ projectId: mine.id, channel: "linkedin", which: "all" }, undefined, NOW, api)).toMatchObject({ state: "done", updated: 2, missing: 0 });
    const rows = await rowsOf(who, mine.id);
    expect(rows.get(byShare)).toMatchObject({ counts: [300, 20, 4, 2, null], source: "connected" });
    expect(rows.get(byDate)).toMatchObject({ counts: [900, 20, 4, 2, null], source: "connected" });
  });

  it("matches no LinkedIn post by time when two were made that close together", async () => {
    const made = Date.parse("2026-03-05T09:00:00.000Z");
    const id = (ms: number, low: number) => ((BigInt(ms) << BigInt(22)) | BigInt(low)).toString();
    const who = await workspace(["linkedin"]);
    const mine = await project(who);
    const row = await link(who, mine.id, `https://www.linkedin.com/feed/update/urn:li:activity:${id(made, 1)}/`, ["7"], "linkedin");
    const counts = { views: 300, likes: 20, comments: 4, shares: 2, saves: 0, at: NOW.toISOString() };
    const posts: ImportedPost[] = [imported("a", null, `urn:li:share:${id(made + 1_000, 2)}`, counts), imported("b", null, `urn:li:share:${id(made - 2_000, 3)}`, counts)];
    const api = { ...bundle([]), importedPosts: vi.fn(async () => ({ posts, total: posts.length })) };
    expect(await refreshProjectConnected({ projectId: mine.id, channel: "linkedin", which: "all" }, undefined, NOW, api)).toMatchObject({ updated: 0, missing: 1 });
    expect((await rowsOf(who, mine.id)).get(row)).toMatchObject({ counts: [7, null, null, null, null], source: "manual" });
  });

  it("refuses a new short link of a platform it reads, with how to copy the full address", async () => {
    const who = await workspace(["linkedin"]);
    const mine = await project(who);
    for (const [url, channel] of [["https://lnkd.in/p/aB3cD4eF", "linkedin"], ["https://vm.tiktok.com/ZMabc123/", "tiktok"], ["https://pin.it/3xYz", "pinterest"], ["https://www.facebook.com/share/r/1AbC/", "facebook"]]) {
      expect(await saveRow(who.actor, mine.id, null, fields(url, ["50"], channel), undefined, tick())).toMatchObject({ ok: false, error: "short_link" });
    }
    // A full address is taken.
    expect(await saveRow(who.actor, mine.id, null, fields("https://www.linkedin.com/posts/bakery_bread-activity-7312345678901234567-AbCd", ["50"], "linkedin"), undefined, tick())).toMatchObject({ ok: true });
  });

  it("imports nothing for a short link saved before they were refused, and says so; the row can still be saved", async () => {
    const who = await workspace(["tiktok"]);
    const mine = await project(who);
    // Saved with a full address, then turned into the short link an older row has.
    const short = await link(who, mine.id, "https://www.tiktok.com/@bakery/video/7399999999999999999", ["50"], "tiktok");
    await test.db.update(impactPublications).set({ url: "https://vm.tiktok.com/ZMabc123/", urlKey: urlKey("https://vm.tiktok.com/ZMabc123/") }).where(eq(impactPublications.id, short));
    expect(await saveRow(who.actor, mine.id, { recordId: short }, fields("https://vm.tiktok.com/ZMabc123/", ["50"], "tiktok"), undefined, tick())).toMatchObject({ ok: true });
    const api = bundle([]);
    expect(await refreshProjectConnected({ projectId: mine.id, channel: "tiktok", which: "new" }, undefined, NOW, api)).toEqual({ state: "done", checked: 1, updated: 0, missing: 0, unreadable: 1, importing: false });
    expect(api.importedPosts).not.toHaveBeenCalled();
    expect(api.startPostImport).not.toHaveBeenCalled();
    expect((await rowsOf(who, mine.id)).get(short)).toMatchObject({ counts: [50, null, null, null, null], source: "manual" });
  });

  it("starts with the newest posts of the platform a link is missing from", async () => {
    const who = await workspace(["pinterest"]);
    const mine = await project(who);
    await link(who, mine.id, "https://www.pinterest.com/pin/123456789012/", undefined, "pinterest");
    const api = bundle([]);
    expect((await refreshProjectConnected({ projectId: mine.id, channel: "pinterest", which: "new" }, undefined, NOW, api)).importing).toBe(true);
    expect(api.startPostImport).toHaveBeenCalledWith({ teamId: who.teamId, type: "PINTEREST", count: FIRST_IMPORT, onlyLatest: false });
  });

  it("says where each platform is connected", async () => {
    const who = await workspace(["linkedin"]);
    const links = await connectedLinks(who.orgId);
    expect(links.channels.linkedin).toEqual({ connected: true, connectHref: `/websites/${who.websiteId}/social#social-connections` });
    expect(links.channels.tiktok).toEqual({ connected: false, connectHref: `/websites/${who.websiteId}/videos?tab=settings` });
    expect(links.channels.facebook.connectHref).toBe(`/websites/${who.websiteId}/videos?tab=settings`);
  });

  it("reads every connected platform in the daily job", async () => {
    const who = await workspace(["instagram", "threads"]);
    const mine = await project(who);
    const insta = await link(who, mine.id, "https://www.instagram.com/p/DailyTwo1/");
    const threads = await link(who, mine.id, "https://www.threads.net/@bakery/post/C9abcDEF12", undefined, "threads");
    const counts = { views: 70, likes: 7, comments: 1, shares: 2, saves: 0, at: NOW.toISOString() };
    const posts: Record<string, ImportedPost[]> = {
      INSTAGRAM: [post("DailyTwo1", { ...counts, saves: 3 })],
      THREADS: [imported("th1", "https://www.threads.net/@bakery/post/C9abcDEF12", "17890000000000000", counts)],
    };
    const api = { ...bundle([]), importedPosts: vi.fn(async (_team: string, type: string) => ({ posts: posts[type] ?? [], total: (posts[type] ?? []).length })) };
    // Every step, however many workspaces the other tests left due.
    while ((await refreshConnectedBatch(undefined, hours(30), api)).more);
    const rows = await rowsOf(who, mine.id);
    expect(rows.get(insta)).toMatchObject({ counts: [70, 7, 1, 2, 3], source: "connected" });
    expect(rows.get(threads)).toMatchObject({ counts: [70, 7, 1, 2, null], source: "connected" });
  });
});

describe("a post's row without publisher, account and title", () => {
  it("takes the project's brand and a title from the link, and keeps a row's own when edited", async () => {
    const who = await workspace(false);
    const mine = await project(who);
    const bare = (url: string): RowFields => ({ ...fields(url, undefined, "facebook"), publisher: "", handle: "", title: "" });
    const added = await saveRow(who.actor, mine.id, null, bare("https://www.facebook.com/reel/1739514311096357"), undefined, tick());
    if (!added.ok) throw new Error(added.error);
    expect((await rowsOf(who, mine.id)).get(added.id)).toMatchObject({ publisher: "Alpine Bakery", handle: null, title: "facebook.com/reel/1739514311096357", relationship: "owned" });

    const own = await link(who, mine.id, "https://www.instagram.com/p/KeepTitle1/");
    await saveRow(who.actor, mine.id, { recordId: own }, { ...bare("https://www.instagram.com/p/KeepTitle1/"), channel: "instagram" }, undefined, tick());
    expect((await rowsOf(who, mine.id)).get(own)).toMatchObject({ publisher: "Alpine Bakery", title: "Fresh bread" });
  });
});

describe("Google Business Profile, no longer a channel", () => {
  it("puts a new Google Maps link under Other, and keeps an older row where it was", async () => {
    const who = await workspace(false);
    const mine = await project(who);
    const added = await saveRow(who.actor, mine.id, null, { ...fields("https://maps.app.goo.gl/abc123", undefined, ""), publisher: "", title: "" }, undefined, tick());
    if (!added.ok) throw new Error(added.error);
    expect((await rowsOf(who, mine.id)).get(added.id)).toMatchObject({ channel: "other" });

    const [old] = await test.db.insert(impactPublications).values({ projectId: mine.id, channel: "google_business", publisher: "Alpine Bakery", title: "Our shop", url: "https://maps.app.goo.gl/old123", urlKey: "maps.app.goo.gl/old123", recordedOn: "2026-12-01", views: 5 }).returning();
    const saved = await saveRow(who.actor, mine.id, { recordId: old.id }, { ...fields("https://maps.app.goo.gl/old123", ["6"], "google_business"), publisher: "", title: "" }, undefined, tick());
    expect(saved.ok).toBe(true);
    expect((await rowsOf(who, mine.id)).get(old.id)).toMatchObject({ channel: "google_business", title: "Our shop", counts: [6, null, null, null, null] });
  });
});

describe("older posts and what the platform sent", () => {
  const fbPost = (id: string, publishedAt: string, values: ImportedNumbers | null = numbers(40)): ImportedPost => ({ id: `imp_${id}`, permalink: `https://www.facebook.com/reel/${id}`, externalId: null, numbers: values, publishedAt });
  /** bundle.social with these imported Facebook posts, this import history and this much import room left. */
  function facebook(posts: ImportedPost[], imports: PostImport[] = [], remaining: number | null = 80) {
    const api = bundle(posts, imports);
    return {
      ...api,
      importedPostsDetail: vi.fn(async (_team: string, _type: string, offset: number, limit: number) => ({
        posts: posts.slice(offset, offset + limit).map((post) => ({ ...post, kind: "REEL", extra: {} })),
        total: posts.length,
        remaining,
      })),
    } satisfies ConnectedApi;
  }
  const twenty = Array.from({ length: 20 }, (_, i) => fbPost(String(500000000000 + i), `2026-12-${String(i + 1).padStart(2, "0")}T10:00:00.000Z`));

  it("asks for more posts than are already imported when a link is still not found", async () => {
    const who = await workspace(["facebook"]);
    const mine = await project(who);
    await link(who, mine.id, "https://www.facebook.com/reel/400000000001", undefined, "facebook");
    const api = facebook(twenty, [{ id: "i1", status: "COMPLETED", createdAt: hours(-3).toISOString(), error: null, requestedCount: FIRST_IMPORT, onlyLatest: false }]);
    expect(await importOlderPosts({ projectId: mine.id, channel: "facebook" }, undefined, NOW, api)).toEqual({ state: "started", asked: 20 + OLDER_STEP });
    expect(api.startPostImport).toHaveBeenCalledWith({ teamId: who.teamId, type: "FACEBOOK", count: 20 + OLDER_STEP, onlyLatest: false });
  });

  it("asks for no more than the import room left, and nothing when there is none", async () => {
    const who = await workspace(["facebook"]);
    const mine = await project(who);
    await link(who, mine.id, "https://www.facebook.com/reel/400000000002", undefined, "facebook");
    const some = facebook(twenty, [], 5);
    expect(await importOlderPosts({ projectId: mine.id, channel: "facebook" }, undefined, NOW, some)).toEqual({ state: "started", asked: 25 });
    const none = facebook(twenty, [], 0);
    expect(await importOlderPosts({ projectId: mine.id, channel: "facebook" }, undefined, NOW, none)).toEqual({ state: "no_room", asked: 0 });
    expect(none.startPostImport).not.toHaveBeenCalled();
  });

  it("looks once a day, waits for a running import, and does nothing when every link is found", async () => {
    const who = await workspace(["facebook"]);
    const mine = await project(who);
    await link(who, mine.id, "https://www.facebook.com/reel/400000000003", undefined, "facebook");
    const lately = facebook(twenty, [{ id: "i2", status: "COMPLETED", createdAt: hours(-2).toISOString(), error: null, requestedCount: 50, onlyLatest: false }]);
    expect(await importOlderPosts({ projectId: mine.id, channel: "facebook" }, undefined, NOW, lately)).toEqual({ state: "wait", asked: 0 });
    const yesterday = facebook(twenty, [{ id: "i2", status: "COMPLETED", createdAt: hours(-25).toISOString(), error: null, requestedCount: 50, onlyLatest: false }]);
    expect((await importOlderPosts({ projectId: mine.id, channel: "facebook" }, undefined, NOW, yesterday)).state).toBe("started");
    const running = facebook(twenty, [{ id: "i3", status: "FETCHING_POSTS", createdAt: NOW.toISOString(), error: null }]);
    expect(await importOlderPosts({ projectId: mine.id, channel: "facebook" }, undefined, NOW, running)).toEqual({ state: "importing", asked: 0 });
    const there = facebook([...twenty, fbPost("400000000003", "2026-12-09T10:00:00.000Z")]);
    expect(await importOlderPosts({ projectId: mine.id, channel: "facebook" }, undefined, NOW, there)).toEqual({ state: "found", asked: 0 });
    expect(there.startPostImport).not.toHaveBeenCalled();
  });

  it("lists what the platform sent, newest first, and which posts a link opens", async () => {
    const who = await workspace(["facebook"]);
    const mine = await project(who);
    await link(who, mine.id, "https://www.facebook.com/reel/500000000003", undefined, "facebook");
    await link(who, mine.id, "https://www.facebook.com/reel/400000000009", undefined, "facebook");
    const api = facebook(twenty, [{ id: "i1", status: "COMPLETED", createdAt: hours(-3).toISOString(), error: null, requestedCount: 20, onlyLatest: false }], 80);
    const sent = await connectedSent({ projectId: mine.id, channel: "facebook" }, undefined, api);
    expect(sent).toMatchObject({ state: "done", total: 20, remaining: 80, imports: [{ status: "COMPLETED", requestedCount: 20, onlyLatest: false }] });
    expect(sent.posts[0].publishedAt).toBe("2026-12-20T10:00:00.000Z");
    expect(sent.posts.filter((post) => post.matched).map((post) => post.permalink)).toEqual(["https://www.facebook.com/reel/500000000003"]);
    expect(sent.links).toEqual(
      expect.arrayContaining([
        { url: "https://www.facebook.com/reel/500000000003", keys: ["500000000003"], matched: true },
        { url: "https://www.facebook.com/reel/400000000009", keys: ["400000000009"], matched: false },
      ]),
    );
    // Reads only: nothing imported.
    expect(api.startPostImport).not.toHaveBeenCalled();
  });

  it("says when the platform is not connected", async () => {
    const who = await workspace([]);
    const mine = await project(who);
    await link(who, mine.id, "https://www.facebook.com/reel/400000000010", undefined, "facebook");
    expect((await connectedSent({ projectId: mine.id, channel: "facebook" }, undefined, facebook([]))).state).toBe("not_connected");
    expect((await importOlderPosts({ projectId: mine.id, channel: "facebook" }, undefined, NOW, facebook([]))).state).toBe("not_connected");
  });
});
