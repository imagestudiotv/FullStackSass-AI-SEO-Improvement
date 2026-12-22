import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubPosts, clubProfiles, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Daniel's ticket of 22 Dec 2026 on the migrations' own database (PGlite).
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { createPost, getPost, setPostRemoved, updatePost } from "./feed";
import { createKindPost, updateKindPost } from "./kind-posts";
import { createPollPost, votePoll } from "./polls";
import { ensureClubProfileForWebsite } from "./profiles";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);
const NOW = new Date("2026-12-22T10:00:00Z");
const minutes = (n: number) => new Date(NOW.getTime() + n * 60 * 1000);

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  test = await createTestDb();
  state.db = test.db;
});

async function business() {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things.", industry: "Crafts", country: "Norway", language: "en", status: "ready" })
    .returning({ id: websites.id });
  const profile = await ensureClubProfileForWebsite(site.id, "sync");
  const [row] = await test.db.select({ handle: clubProfiles.handle, name: clubProfiles.businessName }).from(clubProfiles).where(eq(clubProfiles.id, profile!.id));
  return { userId, orgId, id: profile!.id, ...row };
}

const idOf = (result: { ok: boolean; id?: string; error?: string }) => {
  if (!result.ok || !result.id) throw new Error(result.error ?? "not created");
  return result.id;
};

describe("editing within 30 minutes (22 Dec 2026)", () => {
  it("lets the author edit a post until 30 minutes after publishing, then refuses", async () => {
    const one = await business();
    const id = idOf(await createPost({ userId: one.userId, profileId: one.id, body: "First", now: NOW }));
    expect(await updatePost({ userId: one.userId, postId: id, body: "Second", now: minutes(29.99) })).toEqual({ ok: true });
    // An edit does not move the window.
    expect(await updatePost({ userId: one.userId, postId: id, body: "Third", now: minutes(30) })).toEqual({ ok: false, error: "edit_closed" });
    expect(await updatePost({ userId: one.userId, postId: id, body: "Third", now: minutes(60 * 24) })).toEqual({ ok: false, error: "edit_closed" });
    expect((await getPost(id))?.body).toBe("Second");
  });

  it("asks who may edit first: a stranger still gets not_found", async () => {
    const [one, other] = [await business(), await business()];
    const id = idOf(await createPost({ userId: one.userId, profileId: one.id, body: "Mine", now: NOW }));
    expect(await updatePost({ userId: other.userId, postId: id, body: "Hijack", now: minutes(1) })).toEqual({ ok: false, error: "not_found" });
    expect(await updatePost({ userId: other.userId, postId: id, body: "Hijack", now: minutes(31) })).toEqual({ ok: false, error: "not_found" });
  });

  it("keeps a poll editable only within the window and before the first vote", async () => {
    const [one, voter] = [await business(), await business()];
    const id = idOf(await createPollPost({ userId: one.userId, profileId: one.id, question: "Which?", options: ["A", "B"], now: NOW }));
    expect(await updatePost({ userId: one.userId, postId: id, body: "Which one?", poll: { options: ["A", "B", "C"] }, now: minutes(10) })).toEqual({ ok: true });
    expect(await updatePost({ userId: one.userId, postId: id, body: "Late", poll: { options: ["A", "B"] }, now: minutes(45) })).toEqual({ ok: false, error: "edit_closed" });
    const fresh = idOf(await createPollPost({ userId: one.userId, profileId: one.id, question: "Other?", options: ["A", "B"], now: NOW }));
    await votePoll({ userId: voter.userId, profileId: voter.id, postId: fresh, option: 0, now: minutes(1) });
    expect(await updatePost({ userId: one.userId, postId: fresh, body: "Changed", poll: { options: ["A", "B"] }, now: minutes(2) })).toEqual({ ok: false, error: "poll_locked" });
  });

  it("applies to the posts with their own fields too", async () => {
    const one = await business();
    const launch = { kind: "launch" as const, title: "New shop", body: "Open today.", link: "https://shop.example" };
    const id = idOf(await createKindPost({ userId: one.userId, profileId: one.id, post: launch, now: NOW }));
    expect(await updateKindPost({ userId: one.userId, postId: id, post: { ...launch, title: "Newer shop" }, now: minutes(5) })).toEqual({ ok: true });
    expect(await updateKindPost({ userId: one.userId, postId: id, post: { ...launch, title: "Too late" }, now: minutes(30) })).toEqual({ ok: false, error: "edit_closed" });
    expect((await getPost(id))?.title).toBe("Newer shop");
  });

  it("does not limit an administrator's moderation", async () => {
    const one = await business();
    const id = idOf(await createPost({ userId: one.userId, profileId: one.id, body: "Old", now: minutes(-60 * 24 * 30) }));
    expect(await setPostRemoved(id, true, "admin@example.test")).toBe(true);
    expect((await test.db.select({ removedBy: clubPosts.removedBy }).from(clubPosts).where(eq(clubPosts.id, id)))[0].removedBy).toBe("admin@example.test");
    expect(await setPostRemoved(id, false, "admin@example.test")).toBe(true);
  });
});
