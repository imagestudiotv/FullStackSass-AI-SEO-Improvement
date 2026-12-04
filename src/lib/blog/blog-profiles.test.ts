import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { user } from "@/lib/db/auth-tables";
import { adminAuditLog, blogCommentUpvotes, blogComments, blogPosts, blogPostUpvotes, blogProfiles, platformControls } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Blog profiles run from ONE owner account (Daniel, 2026-12-02; migration
 * 0104), on a disposable database replayed from the real migrations:
 * - the constraints: the owner upvotes as themself AND as each profile; a
 *   second upvote by the same profile is refused by the database;
 * - the counts: profile rows count in every public total;
 * - the owner's own toggles, comment deletion, rate limit and Earn Credits
 *   progress read only their own rows, never a profile's;
 * - Admin -> Blog -> Blog profiles: add, edit, checks, the switch, audited,
 *   administrators only.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { listCommentsAdmin } from "@/lib/admin/blog-comments";
import { getBlogProfilesAdmin, saveBlogProfile, setBlogTeamEngagement } from "@/lib/admin/blog-profiles";
import {
  addComment,
  COMMENT_RATE,
  deleteOwnComment,
  discoverProgress,
  postEngagement,
  setCommentUpvote,
  setPostUpvote,
  viewerEngagement,
} from "@/lib/blog/engagement";
import { cleanProfileFields, cleanProfileLink, cleanProfilePicture, profileHref } from "@/lib/blog/profile-fields";
import { teamEngagementEnabled, TEAM_ENGAGEMENT_CONTROL_KEY } from "@/lib/blog/team-profiles";
import { upvotesThisWeek } from "@/lib/discover/profiles";

let test: TestDb;
const ADMIN = "admin@repget.test";
let adminId: string;

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com");
  test = await createTestDb();
  state.db = test.db;
  adminId = `u_admin_${randomUUID().slice(0, 6)}`;
  await test.db.insert(user).values({ id: adminId, name: "Admin", email: ADMIN, emailVerified: true });
});
beforeEach(() => asAdmin());

function asAdmin() {
  state.session = { user: { id: adminId, email: ADMIN, emailVerified: true }, session: { id: "s_admin", activeOrganizationId: null } };
}
function asCustomer() {
  state.session = { user: { id: "u1", email: "customer@example.test", emailVerified: true }, session: { id: "s1", activeOrganizationId: "o1" } };
}

async function member(name = "Member") {
  const id = `u_${randomUUID().slice(0, 8)}`;
  await test.db.insert(user).values({ id, name, email: `${id}@example.test` });
  return id;
}

let n = 0;
async function post(fields: Partial<typeof blogPosts.$inferInsert> = {}) {
  n += 1;
  const [row] = await test.db
    .insert(blogPosts)
    .values({ slug: `profiles-post-${n}-${randomUUID().slice(0, 6)}`, title: `Post ${n}`, category: "Guides", author: "RepGet team", status: "published", publishedAt: new Date(), ...fields })
    .returning({ id: blogPosts.id, discussionId: blogPosts.discussionId });
  return row;
}

async function profile(owner: string, fields: Partial<typeof blogProfiles.$inferInsert> = {}) {
  const tag = randomUUID().slice(0, 6);
  const [row] = await test.db
    .insert(blogProfiles)
    .values({ ownerUserId: owner, name: `Profile ${tag}`, slug: `profile-${tag}`, role: "team", ...fields })
    .returning({ id: blogProfiles.id });
  return row.id;
}

/** Postgres's error code, however the driver wraps it. */
async function failureCode(work: Promise<unknown>): Promise<string | undefined> {
  try {
    await work;
    return undefined;
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } };
    return e.code ?? e.cause?.code;
  }
}

