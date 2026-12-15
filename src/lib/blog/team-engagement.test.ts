import { randomUUID } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { user } from "@/lib/db/auth-tables";
import { blogCommentUpvotes, blogComments, blogPosts, blogPostUpvotes, blogProfiles, platformControls } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Automatic engagement on a new blog post (ticket 2026-12-02, point 10) on a
 * disposable database, with the profiles run from ONE owner account
 * (blog_profiles): off unless the switch is on and a profile is active;
 * never an account made; each profile upvotes the post, comments once and
 * upvotes the others' comments, as its owner with its profile id; a second
 * run (or a translation published later) adds nothing; comments are
 * checked; the page shows the profile's name, picture, link and label; the
 * owner's own state is untouched. Claude and the queue are mocked: no call
 * costs anything.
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

import { discoverProgress, postEngagement, setPostUpvote, viewerEngagement } from "@/lib/blog/engagement";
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
  writerInstructions,
} from "@/lib/blog/team-engagement";
import { activeTeamProfiles, engagingTeamProfiles, TEAM_ENGAGEMENT_CONTROL_KEY } from "@/lib/blog/team-profiles";
import { blogTeamEngagement } from "@/inngest/functions/blog-team-engagement";

let test: TestDb;
beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com");
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  state.queued = [];
  state.ask.mockReset();
  // Every test starts with the switch off and no active profile (the database is shared by the file).
  await test.db.update(blogProfiles).set({ active: false });
  await switchTo(false);
});
afterEach(() => vi.unstubAllEnvs());

async function switchTo(enabled: boolean) {
  await test.db
    .insert(platformControls)
    .values({ key: TEAM_ENGAGEMENT_CONTROL_KEY, enabled })
    .onConflictDoUpdate({ target: platformControls.key, set: { enabled } });
}

