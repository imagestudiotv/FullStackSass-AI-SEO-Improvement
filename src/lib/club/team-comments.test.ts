import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { blogProfiles, clubComments, clubNotifications, clubPosts, clubProfiles, platformControls, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The team profiles' automatic comments (Daniel, 22 Dec 2026) on the
 * migrations' own database (PGlite), with the AI mocked: who comments when,
 * what is skipped, and that nothing is posted twice.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
const ai = vi.hoisted(() => ({ ask: vi.fn(), track: vi.fn(), queue: vi.fn(async () => true) }));
vi.mock("@/lib/blog/autopilot/model", () => ({
  askClaude: ai.ask,
  SpentError: class SpentError extends Error {
    usage = { costUsd: 0 };
  },
}));
vi.mock("@/lib/spending/record", () => ({ trackPlatform: ai.track }));
vi.mock("@/inngest/send", () => ({ queueJob: ai.queue }));
vi.mock("@/inngest/client", () => ({ inngest: { createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) } }));
vi.mock("@/lib/ai/client", async (original) => ({ ...(await original<typeof import("@/lib/ai/client")>()), isAiConfigured: () => true }));

import { clubTeamComments as job } from "@/inngest/functions/club-team-comments";

import { createPost, setPostRemoved } from "./feed";
import { createPollPost } from "./polls";
import { ensureClubProfileForWebsite } from "./profiles";
import { checkedTeamComment, pickTeamProfiles, TEAM_COMMENT_WINDOWS, TEAM_COMMENTS_CONTROL_KEY, TEAM_COMMENTS_EVENT, teamCommentCount, teamCommentDelays, teamCommentSkip } from "./team-comment-rules";
import { planTeamComments, postTeamComment, scheduleTeamComments, teamCommentRows, writeTeamComments } from "./team-comments";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);
const MINUTE = 60_000;

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(() => {
  ai.ask.mockReset();
  ai.track.mockReset();
  ai.queue.mockClear();
});

async function account(): Promise<string> {
  const id = `u_${tag()}`;
  await test.db.insert(user).values({ id, name: "Owner", email: `${id}@mail.test`, emailVerified: true });
  return id;
}

async function business(owner?: string) {
  const userId = owner ?? (await account());
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `shop-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Shop ${tag()}`, description: "We bake bread.", industry: "Bakery", country: "Norway", language: "en", status: "ready" })
    .returning({ id: websites.id });
  const profile = await ensureClubProfileForWebsite(site.id, "sync");
  return { userId, id: profile!.id };
}

/** Three team profiles run by one made-up agency account; the earlier ones switched off. */
async function team() {
  await test.db.update(blogProfiles).set({ active: false });
  const owner = await account();
  const ids: string[] = [];
  for (let n = 0; n < 3; n += 1) {
    const [blog] = await test.db.insert(blogProfiles).values({ ownerUserId: owner, name: `Team ${n}`, slug: `team${n}-${tag()}`, sortOrder: n }).returning({ id: blogProfiles.id });
    const [club] = await test.db
      .insert(clubProfiles)
      .values({ blogProfileId: blog.id, handle: `team${n}-${tag()}`, businessName: `Team ${n}`, createdVia: "team", visibility: "visible" })
      .returning({ id: clubProfiles.id });
    ids.push(club.id);
  }
  return { owner, ids };
}

async function setSwitch(on: boolean) {
  await test.db
    .insert(platformControls)
    .values({ key: TEAM_COMMENTS_CONTROL_KEY, enabled: on, updatedBy: "admin@example.test", updatedAt: new Date() })
    .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on } });
}

const idOf = (result: { ok: boolean; id?: string; error?: string }) => {
  if (!result.ok || !result.id) throw new Error(result.error ?? "not created");
  return result.id;
};

const writes = (...bodies: string[]) =>
  ai.ask.mockResolvedValueOnce({ value: { comments: bodies.map((body, index) => ({ profile: index + 1, body })) }, usage: { inputTokens: 900, outputTokens: 120, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0.0061 } });

const THREE = ["The sourdough crust in the second photo looks perfect.", "Which flour do you use for the rye loaf?", "A Saturday bake sale is a lovely way to meet the street."];