describe("the constraints (migration 0104)", () => {
  it("lets an owner upvote a post as themself AND as each profile, once each", async () => {
    const owner = await member("Agency");
    const [one, two] = [await profile(owner), await profile(owner)];
    const { id, discussionId } = await post();
    await setPostUpvote(owner, id, true);
    await setPostUpvote(owner, id, true, one);
    await setPostUpvote(owner, id, true, two);
    // Again: idempotent, the partial unique indexes decide.
    await setPostUpvote(owner, id, true);
    await setPostUpvote(owner, id, true, one);
    const rows = await test.db.select({ profileId: blogPostUpvotes.profileId }).from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, discussionId));
    expect(rows.map((row) => row.profileId ?? "own").sort()).toEqual(["own", one, two].sort());

    // Written straight to the table, a second upvote by the same profile (or the owner) is refused.
    expect(await failureCode(test.db.insert(blogPostUpvotes).values({ postId: id, discussionId, userId: owner, profileId: one }))).toBe("23505");
    expect(await failureCode(test.db.insert(blogPostUpvotes).values({ postId: id, discussionId, userId: owner }))).toBe("23505");
  });

  it("does the same for a comment's upvotes", async () => {
    const owner = await member("Agency");
    const reader = await member("Reader");
    const one = await profile(owner);
    const { id } = await post();
    const added = await addComment({ userId: reader, postId: id, body: "A reader's comment." });
    if (!added.ok) throw new Error(added.reason);
    await setCommentUpvote(owner, added.commentId, true);
    await setCommentUpvote(owner, added.commentId, true, one);
    await setCommentUpvote(owner, added.commentId, true, one);
    expect((await test.db.select().from(blogCommentUpvotes).where(eq(blogCommentUpvotes.commentId, added.commentId))).length).toBe(2);
    expect(
      await failureCode(test.db.insert(blogCommentUpvotes).values({ commentId: added.commentId, userId: owner, profileId: one })),
    ).toBe("23505");
    expect(await failureCode(test.db.insert(blogCommentUpvotes).values({ commentId: added.commentId, userId: owner }))).toBe("23505");
  });

  it("keeps slugs unique and roles to team or partner, and deleting a profile takes its rows with it", async () => {
    const owner = await member();
    const one = await profile(owner, { slug: "unique-slug-check" });
    expect(await failureCode(profile(owner, { slug: "unique-slug-check" }))).toBe("23505");
    expect(await failureCode(profile(owner, { role: "boss" }))).toBe("23514");
    const { id, discussionId } = await post();
    await setPostUpvote(owner, id, true);
    await setPostUpvote(owner, id, true, one);
    await test.db.delete(blogProfiles).where(eq(blogProfiles.id, one));
    const left = await test.db.select({ profileId: blogPostUpvotes.profileId }).from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, discussionId));
    expect(left).toEqual([{ profileId: null }]);
  });
});

describe("the counts", () => {
  it("count the profiles' upvotes and comments in every public total", async () => {
    const owner = await member("Agency");
    const reader = await member("Reader");
    const [one, two] = [await profile(owner, { name: "RepGet" }), await profile(owner, { name: "Image Studio", role: "partner" })];
    const { id, discussionId } = await post();
    await setPostUpvote(reader, id, true);
    await setPostUpvote(owner, id, true, one);
    await setPostUpvote(owner, id, true, two);
    await test.db.insert(blogComments).values({ postId: id, discussionId, userId: owner, profileId: one, body: "A comment as RepGet." });
    const engagement = await postEngagement(id, null);
    expect(engagement.upvotes).toBe(3);
    expect(engagement.comments.map((comment) => [comment.authorName, comment.badge])).toEqual([["RepGet", "team"]]);
    expect(await upvotesThisWeek(id)).toBe(3);

    // The founder's profile (client, 2026-12-04): "RepGet Founder", not "RepGet team", while its role stays team.
    const founder = await profile(owner, { name: "The Founder", role: "team", founder: true });
    await test.db.insert(blogComments).values({ postId: id, discussionId, userId: owner, profileId: founder, body: "A comment as the founder." });
    const labels = Object.fromEntries((await postEngagement(id, null)).comments.map((comment) => [comment.authorName, comment.badge]));
    expect(labels).toMatchObject({ "The Founder": "founder", RepGet: "team" });
    // The reader's own state is theirs only.
    expect((await postEngagement(id, reader)).upvoted).toBe(true);
    expect((await postEngagement(id, owner)).upvoted).toBe(false);
  });
});