async function member(name: string) {
  const id = `u_${randomUUID().slice(0, 8)}`;
  await test.db.insert(user).values({ id, name, email: `${id}@example.test` });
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

/** Daniel's three profiles, all owned by one account (the agency's); the switch on unless told otherwise. */
async function threeProfiles({ on = true } = {}) {
  const owner = await member("Agency owner");
  const tag = randomUUID().slice(0, 6);
  const rows = await test.db
    .insert(blogProfiles)
    .values([
      // Written out of order: the order column decides.
      { ownerUserId: owner, name: "Image Studio", slug: `image-studio-${tag}`, role: "partner", pictureUrl: "/images/blog-profiles/image-studio.webp", linkUrl: "https://imagestudio.com/", sortOrder: 30 },
      { ownerUserId: owner, name: "RepGet", slug: `repget-${tag}`, role: "team", pictureUrl: "/images/blog-profiles/repget.webp", linkUrl: "https://www.repget.com", sortOrder: 10 },
      { ownerUserId: owner, name: "Dumitru Culiuc", slug: `dumitru-culiuc-${tag}`, role: "team", pictureUrl: null, linkUrl: "https://dumitruculiuc.com/", sortOrder: 20 },
    ])
    .returning({ id: blogProfiles.id, name: blogProfiles.name });
  const id = (name: string) => rows.find((row) => row.name === name)!.id;
  if (on) await switchTo(true);
  return { owner, repget: id("RepGet"), dumitru: id("Dumitru Culiuc"), studio: id("Image Studio") };
}

describe("the switch and the profiles", () => {
  it("is off by default: nothing queued, no plan, even with active profiles", async () => {
    await threeProfiles({ on: false });
    const { id } = await post();
    expect(await engagingTeamProfiles()).toEqual([]);
    expect(await scheduleTeamEngagement(id)).toBe(false);
    expect(state.queued).toEqual([]);
    expect(await loadTeamEngagement(id)).toBeNull();
  });

  it("does nothing when on without an active profile", async () => {
    await switchTo(true);
    const { id } = await post();
    expect(await scheduleTeamEngagement(id)).toBe(false);
    expect(await loadTeamEngagement(id)).toBeNull();
  });

  it("uses the active profiles in their order, as their owner, and never creates an account", async () => {
    const before = (await test.db.select({ id: user.id }).from(user)).length;
    const { owner, repget, dumitru, studio } = await threeProfiles();
    await test.db.update(blogProfiles).set({ active: false }).where(eq(blogProfiles.id, dumitru));
    expect(await activeTeamProfiles()).toEqual([
      { profileId: repget, ownerUserId: owner, name: "RepGet", role: "team" },
      { profileId: studio, ownerUserId: owner, name: "Image Studio", role: "partner" },
    ]);
    // One account: the owner made by the test, nothing else.
    expect((await test.db.select({ id: user.id }).from(user)).length).toBe(before + 1);
  });

  it("is queued once per post when on", async () => {
    await threeProfiles();
    const { id } = await post();
    expect(await scheduleTeamEngagement(id)).toBe(true);
    expect(state.queued).toEqual([{ id: `blog-team-engagement-${id}`, name: "blog/post.first-published", data: { postId: id } }]);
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

  it("are English: one the model wrote in the article's language is left out (live test, 15 Dec)", () => {
    expect(checkedComment("Mettere la risposta nelle prime righe è la parte che anche noi dimentichiamo più spesso nelle bozze.")).toBeNull();
    expect(checkedComment("Ce que je retiens surtout, c'est de mettre la réponse dans les deux premières lignes de la page.")).toBeNull();
    expect(checkedComment("Partea cu răspunsul pus în primele rânduri este cea pe care o uităm cel mai des în ciornele noastre.")).toBeNull();
  });

  it("are asked for in one call, in English whatever the post's language (client, 2026-12-12), one per profile without a comment", async () => {
    const { repget, dumitru, studio } = await threeProfiles();
    const { id } = await post({ locale: "it" });
    const plan = (await loadTeamEngagement(id))!;
    expect(plan.profiles.map((profile) => profile.profileId)).toEqual([repget, dumitru, studio]);
    state.ask.mockResolvedValueOnce({
      value: {
        comments: [
          { profile: 1, body: "Putting the answer in the first lines is the part we forget most often in our own drafts." },
          { profile: 2, body: "Visit www.example.com for the full checklist, which covers the same steps in more detail." },
          { profile: 3, body: "I wonder how long the short answer should be for a photography site that has very little text." },
          { profile: 9, body: "Un commento per un profilo che non esiste e che quindi non deve essere pubblicato da nessuno." },
        ],
      },
      usage,
    });
    const written = await writeTeamComments(plan);
    const request = state.ask.mock.calls[0][0];
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.effort).toBe("low");
    expect(request.system).toContain("Written in English");
    expect(request.system).toContain("Always English, even when the article is in another language");
    expect(request.system).not.toContain("Italian");
    expect(plan.locale).toBe("en");
    expect(request.system).toContain("No links");
    expect(request.request).toContain("Dumitru Culiuc");
    expect(request.request).toContain("Put the answer first.");
    expect(written.costUsd).toBe(0.024);
    // The one with an address is left out; the unknown profile too.
    expect(written.comments.map((comment) => comment.profileId)).toEqual([repget, studio]);
  });
});

describe("the team's language (client, 2026-12-12: comments came out in Romanian and German)", () => {
  it.each(["ro", "de", "es", "fr", "it"] as const)("writes in English when the %s version is published first", async (locale) => {
    await threeProfiles();
    const { id } = await post({ locale, title: `Titolo ${locale}` });
    const plan = (await loadTeamEngagement(id))!;
    expect(plan.locale).toBe("en");
    expect(writerInstructions()).toContain("Written in English");
  });

  it("reads the English version of the article when there is one, whichever version triggered the run", async () => {
    await threeProfiles();
    const original = await post({ title: "The English original" });
    const translation = await post({ locale: "ro", translationOf: original.id, title: "Originalul tradus", discussionId: original.discussionId });
    const plan = (await loadTeamEngagement(translation.id))!;
    expect(plan.title).toBe("The English original");
    expect(plan.material).toContain("Title: The English original");
    expect(plan.material).not.toContain("Originalul tradus");
  });

  it("reads the post itself when no English version is published", async () => {
    await threeProfiles();
    const { id } = await post({ locale: "de", title: "Nur auf Deutsch" });
    expect((await loadTeamEngagement(id))!.title).toBe("Nur auf Deutsch");
  });
});

describe("the job", () => {
  /** Runs the Inngest function's handler with a step that runs at once and records its sleeps. */
  async function run(postId: string, attempt = 0) {
    const sleeps: string[] = [];
    const step = {
      run: async (_id: string, work: () => unknown) => JSON.parse(JSON.stringify((await work()) ?? null)),
      sleep: async (_id: string, duration: string) => void sleeps.push(duration),
    };
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const handler = (blogTeamEngagement as unknown as { handler: (ctx: unknown) => Promise<unknown> }).handler;
    const result = await handler({ event: { data: { postId } }, step, logger, attempt, maxAttempts: 4 });
    return { result, sleeps };
  }

  const threeComments = {
    value: {
      comments: [
        { profile: 1, body: "The part about answering in the first lines is what we check first in every draft we review." },
        { profile: 2, body: "Would a short answer this direct work for a service page too, or only for articles like this one?" },
        { profile: 3, body: "Keeping the answer under 400 characters is the step I would start with on our own studio pages." },
      ],
    },
    usage,
  };

  it("upvotes, comments once per profile, upvotes the others' comments - and a second run adds nothing", async () => {
    const { owner, repget, dumitru, studio } = await threeProfiles();
    const { id, discussionId } = await post();
    state.ask.mockResolvedValue(threeComments);
    const { sleeps } = await run(id);
    expect(sleeps.length).toBe(3 + 3 + 3);
    for (const sleep of sleeps) expect(sleep).toMatch(/^[1-6]m$/);

    // Three upvotes, all the owner's account, one per profile.
    const votes = await test.db.select({ userId: blogPostUpvotes.userId, profileId: blogPostUpvotes.profileId }).from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, discussionId));
    expect(votes.map((vote) => vote.profileId).sort()).toEqual([repget, dumitru, studio].sort());
    expect(new Set(votes.map((vote) => vote.userId))).toEqual(new Set([owner]));
    const comments = await teamComments(discussionId, [repget, dumitru, studio]);
    expect(comments).toHaveLength(3);
    for (const comment of comments) {
      const upvotes = await test.db
        .select({ userId: blogCommentUpvotes.userId, profileId: blogCommentUpvotes.profileId })
        .from(blogCommentUpvotes)
        .where(eq(blogCommentUpvotes.commentId, comment.id));
      expect(upvotes.map((vote) => vote.profileId).sort()).toEqual([repget, dumitru, studio].filter((profileId) => profileId !== comment.profileId).sort());
      expect(upvotes.every((vote) => vote.userId === owner)).toBe(true);
    }

    // The page: each profile's name, picture, link and label; counts include them.
    const shown = await postEngagement(id, null);
    expect(shown.upvotes).toBe(3);
    const byName = Object.fromEntries(shown.comments.map((comment) => [comment.authorName, comment]));
    expect(Object.keys(byName).sort()).toEqual(["Dumitru Culiuc", "Image Studio", "RepGet"]);
    expect(byName.RepGet.badge).toBe("team");
    expect(byName["Dumitru Culiuc"].badge).toBe("team");
    expect(byName["Image Studio"].badge).toBe("partner");
    expect(byName["Image Studio"].profile).toEqual({ pictureUrl: "/images/blog-profiles/image-studio.webp", href: "https://imagestudio.com/", external: true });
    // A link to RepGet's own site is not "external".
    expect(byName.RepGet.profile).toEqual({ pictureUrl: "/images/blog-profiles/repget.webp", href: "https://www.repget.com", external: false });
    expect(byName["Dumitru Culiuc"].profile?.pictureUrl).toBeNull();
    for (const comment of shown.comments) expect(comment.upvotes).toBe(2);

    // The owner reading the page: none of it is theirs, nothing is upvoted by them.
    const asOwner = await postEngagement(id, owner);
    expect(asOwner.upvoted).toBe(false);
    expect(asOwner.comments.every((comment) => !comment.own && !comment.upvoted)).toBe(true);
    expect(await viewerEngagement(owner, [id])).toEqual({ [id]: { upvoted: false, commented: false } });

    // Again (a retry, or a translation published later): nothing new, and no AI call.
    state.ask.mockClear();
    await run(id);
    expect(state.ask).not.toHaveBeenCalled();
    expect(await teamComments(discussionId, [repget, dumitru, studio])).toHaveLength(3);
    expect((await test.db.select().from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, discussionId))).length).toBe(3);
  });

  it("engages an article once: its translation, published later, adds nothing", async () => {
    const { repget, dumitru, studio } = await threeProfiles();
    const original = await post();
    state.ask.mockResolvedValue(threeComments);
    await run(original.id);
    const translation = await post({ locale: "it", translationOf: original.id });
    expect(translation.discussionId).toBe(original.discussionId);
    state.ask.mockClear();
    await run(translation.id);
    expect(state.ask).not.toHaveBeenCalled();
    expect(await teamComments(original.discussionId, [repget, dumitru, studio])).toHaveLength(3);
    expect((await test.db.select().from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, original.discussionId))).length).toBe(3);
  });

  it("does nothing for a post that is not published, and still upvotes without the AI's comments", async () => {
    const { repget } = await threeProfiles();
    const draft = await post({ status: "draft", publishedAt: null });
    expect((await run(draft.id)).result).toEqual({ skipped: true });

    const live = await post();
    state.ask.mockRejectedValue(new Error("overloaded"));
    // Last try: the job goes on without comments.
    await run(live.id, 3);
    expect(await teamComments(live.discussionId, [repget])).toEqual([]);
    const [vote] = await test.db.select().from(blogPostUpvotes).where(and(eq(blogPostUpvotes.discussionId, live.discussionId), eq(blogPostUpvotes.profileId, repget)));
    expect(vote).toBeTruthy();
  });

  it("never comments twice for a profile, even one whose comment was removed, and skips an unpublished post", async () => {
    const { repget } = await threeProfiles();
    const { id, discussionId } = await post();
    const first = await addTeamComment(repget, id, "The first comment, long enough to pass every check we have.");
    expect(first).toBeTruthy();
    await test.db.update(blogComments).set({ removedAt: new Date(), removedBy: "admin@example.test" }).where(eq(blogComments.id, first!));
    expect(await addTeamComment(repget, id, "A second comment that must never be posted by the same profile.")).toBeNull();
    expect(await teamComments(discussionId, [repget])).toEqual([]);
    expect(await teamUpvoteComment(repget, first!)).toBe("gone");

    const gone = await post({ status: "draft", publishedAt: null });
    expect(await teamUpvotePost(repget, gone.id)).toBe("gone");
    expect(await addTeamComment(repget, gone.id, "A comment on a post that is not published must not be posted.")).toBeNull();
  });

  it("stops when switched off, and skips a profile switched off, while a run is under way", async () => {
    const { repget, studio } = await threeProfiles();
    const { id } = await post();
    await test.db.update(blogProfiles).set({ active: false }).where(eq(blogProfiles.id, studio));
    expect(await teamUpvotePost(studio, id)).toBe("inactive");
    expect(await teamUpvotePost(repget, id)).toBe("done");
    await switchTo(false);
    expect(await teamUpvotePost(repget, id)).toBe("off");
    expect(await addTeamComment(repget, id, "A comment written before the switch went off must not be posted now.")).toBeNull();
  });

  it("never touches the owner's own upvote, comments or Earn Credits progress", async () => {
    const { owner, repget } = await threeProfiles();
    const { id, discussionId } = await post();
    // The owner's own upvote first, then the profile's: two rows, both kept.
    await setPostUpvote(owner, id, true);
    expect(await teamUpvotePost(repget, id)).toBe("done");
    expect((await postEngagement(id, owner)).upvotes).toBe(2);
    // The owner takes theirs back: the profile's stays.
    await setPostUpvote(owner, id, false);
    const left = await test.db.select({ profileId: blogPostUpvotes.profileId }).from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, discussionId));
    expect(left).toEqual([{ profileId: repget }]);
    expect((await postEngagement(id, owner)).upvoted).toBe(false);
    expect(await discoverProgress(owner)).toEqual({ upvotes: 0, comments: 0 });
    const own = await test.db.select().from(blogPostUpvotes).where(and(eq(blogPostUpvotes.userId, owner), isNull(blogPostUpvotes.profileId)));
    expect(own).toEqual([]);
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