/** Steps as Inngest runs them: each once, its result kept for a replay. */
function memoisedStep() {
  const done = new Map<string, unknown>();
  const ran: string[] = [];
  const slept: { id: string; until: string }[] = [];
  return {
    ran,
    slept,
    run: async (id: string, fn: () => unknown) => {
      if (done.has(id)) return done.get(id);
      ran.push(id);
      const result = JSON.parse(JSON.stringify((await fn()) ?? null));
      done.set(id, result);
      return result;
    },
    sleepUntil: async (id: string, until: Date) => {
      slept.push({ id, until: until.toISOString() });
    },
  };
}
type Handler = (input: unknown) => Promise<unknown>;
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const invoke = (postId: string, step: unknown) => (job as unknown as { handler: Handler }).handler({ event: { data: { postId } }, step, logger, attempt: 0, maxAttempts: 4 });

describe("the rules", () => {
  it("draws each comment's time within its window: 15-28 min, 1.5-4 h, 4.4-7 h", () => {
    expect(TEAM_COMMENT_WINDOWS).toEqual([
      [15, 28],
      [90, 240],
      [264, 420],
    ]);
    expect(teamCommentDelays(() => 0)).toEqual([15, 90, 264]);
    const late = teamCommentDelays(() => 0.9999999);
    late.forEach((minutes, index) => {
      expect(minutes).toBeLessThan(TEAM_COMMENT_WINDOWS[index][1]);
      expect(minutes).toBeGreaterThan(TEAM_COMMENT_WINDOWS[index][1] - 0.01);
    });
    for (let n = 0; n < 200; n += 1) {
      teamCommentDelays().forEach((minutes, index) => {
        expect(minutes).toBeGreaterThanOrEqual(TEAM_COMMENT_WINDOWS[index][0]);
        expect(minutes).toBeLessThan(TEAM_COMMENT_WINDOWS[index][1]);
      });
    }
  });

  it("gives a post 1, 2 or 3 comments, each as likely", () => {
    expect(teamCommentCount(() => 0)).toBe(1);
    expect(teamCommentCount(() => 0.33)).toBe(1);
    expect(teamCommentCount(() => 0.34)).toBe(2);
    expect(teamCommentCount(() => 0.66)).toBe(2);
    expect(teamCommentCount(() => 0.67)).toBe(3);
    expect(teamCommentCount(() => 0.9999999)).toBe(3);
    const seen = new Set<number>();
    for (let n = 0; n < 300; n += 1) seen.add(teamCommentCount());
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it("picks different team profiles", () => {
    for (let n = 0; n < 50; n += 1) {
      const picked = pickTeamProfiles(["a", "b", "c"], 3);
      expect(new Set(picked).size).toBe(3);
    }
    expect(pickTeamProfiles(["a", "b"], 3)).toHaveLength(2);
  });

  it("skips polls and posts with nothing to read, and keeps comments short and plain", () => {
    expect(teamCommentSkip({ kind: "poll", body: "Which bread do you like most?" })).toBe("poll");
    expect(teamCommentSkip({ kind: "post", body: "", alts: [null] })).toBe("nothing_to_read");
    expect(teamCommentSkip({ kind: "post", body: "", alts: ["Fresh rye loaves on a wooden shelf"] })).toBeNull();
    expect(checkedTeamComment("  Lovely   crust on these loaves. ")).toBe("Lovely crust on these loaves.");
    expect(checkedTeamComment("Too short")).toBeNull();
    expect(checkedTeamComment("Have a look at www.example.com for more.")).toBeNull();
    expect(checkedTeamComment("Great work, #bakery lovers will enjoy it.")).toBeNull();
    expect(checkedTeamComment("Use our coupon to get ten percent off today.")).toBeNull();
    expect(checkedTeamComment("x".repeat(281))).toBeNull();
  });
});

describe("automatic comments from the team profiles", () => {
  // Three comments unless a test says otherwise: the count is drawn with Math.random (teamCommentCount).
  beforeEach(() => vi.spyOn(Math, "random").mockReturnValue(0.99));
  afterEach(() => vi.restoreAllMocks());

  it("plans one comment when the draw says one, in the first window", async () => {
    await team();
    const shop = await business();
    await setSwitch(true);
    const postId = idOf(await createPost({ userId: shop.userId, profileId: shop.id, body: "Two new sourdough loaves this week." }));
    const plan = await planTeamComments(postId, { random: () => 0 });
    expect("rows" in plan && plan.rows).toHaveLength(1);
    const [post] = await test.db.select({ createdAt: clubPosts.createdAt }).from(clubPosts).where(eq(clubPosts.id, postId));
    const minutes = "rows" in plan ? (new Date(plan.rows[0].dueAt).getTime() - post.createdAt.getTime()) / MINUTE : -1;
    expect(minutes).toBeGreaterThanOrEqual(TEAM_COMMENT_WINDOWS[0][0]);
    expect(minutes).toBeLessThan(TEAM_COMMENT_WINDOWS[0][1]);
  });

  it("queues nothing while Admin's switch is off", async () => {
    await team();
    const shop = await business();
    const postId = idOf(await createPost({ userId: shop.userId, profileId: shop.id, body: "Fresh rye loaves every Saturday morning." }));
    await setSwitch(false);
    expect(await scheduleTeamComments(postId)).toBe(false);
    expect(ai.queue).not.toHaveBeenCalled();
    expect(await planTeamComments(postId)).toEqual({ skipped: "off" });
    await setSwitch(true);
    expect(await scheduleTeamComments(postId)).toBe(true);
    expect(ai.queue).toHaveBeenCalledWith({ id: `club-team-comments-${postId}`, name: TEAM_COMMENTS_EVENT, data: { postId } });
  });

  it("comments three times from three different team profiles at the planned times, each once, with one AI call", async () => {
    const { ids } = await team();
    const shop = await business();
    await setSwitch(true);
    const postId = idOf(await createPost({ userId: shop.userId, profileId: shop.id, body: "Fresh rye loaves every Saturday morning." }));
    writes(...THREE);
    const step = memoisedStep();
    const result = (await invoke(postId, step)) as { outcomes: string[]; costUsd: number };

    expect(result.outcomes).toEqual(["posted", "posted", "posted"]);
    expect(step.ran).toEqual(["plan", "write", "comment-1", "comment-2", "comment-3"]);
    expect(ai.ask).toHaveBeenCalledTimes(1);
    expect(ai.ask.mock.calls[0][0]).toMatchObject({ effort: "low", ownBlog: false });
    expect(ai.ask.mock.calls[0][0].request).toContain("Fresh rye loaves every Saturday morning.");
    // Recorded once in Admin -> Spending as the Network's.
    expect(ai.track).toHaveBeenCalledTimes(1);
    expect(ai.track.mock.calls[0][0]).toMatchObject({ kind: "llm", provider: "anthropic", purpose: "network_team_comments", costUsd: 0.0061, metadata: { postId } });

    const rows = await teamCommentRows([postId]);
    expect(new Set(rows.map((row) => row.teamProfileId))).toEqual(new Set(ids));
    const [post] = await test.db.select({ createdAt: clubPosts.createdAt }).from(clubPosts).where(eq(clubPosts.id, postId));
    const published = post.createdAt.getTime();
    rows.forEach((row, index) => {
      const minutes = (row.dueAt.getTime() - published) / MINUTE;
      expect(minutes).toBeGreaterThanOrEqual(TEAM_COMMENT_WINDOWS[index][0]);
      expect(minutes).toBeLessThan(TEAM_COMMENT_WINDOWS[index][1]);
      expect(step.slept[index]).toEqual({ id: `wait-${index + 1}`, until: row.dueAt.toISOString() });
    });
    const comments = await test.db.select({ body: clubComments.body, profileId: clubComments.profileId }).from(clubComments).where(eq(clubComments.postId, postId));
    expect(comments.map((comment) => comment.body).sort()).toEqual([...THREE].sort());
    // The shop is told, as for any comment.
    const told = await test.db.select().from(clubNotifications).where(eq(clubNotifications.postId, postId));
    expect(told.filter((row) => row.kind === "comment")).toHaveLength(3);

    // A replay of the whole job, or a retried step, posts and pays nothing more.
    const again = memoisedStep();
    expect(((await invoke(postId, again)) as { outcomes: string[] }).outcomes).toEqual([]);
    expect(await postTeamComment(postId, 1)).toBe("already");
    expect(await writeTeamComments(postId)).toEqual({ written: 0, costUsd: 0 });
    expect(ai.ask).toHaveBeenCalledTimes(1);
    expect(await test.db.select().from(clubComments).where(eq(clubComments.postId, postId))).toHaveLength(3);
  });

  it("keeps its plan: a second plan reads the same profiles and times back", async () => {
    await team();
    const shop = await business();
    await setSwitch(true);
    const postId = idOf(await createPost({ userId: shop.userId, profileId: shop.id, body: "Our new oven arrives on Monday." }));
    const first = await planTeamComments(postId, { random: () => 0.2 });
    const second = await planTeamComments(postId, { random: () => 0.9 });
    expect(second).toEqual(first);
  });

  it("stops when the post is removed or deleted before a comment's time", async () => {
    await team();
    const shop = await business();
    await setSwitch(true);
    const postId = idOf(await createPost({ userId: shop.userId, profileId: shop.id, body: "Open late on Friday for the market." }));
    writes(...THREE);
    await planTeamComments(postId);
    await writeTeamComments(postId);
    expect(await postTeamComment(postId, 1)).toBe("posted");
    await setPostRemoved(postId, true, "admin@example.test");
    expect(await postTeamComment(postId, 2)).toBe("gone");
    expect(await postTeamComment(postId, 2)).toBe("already");
    expect(await test.db.select().from(clubComments).where(eq(clubComments.postId, postId))).toHaveLength(1);
  });

  it("stops when the switch is turned off during a run", async () => {
    await team();
    const shop = await business();
    await setSwitch(true);
    const postId = idOf(await createPost({ userId: shop.userId, profileId: shop.id, body: "We now deliver to the next town too." }));
    writes(...THREE);
    await planTeamComments(postId);
    await writeTeamComments(postId);
    await setSwitch(false);
    expect(await postTeamComment(postId, 1)).toBe("off");
    expect(await test.db.select().from(clubComments).where(eq(clubComments.postId, postId))).toHaveLength(0);
  });

  it("never comments on a team profile's post, a poll, a post of a team owner's own business, or a removed post", async () => {
    const { owner, ids } = await team();
    await setSwitch(true);
    const teamPost = idOf(await createPost({ userId: owner, profileId: ids[0], body: "RepGet news for the whole network today." }));
    expect(await planTeamComments(teamPost)).toEqual({ skipped: "team" });

    const shop = await business();
    const poll = await createPollPost({ userId: shop.userId, profileId: shop.id, question: "Which bread should we bake next week?", options: ["Rye", "Spelt"] });
    expect(await planTeamComments(idOf(poll))).toEqual({ skipped: "poll" });

    const removed = idOf(await createPost({ userId: shop.userId, profileId: shop.id, body: "A post that will be taken down soon." }));
    await setPostRemoved(removed, true, "admin@example.test");
    expect(await planTeamComments(removed)).toEqual({ skipped: "gone" });

    // The agency's own business: none of its team profiles comments on its account's post.
    const own = await business(owner);
    const ownPost = idOf(await createPost({ userId: owner, profileId: own.id, body: "Our own shop has a new window display." }));
    expect(await planTeamComments(ownPost)).toEqual({ skipped: "no_team" });
    expect(ai.ask).not.toHaveBeenCalled();
  });

  it("posts nothing for a comment the AI did not write well", async () => {
    await team();
    const shop = await business();
    await setSwitch(true);
    const postId = idOf(await createPost({ userId: shop.userId, profileId: shop.id, body: "Our cinnamon buns are back for winter." }));
    writes("Visit www.example.com now", THREE[1], THREE[2]);
    await planTeamComments(postId);
    expect((await writeTeamComments(postId)).written).toBe(2);
    expect(await postTeamComment(postId, 1)).toBe("no_text");
    expect(await postTeamComment(postId, 2)).toBe("posted");
  });
});
