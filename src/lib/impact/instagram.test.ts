import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { impactProjects, impactPublications, socialAccounts, socialTeams, websites } from "@/lib/db/schema";
import type { ImportedNumbers, ImportedPost, PostImport } from "@/lib/social/bundle";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Instagram numbers in RepGet Impact through the workspace's connected
 * Instagram (bundle.social's post import), on a database made from the real
 * migrations (0134 included). bundle.social is a stand-in: no request leaves
 * the computer.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));

import { FIRST_IMPORT, instagramConnection, NEXT_IMPORT, refreshInstagramBatch, refreshProjectInstagram, type InstagramApi } from "./instagram";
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

async function workspace(connected = true): Promise<Workspace> {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: NOW });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: NOW });
  const domain = `${tag()}.example`;
  const [site] = await test.db.insert(websites).values({ organizationId: orgId, url: `https://${domain}`, domain }).returning();
  const teamId = `team_${tag()}`;
  await test.db.insert(socialTeams).values({ websiteId: site.id, teamId });
  if (connected) await test.db.insert(socialAccounts).values({ websiteId: site.id, platform: "instagram", username: "bakery", bundleAccountId: `acc_${tag()}`, warmupEndsAt: NOW });
  return { actor: { userId, admin: null }, orgId, websiteId: site.id, teamId };
}

async function project(who: Workspace, sample = false) {
  const [row] = await test.db
    .insert(impactProjects)
    .values({ organizationId: who.orgId, name: "Bread week", preparedBy: "Alpine Bakery", slug: `p-${tag()}`, reportReference: `RGI-${tag()}`, isSample: sample })
    .returning();
  return row;
}

const fields = (url: string, counts: string[] = ["", "", "", "", ""]): RowFields => ({ url, channel: "instagram", publisher: "Alpine Bakery", title: "Fresh bread", relationship: "owned", counts, recordedOn: "2026-12-19", inReport: true });

async function link(who: Workspace, projectId: string, url: string, counts?: string[]) {
  const added = await saveRow(who.actor, projectId, null, fields(url, counts), undefined, tick());
  if (!added.ok) throw new Error(added.error);
  return added.id;
}

const numbers = (views: number, at: string | null = NOW.toISOString()): ImportedNumbers => ({ views, likes: Math.floor(views / 10), comments: 2, shares: 3, saves: 4, at });
const post = (code: string, values: ImportedNumbers | null, kind = "p"): ImportedPost => ({ id: `imp_${code}`, permalink: `https://www.instagram.com/${kind}/${code}/`, numbers: values });

/** bundle.social with these imported posts and this import history. */
function bundle(posts: ImportedPost[], imports: PostImport[] = [], fail = false) {
  return {
    importedPosts: vi.fn(async (_team: string, _type: string, offset: number, limit: number) => {
      if (fail) throw new Error("bundle.social GET failed (500)");
      return { posts: posts.slice(offset, offset + limit), total: posts.length };
    }),
    postImports: vi.fn(async () => imports),
    startPostImport: vi.fn(async () => ({ id: "import_new", status: "PENDING", createdAt: NOW.toISOString(), error: null })),
    refreshImportedPost: vi.fn(async () => numbers(999)),
  } satisfies InstagramApi;
}

const rowsOf = async (who: Workspace, projectId: string) => new Map((await readManageProject(who.actor, projectId, undefined, tick()))!.project.rows.map((row) => [row.recordId, row]));