describe("the owner acting as themself", () => {
  it("toggles only their own upvotes, never a profile's", async () => {
    const owner = await member("Agency");
    const one = await profile(owner);
    const { id, discussionId } = await post();
    await setPostUpvote(owner, id, true, one);
    expect(await setPostUpvote(owner, id, true)).toEqual({ upvoted: true, count: 2 });
    expect(await setPostUpvote(owner, id, false)).toEqual({ upvoted: false, count: 1 });
    // Again off: still the profile's.
    expect(await setPostUpvote(owner, id, false)).toEqual({ upvoted: false, count: 1 });
    const [left] = await test.db.select({ profileId: blogPostUpvotes.profileId }).from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, discussionId));
    expect(left.profileId).toBe(one);

    const [comment] = await test.db
      .insert(blogComments)
      .values({ postId: id, discussionId, userId: owner, profileId: one, body: "Written as the profile." })
      .returning({ id: blogComments.id });
    await setCommentUpvote(owner, comment.id, true, one);
    expect(await setCommentUpvote(owner, comment.id, false)).toEqual({ upvoted: false, count: 1 });
  });

  it("cannot delete a profile's comment as their own, and it is not 'own' on the page", async () => {
    const owner = await member("Agency");
    const one = await profile(owner);
    const { id, discussionId } = await post();
    const [comment] = await test.db
      .insert(blogComments)
      .values({ postId: id, discussionId, userId: owner, profileId: one, body: "Written as the profile." })
      .returning({ id: blogComments.id });
    expect(await deleteOwnComment(owner, comment.id)).toBe(false);
    const own = await addComment({ userId: owner, postId: id, body: "Written as myself." });
    if (!own.ok) throw new Error(own.reason);
    const page = await postEngagement(id, owner);
    expect(page.comments.map((c) => [c.body, c.own])).toEqual([
      ["Written as myself.", true],
      ["Written as the profile.", false],
    ]);
    expect(await deleteOwnComment(owner, own.commentId)).toBe(true);
    expect(await viewerEngagement(owner, [id])).toEqual({ [id]: { upvoted: false, commented: false } });
  });

  it("is not rate limited by the profiles' comments", async () => {
    const owner = await member("Agency");
    const one = await profile(owner);
    const { id, discussionId } = await post();
    const burst = COMMENT_RATE[0].max;
    for (let i = 0; i < burst; i += 1) {
      await test.db.insert(blogComments).values({ postId: id, discussionId, userId: owner, profileId: one, body: `As the profile ${i}.` });
    }
    expect((await addComment({ userId: owner, postId: id, body: "Still mine to write." })).ok).toBe(true);
  });

  it("earns Earn Credits progress only for their own upvotes and comments", async () => {
    const owner = await member("Agency");
    const one = await profile(owner);
    const story = await post({ category: "Customer stories" });
    await setPostUpvote(owner, story.id, true, one);
    await test.db.insert(blogComments).values({ postId: story.id, discussionId: story.discussionId, userId: owner, profileId: one, body: "As the profile." });
    expect(await discoverProgress(owner)).toEqual({ upvotes: 0, comments: 0 });
    await setPostUpvote(owner, story.id, true);
    expect(await discoverProgress(owner)).toEqual({ upvotes: 1, comments: 0 });
  });
});

describe("the fields", () => {
  it("accept site paths and web addresses, and refuse anything else", () => {
    expect(cleanProfilePicture("/images/blog-profiles/repget.webp")).toBe("/images/blog-profiles/repget.webp");
    expect(cleanProfilePicture("https://cdn.example.com/a.webp")).toBe("https://cdn.example.com/a.webp");
    expect(cleanProfilePicture("")).toBeNull();
    for (const bad of ["http://cdn.example.com/a.webp", "//evil.example/a.webp", "javascript:alert(1)", "/images/../secret", "images/a.webp"]) {
      expect(cleanProfilePicture(bad)).toBeUndefined();
    }
    expect(cleanProfileLink("https://dumitruculiuc.com/")).toBe("https://dumitruculiuc.com/");
    expect(cleanProfileLink("http://example.com")).toBe("http://example.com/");
    expect(cleanProfileLink("/blog")).toBe("/blog");
    for (const bad of ["javascript:alert(1)", "https://user:pass@example.com", "mailto:a@b.co", "//example.com"]) expect(cleanProfileLink(bad)).toBeUndefined();
    expect(cleanProfileFields({ name: "X", slug: "Bad Slug", role: "team" }).ok).toBe(false);
    expect(cleanProfileFields({ name: "X", slug: "ok", role: "boss" }).ok).toBe(false);
    // The founder flag: only a real true marks it.
    const fields = (input: object) => {
      const result = cleanProfileFields({ name: "X", slug: "ok", role: "team", ...input });
      if (!result.ok) throw new Error(result.error);
      return result.fields;
    };
    expect(fields({ founder: true }).founder).toBe(true);
    expect(fields({}).founder).toBe(false);
    expect(fields({ founder: "true" }).founder).toBe(false);
    expect(profileHref({ slug: "repget", linkUrl: "https://www.repget.com" })).toBe("https://www.repget.com");
    expect(profileHref({ slug: "repget", linkUrl: null })).toBeNull();
  });
});

