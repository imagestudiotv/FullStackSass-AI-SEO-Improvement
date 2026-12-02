import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { user } from "@/lib/db/auth-tables";
import { blogCommentUpvotes, blogComments, blogPosts, blogPostUpvotes } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Automatic engagement on a new blog post (ticket 2026-12-02, point 10) on a
 * disposable database: off without BLOG_TEAM_PROFILES; never an account
 * made; each profile upvotes the post, comments once and upvotes the
 * others' comments; a second run (or a translation published later) adds
 * nothing; comments are checked; the label shows on the team's comments.
 * Claude and the queue are mocked: no call costs anything.
 */

const state = vi.hoisted(() => ({ db: null as unknown, queued: [] as unknown[], ask: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("@/inngest/client", () => ({ inngest: { createFunction: (config: unknown, handler: unknown) => ({ config, handler }) } }));
vi.mock("@/inngest/send", () => ({ queueJob: async (event: unknown) => (state.queued.push(event), true) }));
vi.mock("@/lib/blog/autopilot/model", async (original) => ({
  ...(await original<typeof import("@/lib/blog/autopilot/model")>()),
  askClaude: state.ask,
}));

import { postEngagement } from "@/lib/blog/engagement";
import {
  addTeamComment,
  checkedComment,
  loadTeamEngagement,
  pauseMinutes,
  scheduleTeamEngagement,
  teamComments,
  teamUpvoteComment,
  teamUpvotePost,
  writeTeamComments,
} from "@/lib/blog/team-engagement";
import { parseTeamProfiles, resolveTeamProfiles } from "@/lib/blog/team-profiles";
import { blogTeamEngagement } from "@/inngest/functions/blog-team-engagement";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  state.queued = [];
  state.ask.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

async function member(name: string, email = `${randomUUID().slice(0, 8)}@example.test`) {
  const id = `u_${randomUUID().slice(0, 8)}`;
  await test.db.insert(user).values({ id, name, email });
  return id;
}

let n = 0;
async function post(fields: Partial<typeof blogPosts.$inferInsert> = {}) {
  n += 1;
  const [row] = await test.db
    .insert(blogPosts)
    .values({
      slug: `team-post-${n}-${randomUUID().slice(0, 6)}`,
      title: `How to write a short answer ${n}`,
      description: "About short answers.",
      category: "Guides",
      author: "RepGet team",
      shortAnswer: "Answer the question in the first lines.",
      tldr: ["Put the answer first.", "Keep it under 400 characters.", "Back it with the article."],
      bodyHtml: "<h2>Why it matters</h2><p>Readers scan.</p>",
      status: "published",
      publishedAt: new Date(),
      ...fields,
    })
    .returning({ id: blogPosts.id, discussionId: blogPosts.discussionId });
  return row;
}

const usage = { inputTokens: 3000, outputTokens: 600, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0.024 };

/** Three profiles, as Daniel listed them; the emails are made up. */
async function threeProfiles() {
  // A fresh set per test (emails are unique); the first written in capitals, as a person might type it.
  const tag = randomUUID().slice(0, 6);
  const repget = await member("RepGet", `team-${tag}@repget.example`);
  const dumitru = await member("Dumitru Culiuc", `dumitru-${tag}@partner.example`);
  const studio = await member("Image Studio", `studio-${tag}@imagestudio.example`);
  vi.stubEnv("BLOG_TEAM_PROFILES", `team:TEAM-${tag.toUpperCase()}@repget.example, partner:dumitru-${tag}@partner.example; ${studio}, nobody@missing.example`);
  return { repget, dumitru, studio };
}

describe("the setting", () => {
  it("reads roles, emails and ids, and drops repeats", () => {
    expect(parseTeamProfiles(" team:A@x.io , partner: b@y.io\nu_123; a@x.io ;; ")).toEqual([
      { role: "team", ref: "a@x.io" },
      { role: "partner", ref: "b@y.io" },
      { role: "team", ref: "u_123" },
    ]);
    expect(parseTeamProfiles(undefined)).toEqual([]);
    expect(parseTeamProfiles("")).toEqual([]);
  });

  it("is off when unset: nothing queued, no plan, no labels", async () => {
    vi.stubEnv("BLOG_TEAM_PROFILES", "");
    const { id } = await post();
    expect(await scheduleTeamEngagement(id)).toBe(false);
    expect(state.queued).toEqual([]);
    expect(await loadTeamEngagement(id)).toBeNull();
  });

  it("uses only accounts that exist, in the setting's order, and never creates one", async () => {
    const { repget, dumitru, studio } = await threeProfiles();
    const before = (await test.db.select({ id: user.id }).from(user)).length;
    expect(await resolveTeamProfiles()).toEqual([
      { userId: repget, name: "RepGet", role: "team" },
      { userId: dumitru, name: "Dumitru Culiuc", role: "partner" },
      { userId: studio, name: "Image Studio", role: "team" },
    ]);
    expect((await test.db.select({ id: user.id }).from(user)).length).toBe(before);
  });
});

describe("the comments the AI writes", () => {
  it("are checked: no addresses, not too short or long", () => {
    expect(checkedComment("Putting the answer in the first two lines is the part most of our own drafts get wrong.")).toBeTruthy();
    expect(checkedComment("Too short.")).toBeNull();
    expect(checkedComment("Read more on https://example.com about this point in the article, it explains a lot.")).toBeNull();
    expect(checkedComment("Read more on example.com about this point in the article, it explains a lot more.")).toBeNull();
    expect(checkedComment("Write to me at someone@example.org about this point in the article, it explains a lot.")).toBeNull();
    expect(checkedComment("x".repeat(700))).toBeNull();
  });

  it("are asked for in one call, in the post's language, one per profile without a comment", async () => {
    const { repget, dumitru, studio } = await threeProfiles();
    const { id } = await post({ locale: "it" });
    const plan = (await loadTeamEngagement(id))!;
    state.ask.mockResolvedValueOnce({
      value: {
        comments: [
          { profile: 1, body: "Mettere la risposta nelle prime righe è la parte che anche noi dimentichiamo più spesso nelle bozze." },
          { profile: 2, body: "Visit www.example.com for the full checklist, which covers the same steps in more detail." },
          { profile: 3, body: "Mi chiedo quanto debba essere lunga la risposta breve per un sito di fotografia con pochi testi." },
          { profile: 9, body: "Un commento per un profilo che non esiste e che quindi non deve essere pubblicato da nessuno." },
        ],
      },
      usage,
    });
    const written = await writeTeamComments(plan);
    const request = state.ask.mock.calls[0][0];
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.effort).toBe("low");
    expect(request.system).toContain("Written in Italian");
    expect(request.system).toContain("No links");
    expect(request.request).toContain("Dumitru Culiuc");
    expect(request.request).toContain("Put the answer first.");
    expect(written.costUsd).toBe(0.024);
    // The one with an address is left out; the unknown profile too.
    expect(written.comments.map((comment) => comment.userId)).toEqual([repget, studio]);
    expect(dumitru).toBeTruthy();
  });
});

describe("the job", () => {
  /** Runs the Inngest function's handler with a step that runs at once and records its sleeps. */
  async function run(postId: string) {
    const sleeps: string[] = [];
    const step = {
      run: async (_id: string, work: () => unknown) => JSON.parse(JSON.stringify((await work()) ?? null)),
      sleep: async (_id: string, duration: string) => void sleeps.push(duration),
    };
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const handler = (blogTeamEngagement as unknown as { handler: (ctx: unknown) => Promise<unknown> }).handler;
    const result = await handler({ event: { data: { postId } }, step, logger, attempt: 0, maxAttempts: 4 });
    return { result, sleeps };
  }

  it("upvotes, comments once per profile, upvotes the others' comments - and a second run adds nothing", async () => {
    const { repget, dumitru, studio } = await threeProfiles();
    const { id, discussionId } = await post();
    state.ask.mockResolvedValue({
      value: {
        comments: [
          { profile: 1, body: "The part about answering in the first lines is what we check first in every draft we review." },
          { profile: 2, body: "Would a short answer this direct work for a service page too, or only for articles like this one?" },
          { profile: 3, body: "Keeping the answer under 400 characters is the step I would start with on our own studio pages." },
        ],
      },
      usage,
    });
    const { sleeps } = await run(id);
    expect(sleeps.length).toBe(3 + 3 + 3);
    for (const sleep of sleeps) expect(sleep).toMatch(/^[1-6]m$/);

    const upvoters = (await test.db.select({ userId: blogPostUpvotes.userId }).from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, discussionId))).map((row) => row.userId);
    expect(upvoters.sort()).toEqual([repget, dumitru, studio].sort());
    const comments = await teamComments(discussionId, [repget, dumitru, studio]);
    expect(comments).toHaveLength(3);
    for (const comment of comments) {
      const votes = await test.db.select({ userId: blogCommentUpvotes.userId }).from(blogCommentUpvotes).where(eq(blogCommentUpvotes.commentId, comment.id));
      expect(votes.map((vote) => vote.userId).sort()).toEqual([repget, dumitru, studio].filter((userId) => userId !== comment.userId).sort());
    }

    // The page labels them: RepGet's own accounts "team", Dumitru "partner".
    const shown = await postEngagement(id, null);
    expect(Object.fromEntries(shown.comments.map((comment) => [comment.authorName, comment.badge]))).toEqual({
      RepGet: "team",
      "Dumitru Culiuc": "partner",
      "Image Studio": "team",
    });

    // Again (a retry, or a translation published later): nothing new, and no AI call.
    state.ask.mockClear();
    await run(id);
    expect(state.ask).not.toHaveBeenCalled();
    expect(await teamComments(discussionId, [repget, dumitru, studio])).toHaveLength(3);
    expect((await test.db.select().from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, discussionId))).length).toBe(3);
  });

  it("does nothing for a post that is not published, and still upvotes without the AI's comments", async () => {
    const { repget } = await threeProfiles();
    const draft = await post({ status: "draft", publishedAt: null });
    expect((await run(draft.id)).result).toEqual({ skipped: true });

    const live = await post();
    state.ask.mockRejectedValue(new Error("overloaded"));
    // Last try: the job goes on without comments.
    const sleeps: string[] = [];
    const handler = (blogTeamEngagement as unknown as { handler: (ctx: unknown) => Promise<unknown> }).handler;
    await handler({
      event: { data: { postId: live.id } },
      step: { run: async (_id: string, work: () => unknown) => work(), sleep: async (_id: string, d: string) => void sleeps.push(d) },
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      attempt: 3,
      maxAttempts: 4,
    });
    expect(await teamComments(live.discussionId, [repget])).toEqual([]);
    const [vote] = await test.db.select().from(blogPostUpvotes).where(and(eq(blogPostUpvotes.discussionId, live.discussionId), eq(blogPostUpvotes.userId, repget)));
    expect(vote).toBeTruthy();
  });

  it("never comments twice for a profile, even one whose comment was removed, and skips an unpublished post", async () => {
    const author = await member("RepGet");
    const { id, discussionId } = await post();
    const first = await addTeamComment(author, id, "The first comment, long enough to pass every check we have.");
    expect(first).toBeTruthy();
    await test.db.update(blogComments).set({ removedAt: new Date(), removedBy: "admin@example.test" }).where(eq(blogComments.id, first!));
    expect(await addTeamComment(author, id, "A second comment that must never be posted by the same profile.")).toBeNull();
    expect(await teamComments(discussionId, [author])).toEqual([]);
    expect(await teamUpvoteComment(author, first!)).toBe(false);

    const gone = await post({ status: "draft", publishedAt: null });
    expect(await teamUpvotePost(author, gone.id)).toBe(false);
    expect(await addTeamComment(author, gone.id, "A comment on a post that is not published must not be posted.")).toBeNull();
  });

  it("is queued once per post when on", async () => {
    await threeProfiles();
    const { id } = await post();
    expect(await scheduleTeamEngagement(id)).toBe(true);
    expect(state.queued).toEqual([{ id: `blog-team-engagement-${id}`, name: "blog/post.first-published", data: { postId: id } }]);
  });

  it("pauses the same for the same post, within the range", () => {
    expect(pauseMinutes("p", "upvote-0", 1, 4)).toBe(pauseMinutes("p", "upvote-0", 1, 4));
    for (let i = 0; i < 50; i += 1) {
      const value = pauseMinutes(`post-${i}`, "comment-0", 2, 6);
      expect(value).toBeGreaterThanOrEqual(2);
      expect(value).toBeLessThanOrEqual(6);
    }
  });
});
