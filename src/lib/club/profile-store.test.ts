import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubFollows, clubProfiles, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The profile stream's stores on a real schema (PGlite, the journal plus
 * drizzle/pending/profile.sql): feedback threads (only replies on one's own
 * profile, no upvote on one's own, a deleted item with replies stays as
 * "Comment removed", report once, feedback given), the completion read, the
 * connections lists and the all-time view totals.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { loadCompletion } from "./completion";
import { addFeedback, countFeedbackReceived, deleteFeedback, feedbackCounts, listFeedback, reportFeedback, setFeedbackRemoved, toggleFeedbackVote } from "./feedback";
import { countLive, feedbackThreads } from "./feedback-rules";
import { listNotifications } from "./notifications";
import { listConnections, profileTotals } from "./profile-data";
import { ensureClubProfileForWebsite } from "./profiles";
import { saveContacts } from "./showcase";
import { recordProfileView } from "./stats";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

async function member_() {
  const ownerId = `u_${tag()}`;
  await test.db.insert(user).values({ id: ownerId, name: "Owner", email: `${ownerId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things for many people.", industry: "Design", country: "Italy", status: "ready" })
    .returning({ id: websites.id });
  const created = await ensureClubProfileForWebsite(site.id, "sync");
  return { userId: ownerId, profileId: created!.id };
}

describe("profile feedback", () => {
  it("threads feedback, lets the owner only reply, and keeps a deleted item with replies", async () => {
    const owner = await member_();
    const visitor = await member_();
    expect(await addFeedback({ userId: owner.userId, authorProfileId: owner.profileId, profileId: owner.profileId, body: "Self praise" })).toEqual({ ok: false, error: "own" });
    expect(await addFeedback({ userId: visitor.userId, authorProfileId: owner.profileId, profileId: owner.profileId, body: "x" })).toEqual({ ok: false, error: "no_profile" });
    expect(await addFeedback({ userId: visitor.userId, authorProfileId: visitor.profileId, profileId: owner.profileId, body: "  " })).toEqual({ ok: false, error: "empty" });
    const root = await addFeedback({ userId: visitor.userId, authorProfileId: visitor.profileId, profileId: owner.profileId, body: "Great work on the new site." });
    expect(root.ok).toBe(true);
    const rootId = root.ok ? root.id : "";
    const reply = await addFeedback({ userId: owner.userId, authorProfileId: owner.profileId, profileId: owner.profileId, parentId: rootId, body: "Thank you!" });
    expect(reply.ok).toBe(true);
    const replyId = reply.ok ? reply.id : "";

    // Upvotes: never one's own, toggled.
    expect(await toggleFeedbackVote(visitor.userId, rootId)).toEqual({ ok: false, error: "own" });
    expect(await toggleFeedbackVote(owner.userId, rootId)).toEqual({ ok: true, on: true, count: 1 });
    expect(await toggleFeedbackVote(visitor.userId, replyId)).toEqual({ ok: true, on: true, count: 1 });

    expect((await feedbackCounts([owner.profileId])).get(owner.profileId)).toBe(2);
    // The owner hears of the visitor's feedback, not of their own reply.
    expect((await listNotifications([owner.profileId])).filter((n) => n.kind === "feedback")).toHaveLength(1);
    // Trusted Feedback counts feedback received from others: the visitor's item, not the owner's own reply.
    expect(await countFeedbackReceived(owner.profileId)).toBe(1);
    expect(await countFeedbackReceived(visitor.profileId)).toBe(0);

    // Only the author deletes; with a reply below it stays as "Comment removed".
    expect(await deleteFeedback(owner.userId, rootId)).toBe(false);
    expect(await deleteFeedback(visitor.userId, rootId)).toBe(true);
    const rows = await listFeedback(owner.profileId, { userId: visitor.userId, profileIds: [visitor.profileId] });
    const threads = feedbackThreads(rows);
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({ id: rootId, gone: true, body: "" });
    expect(threads[0].children[0]).toMatchObject({ id: replyId, body: "Thank you!", upvoted: true, upvotes: 1, own: false });
    expect(countLive(threads)).toBe(1);
    expect((await feedbackCounts([owner.profileId])).get(owner.profileId)).toBe(1);
    // A deleted item is no longer received feedback.
    expect(await countFeedbackReceived(owner.profileId)).toBe(0);
    // No reply to a deleted item.
    expect(await addFeedback({ userId: owner.userId, authorProfileId: owner.profileId, profileId: owner.profileId, parentId: rootId, body: "Hello?" })).toEqual({ ok: false, error: "parent" });
  });

  it("reports once per member and lets an administrator remove it", async () => {
    const owner = await member_();
    const visitor = await member_();
    const item = await addFeedback({ userId: visitor.userId, authorProfileId: visitor.profileId, profileId: owner.profileId, body: "Spam spam" });
    const id = item.ok ? item.id : "";
    expect(await reportFeedback(owner.userId, id)).toBe("reported");
    expect(await reportFeedback(owner.userId, id)).toBe("already");
    expect(await setFeedbackRemoved(id, true, "admin@test")).toBe(true);
    expect(await reportFeedback(visitor.userId, id)).toBe("not_found");
    expect(feedbackThreads(await listFeedback(owner.profileId))).toEqual([]);
  });
});

describe("profile reads", () => {
  it("scores the completion from the profile and its contact details", async () => {
    const owner = await member_();
    const before = await loadCompletion(owner.profileId);
    // From the website: name and handle, category, country, short description, about (20+), website.
    expect(before?.done).toBe(6);
    await saveContacts(owner.profileId, { email: "hello@biz.com" });
    await test.db.update(clubProfiles).set({ socials: { linkedin: "https://linkedin.com/company/x" }, coverUrl: "https://cdn.test/c.webp", logoUrl: "https://cdn.test/l.webp" }).where(eq(clubProfiles.id, owner.profileId));
    expect(await loadCompletion(owner.profileId)).toMatchObject({ done: 10, percent: 100 });
  });

  it("lists followers and following with the viewer's follow marks, and sums views", async () => {
    const a = await member_();
    const b = await member_();
    const c = await member_();
    await test.db.insert(clubFollows).values([
      { followerProfileId: b.profileId, followedProfileId: a.profileId },
      { followerProfileId: c.profileId, followedProfileId: a.profileId },
      { followerProfileId: c.profileId, followedProfileId: b.profileId },
    ]);
    const followers = await listConnections(a.profileId, "followers", { actingId: c.profileId, profileIds: [c.profileId] });
    expect(followers.map((person) => person.id).sort()).toEqual([b.profileId, c.profileId].sort());
    expect(followers.find((person) => person.id === b.profileId)).toMatchObject({ following: true, own: false });
    expect(followers.find((person) => person.id === c.profileId)).toMatchObject({ own: true });
    expect((await listConnections(c.profileId, "following", { actingId: null, profileIds: [] })).length).toBe(2);
    await recordProfileView(a.profileId, test.db, new Date("2026-12-01T10:00:00Z"));
    await recordProfileView(a.profileId, test.db, new Date("2026-12-02T10:00:00Z"));
    expect((await profileTotals([a.profileId])).get(a.profileId)).toEqual({ views: 2, clicks: 0 });
  });
});