describe("Admin -> Blog -> Blog profiles", () => {
  it("adds a profile owned by the signed-in administrator, edits it, and records both", async () => {
    const tag = randomUUID().slice(0, 6);
    const created = await saveBlogProfile({
      name: "  Image   Studio ",
      slug: `image-studio-${tag}`,
      role: "partner",
      pictureUrl: "/images/blog-profiles/image-studio.webp",
      linkUrl: "https://imagestudio.com/",
      sortOrder: 30,
      active: true,
      ownerEmail: "",
    });
    if (!created.ok) throw new Error(created.error);
    const [row] = await test.db.select().from(blogProfiles).where(eq(blogProfiles.id, created.data.id));
    expect(row).toMatchObject({ ownerUserId: adminId, name: "Image Studio", role: "partner", sortOrder: 30, active: true });

    const owner = await member("Agency");
    const [ownerRow] = await test.db.select({ email: user.email }).from(user).where(eq(user.id, owner));
    expect(row.founder).toBe(false);
    const saved = await saveBlogProfile({ id: created.data.id, name: "Image Studio", slug: `image-studio-${tag}`, role: "team", founder: true, pictureUrl: "", linkUrl: "", sortOrder: 5, active: false, ownerEmail: ownerRow.email.toUpperCase() });
    expect(saved.ok).toBe(true);
    const [after] = await test.db.select().from(blogProfiles).where(eq(blogProfiles.id, created.data.id));
    expect(after).toMatchObject({ ownerUserId: owner, role: "team", founder: true, pictureUrl: null, linkUrl: null, sortOrder: 5, active: false });

    const audit = await test.db.select({ action: adminAuditLog.action }).from(adminAuditLog).where(eq(adminAuditLog.targetId, created.data.id));
    expect(audit.map((entry) => entry.action).sort()).toEqual(["blog.profile_created", "blog.profile_saved"]);

    const listed = (await getBlogProfilesAdmin()).profiles.find((p) => p.id === created.data.id);
    expect(listed).toMatchObject({ name: "Image Studio", ownerEmail: ownerRow.email, comments: 0, active: false, founder: true });
  });

  it("refuses bad fields, a taken address name and an unknown owner - and creates no account", async () => {
    const before = (await test.db.select({ id: user.id }).from(user)).length;
    const base = { name: "RepGet", role: "team", pictureUrl: "", linkUrl: "", sortOrder: 0, active: true };
    const slug = `repget-${randomUUID().slice(0, 6)}`;
    expect((await saveBlogProfile({ ...base, slug })).ok).toBe(true);
    expect(await saveBlogProfile({ ...base, slug })).toEqual({ ok: false, error: `Another profile already uses the address name "${slug}"` });
    expect((await saveBlogProfile({ ...base, slug: `x-${slug}`, ownerEmail: "nobody@example.test" })).ok).toBe(false);
    expect((await saveBlogProfile({ ...base, slug: `y-${slug}`, pictureUrl: "javascript:alert(1)" })).ok).toBe(false);
    expect((await saveBlogProfile({ ...base, slug: `z-${slug}`, linkUrl: "ftp://example.com" })).ok).toBe(false);
    expect((await saveBlogProfile({ ...base, slug: `w-${slug}`, id: "not-a-uuid" })).ok).toBe(false);
    expect((await test.db.select({ id: user.id }).from(user)).length).toBe(before);
  });

  it("turns the automatic engagement on and off (off by default), audited", async () => {
    await test.db.delete(platformControls).where(eq(platformControls.key, TEAM_ENGAGEMENT_CONTROL_KEY));
    expect(await teamEngagementEnabled()).toBe(false);
    expect((await getBlogProfilesAdmin()).enabled).toBe(false);
    expect(await setBlogTeamEngagement(true)).toEqual({ ok: true, data: { enabled: true } });
    expect(await teamEngagementEnabled()).toBe(true);
    expect(await setBlogTeamEngagement(false)).toEqual({ ok: true, data: { enabled: false } });
    expect(await teamEngagementEnabled()).toBe(false);
    const audit = await test.db
      .select({ summary: adminAuditLog.summary })
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.action, "platform.control_changed"), eq(adminAuditLog.targetId, TEAM_ENGAGEMENT_CONTROL_KEY)));
    expect(audit).toHaveLength(2);
  });

  it("shows a profile's comments under its name in Comments, with its owner", async () => {
    const owner = await member("Agency");
    const one = await profile(owner, { name: "Dumitru Culiuc" });
    const { id, discussionId } = await post();
    await test.db.insert(blogComments).values({ postId: id, discussionId, userId: owner, profileId: one, body: "As Dumitru." });
    const { rows } = await listCommentsAdmin("shown");
    const row = rows.find((candidate) => candidate.body === "As Dumitru.")!;
    expect(row.profileName).toBe("Dumitru Culiuc");
    expect(row.authorEmail).toBe(`${owner}@example.test`);
  });

  it("is for administrators only", async () => {
    asCustomer();
    await expect(getBlogProfilesAdmin()).rejects.toThrow();
    await expect(saveBlogProfile({ name: "X", slug: "x-only-admins", role: "team" })).rejects.toThrow();
    await expect(setBlogTeamEngagement(true)).rejects.toThrow();
    asAdmin();
    expect((await test.db.select().from(blogProfiles).where(eq(blogProfiles.slug, "x-only-admins"))).length).toBe(0);
  });
});