describe("Instagram numbers from the connected account", () => {
  it("fills the five numbers of the account's own posts, whatever way the link is written", async () => {
    const who = await workspace();
    const mine = await project(who);
    const reel = await link(who, mine.id, "https://www.instagram.com/bakery/reel/ReelCode1/?igsh=abc");
    const photo = await link(who, mine.id, "https://instagram.com/p/PhotoCode2", ["7"]);
    const api = bundle([post("ReelCode1", numbers(1200), "reel"), post("PhotoCode2", numbers(300))]);
    expect(await refreshProjectInstagram({ projectId: mine.id, which: "all" }, undefined, NOW, api)).toEqual({ state: "done", checked: 2, updated: 2, missing: 0, importing: false });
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
    expect(await refreshProjectInstagram({ projectId: mine.id, which: "new" }, undefined, NOW, api)).toEqual({ state: "done", checked: 1, updated: 0, missing: 1, importing: true });
    expect(api.startPostImport).toHaveBeenCalledWith({ teamId: who.teamId, type: "INSTAGRAM", count: FIRST_IMPORT, onlyLatest: false });
    expect((await rowsOf(who, mine.id)).get(missing)).toMatchObject({ counts: [50, 5, null, null, null], source: "manual" });

    // A running import is waited for; a finished one is not repeated for 12 hours, then only the newest few.
    const running = bundle([], [{ id: "i1", status: "FETCHING_POSTS", createdAt: NOW.toISOString(), error: null }]);
    expect((await refreshProjectInstagram({ projectId: mine.id, which: "new" }, undefined, NOW, running)).importing).toBe(true);
    expect(running.startPostImport).not.toHaveBeenCalled();
    const done = [{ id: "i1", status: "COMPLETED", createdAt: NOW.toISOString(), error: null }];
    const soon = bundle([], done);
    expect((await refreshProjectInstagram({ projectId: mine.id, which: "new" }, undefined, hours(2), soon)).importing).toBe(false);
    expect(soon.startPostImport).not.toHaveBeenCalled();
    const later = bundle([], done);
    await refreshProjectInstagram({ projectId: mine.id, which: "new" }, undefined, hours(13), later);
    expect(later.startPostImport).toHaveBeenCalledWith({ teamId: who.teamId, type: "INSTAGRAM", count: NEXT_IMPORT, onlyLatest: true });
  });

  it("asks for fresh numbers when the imported ones are old", async () => {
    const who = await workspace();
    const mine = await project(who);
    const old = await link(who, mine.id, "https://www.instagram.com/p/OldNumbers/");
    const api = bundle([post("OldNumbers", numbers(10, "2026-12-10T00:00:00Z"))]);
    await refreshProjectInstagram({ projectId: mine.id, which: "all" }, undefined, NOW, api);
    expect(api.refreshImportedPost).toHaveBeenCalledWith("imp_OldNumbers", "INSTAGRAM");
    expect((await rowsOf(who, mine.id)).get(old)).toMatchObject({ counts: [999, 99, 2, 3, 4], source: "connected" });
  });

  it("keeps the connected likes and comments when the row is edited, until the link is another one", async () => {
    const who = await workspace();
    const mine = await project(who);
    const id = await link(who, mine.id, "https://www.instagram.com/p/KeepMine1/");
    await refreshProjectInstagram({ projectId: mine.id, which: "all" }, undefined, NOW, bundle([post("KeepMine1", numbers(500))]));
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
    expect(await refreshProjectInstagram({ projectId: mine.id, which: "all" }, undefined, NOW, api)).toMatchObject({ state: "done", updated: 1 });
    // Fresh numbers were asked for once; still none, so the typed views, shares and saves stay.
    expect(api.refreshImportedPost).toHaveBeenCalledWith("imp_NoViews12", "INSTAGRAM");
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [1001, 68, 16, 5, 2], source: "connected" });

    // They can still be typed by hand on the connected row, and Instagram's own views replace them once it gives them.
    await saveRow(who.actor, mine.id, { recordId: id }, fields("https://www.instagram.com/p/NoViews12/", ["1200", "1", "1", "6", "3"]), undefined, tick());
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [1200, 68, 16, 6, 3], source: "connected" });
    await refreshProjectInstagram({ projectId: mine.id, which: "all" }, undefined, hours(1), bundle([post("NoViews12", blind)]));
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [999, 99, 2, 3, 4], source: "connected" });
  });

  it("changes nothing without a connected Instagram, without bundle.social, or when it does not answer", async () => {
    const lonely = await workspace(false);
    const theirs = await project(lonely);
    await link(lonely, theirs.id, "https://www.instagram.com/p/NoAccount1/", ["8"]);
    const api = bundle([post("NoAccount1", numbers(100))]);
    expect((await refreshProjectInstagram({ projectId: theirs.id, which: "all" }, undefined, NOW, api)).state).toBe("not_connected");
    expect(api.importedPosts).not.toHaveBeenCalled();
    expect(await instagramConnection(lonely.orgId)).toEqual({ on: true, connected: false, connectHref: `/websites/${lonely.websiteId}/videos?tab=settings` });

    const who = await workspace();
    const mine = await project(who);
    const id = await link(who, mine.id, "https://www.instagram.com/p/Refused12/", ["8"]);
    expect((await refreshProjectInstagram({ projectId: mine.id, which: "all" }, undefined, NOW, bundle([], [], true))).state).toBe("refused");
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [8, null, null, null, null], source: "manual" });
    expect(await instagramConnection(who.orgId)).toMatchObject({ on: true, connected: true });

    vi.stubEnv("BUNDLE_SOCIAL_API_KEY", "");
    const never = bundle([post("Refused12", numbers(100))]);
    expect((await refreshProjectInstagram({ projectId: mine.id, which: "all" }, undefined, hours(1), never)).state).toBe("off");
    expect(await refreshInstagramBatch(undefined, NOW, never)).toEqual({ workspaces: 0, updated: 0, more: false });
    expect(never.importedPosts).not.toHaveBeenCalled();
    expect(await instagramConnection(who.orgId)).toEqual({ on: false, connected: false, connectHref: null });
  });

  it("refreshes by hand once in 15 minutes", async () => {
    const who = await workspace();
    const mine = await project(who);
    await link(who, mine.id, "https://www.instagram.com/p/Twice1234/");
    const api = bundle([post("Twice1234", numbers(5))]);
    const both = await Promise.all([refreshProjectInstagram({ projectId: mine.id, which: "all" }, undefined, NOW, api), refreshProjectInstagram({ projectId: mine.id, which: "all" }, undefined, NOW, api)]);
    expect(both.map((answer) => answer.state).sort()).toEqual(["done", "wait"]);
  });

  it("reads every workspace once a day in the daily job, not the demo projects", async () => {
    const who = await workspace();
    const mine = await project(who);
    const demo = await project(who, true);
    const id = await link(who, mine.id, "https://www.instagram.com/p/DailyOne1/");
    await test.db.insert(impactPublications).values({ projectId: demo.id, channel: "instagram", publisher: "Demo", title: "Demo", url: "https://www.instagram.com/p/DemoPost1/", recordedOn: "2026-12-21", views: 1 });
    const api = bundle([post("DailyOne1", numbers(40)), post("DemoPost1", numbers(7777))]);
    const first = await refreshInstagramBatch(undefined, NOW, api);
    expect(first.updated).toBeGreaterThanOrEqual(1);
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [40, 4, 2, 3, 4], source: "connected" });
    const [demoRow] = await test.db.select().from(impactPublications).where(eq(impactPublications.projectId, demo.id));
    expect(demoRow).toMatchObject({ views: 1, source: "manual" });
    // Asked: the same workspace waits 12 hours.
    const again = bundle([post("DailyOne1", numbers(41))]);
    await refreshInstagramBatch(undefined, hours(1), again);
    expect(again.importedPosts.mock.calls.some(([team]) => team === who.teamId)).toBe(false);
    await refreshInstagramBatch(undefined, hours(13), again);
    expect((await rowsOf(who, mine.id)).get(id)).toMatchObject({ counts: [41, 4, 2, 3, 4] });
  });
});
