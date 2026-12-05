import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubMemberships, clubProfiles, clubProfileStats, clubReferrals, clubRpEvents, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The growth gap build on a disposable database (the real migrations, then
 * drizzle/pending/growth.sql through src/test/drafts.ts): collaborations
 * (request -> confirm -> both reviews -> +150 each, once per pair), the
 * weekly editorial award (+250, once per week), profile views counted in
 * their discovery source with the analytics' totals and all-time series,
 * referral analytics, the Visibility / Collaborator / Top Contributor
 * achievements' counts, and the Pro reward blocked while on Pro.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { grantEditorialAward, listCollaborations, requestCollaboration, respondCollaboration, reviewCollaboration, waitingCollaborations, withdrawCollaboration } from "./collaborations";
import { profileStats } from "./engage-data";
import { listNotifications } from "./notifications";
import { ensureClubProfileForWebsite } from "./profiles";
import { claimMilestone, rewardsSummary } from "./rewards";
import { profileAnalytics, recordProfileClick, recordProfileView, referralAnalytics } from "./stats";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com");
  test = await createTestDb();
  state.db = test.db;
}, 600_000);

async function account() {
  const id = `u_${tag()}`;
  await test.db.insert(user).values({ id, name: "Owner", email: `${id}@mail.test`, emailVerified: true });
  return id;
}

async function member_(ownerId?: string) {
  const owner = ownerId ?? (await account());
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: owner, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, industry: "Photography", country: "Italy", status: "ready" })
    .returning({ id: websites.id });
  const profile = await ensureClubProfileForWebsite(site.id, "sync");
  const [row] = await test.db.select({ handle: clubProfiles.handle }).from(clubProfiles).where(eq(clubProfiles.id, profile!.id));
  return { ownerId: owner, orgId, profileId: profile!.id, handle: row.handle };
}

describe("collaborations", () => {
  it("request, confirm, both reviews: complete, +150 each, once per pair", async () => {
    const a = await member_();
    const b = await member_();
    const asked = await requestCollaboration({ userId: a.ownerId, profileId: a.profileId, partnerHandle: `@${b.handle}`, title: "Joint webinar on local SEO" });
    expect(asked).toMatchObject({ ok: true });
    if (!asked.ok) return;
    expect(await requestCollaboration({ userId: a.ownerId, profileId: a.profileId, partnerHandle: b.handle, title: "Another one" })).toEqual({ ok: false, error: "open" });
    expect(await requestCollaboration({ userId: b.ownerId, profileId: b.profileId, partnerHandle: a.handle, title: "The other way" })).toEqual({ ok: false, error: "open" });
    expect(await waitingCollaborations(b.profileId)).toBe(1);
    // Only the partner answers; the requester cannot confirm its own request.
    expect(await respondCollaboration({ userId: a.ownerId, id: asked.id, accept: true })).toEqual({ ok: false, error: "not_found" });
    expect(await respondCollaboration({ userId: b.ownerId, id: asked.id, accept: true })).toEqual({ ok: true });
    expect(await respondCollaboration({ userId: b.ownerId, id: asked.id, accept: false })).toEqual({ ok: false, error: "state" });
    // The partner hears of the request, the requester of the confirmation.
    expect((await listNotifications([b.profileId])).filter((n) => n.kind === "collab_request")).toMatchObject([{ data: { title: "Joint webinar on local SEO" }, actor: { handle: a.handle } }]);
    expect((await listNotifications([a.profileId])).filter((n) => n.kind === "collab_confirmed")).toMatchObject([{ data: { title: "Joint webinar on local SEO" }, actor: { handle: b.handle } }]);
    expect(await reviewCollaboration({ userId: a.ownerId, id: asked.id, review: "short" })).toEqual({ ok: false, error: "review" });
    expect(await reviewCollaboration({ userId: a.ownerId, id: asked.id, review: "A fast, reliable partner for the webinar." })).toEqual({ ok: true, completed: false });
    expect(await reviewCollaboration({ userId: b.ownerId, id: asked.id, review: "Great preparation and clear communication." })).toEqual({ ok: true, completed: true });
    const rp = async (profileId: string) => test.db.select().from(clubRpEvents).where(eq(clubRpEvents.profileId, profileId));
    expect((await rp(a.profileId)).filter((e) => e.kind === "collaboration")).toMatchObject([{ amount: 150, eventKey: `collaboration:${b.profileId}`, sourceProfileId: b.profileId }]);
    expect((await rp(b.profileId)).filter((e) => e.kind === "collaboration")).toHaveLength(1);
    const [view] = await listCollaborations(b.profileId);
    expect(view).toMatchObject({ side: "partner", status: "confirmed", other: { id: a.profileId }, myReview: "Great preparation and clear communication." });
    expect(view.completedAt).toBeInstanceOf(Date);
    // A second project with the same partner earns nothing more.
    const again = await requestCollaboration({ userId: b.ownerId, profileId: b.profileId, partnerHandle: a.handle, title: "Second project together" });
    if (!again.ok) throw new Error("request");
    await respondCollaboration({ userId: a.ownerId, id: again.id, accept: true });
    await reviewCollaboration({ userId: a.ownerId, id: again.id, review: "Again a pleasure to work with them." });
    expect(await reviewCollaboration({ userId: b.ownerId, id: again.id, review: "Same quality the second time too." })).toEqual({ ok: true, completed: true });
    expect((await rp(a.profileId)).filter((e) => e.kind === "collaboration")).toHaveLength(1);
    expect((await profileStats(a.profileId))?.collaborations).toBe(1);
  });

  it("refuses one's own profiles, unknown handles and bad titles; the requester can withdraw", async () => {
    const a = await member_();
    const second = await member_(a.ownerId);
    expect(await requestCollaboration({ userId: a.ownerId, profileId: a.profileId, partnerHandle: second.handle, title: "With myself" })).toEqual({ ok: false, error: "self" });
    expect(await requestCollaboration({ userId: a.ownerId, profileId: a.profileId, partnerHandle: "no-such-handle-x", title: "Valid title" })).toEqual({ ok: false, error: "partner" });
    const b = await member_();
    expect(await requestCollaboration({ userId: a.ownerId, profileId: a.profileId, partnerHandle: b.handle, title: "x" })).toEqual({ ok: false, error: "title" });
    const outsider = await account();
    expect(await requestCollaboration({ userId: outsider, profileId: a.profileId, partnerHandle: b.handle, title: "Not mine" })).toEqual({ ok: false, error: "no_profile" });
    const asked = await requestCollaboration({ userId: a.ownerId, profileId: a.profileId, partnerHandle: b.handle, title: "Valid title" });
    if (!asked.ok) throw new Error("request");
    expect(await withdrawCollaboration({ userId: b.ownerId, id: asked.id })).toEqual({ ok: false, error: "not_found" });
    expect(await withdrawCollaboration({ userId: a.ownerId, id: asked.id })).toEqual({ ok: true });
    expect(await respondCollaboration({ userId: b.ownerId, id: asked.id, accept: true })).toEqual({ ok: false, error: "state" });
  });
});

describe("Contributor of the week", () => {
  it("awards +250 once per profile and week and counts for Top Contributor", async () => {
    const a = await member_();
    const now = new Date("2026-12-05T10:00:00Z");
    expect(await grantEditorialAward({ handle: `@${a.handle}`, adminEmail: "admin@repget.test", note: "Great guide", now })).toMatchObject({ ok: true, week: "2026-11-30" });
    expect(await grantEditorialAward({ handle: a.handle, adminEmail: "admin@repget.test", now })).toEqual({ ok: false, error: "duplicate" });
    expect(await grantEditorialAward({ handle: "nobody-here-x", adminEmail: "admin@repget.test", now })).toEqual({ ok: false, error: "partner" });
    const events = await test.db.select().from(clubRpEvents).where(eq(clubRpEvents.profileId, a.profileId));
    expect(events.filter((e) => e.kind === "weekly")).toMatchObject([{ amount: 250, eventKey: "weekly:2026-11-30" }]);
    expect((await profileStats(a.profileId))?.weekly).toBe(1);
    expect((await listNotifications([a.profileId])).filter((n) => n.kind === "weekly_award")).toMatchObject([{ data: { week: "2026-11-30" } }]);
  });
});

describe("analytics", () => {
  it("counts each view in its discovery source and sums them for the range", async () => {
    const a = await member_();
    const now = new Date();
    await recordProfileView(a.profileId, undefined, now, "explore");
    await recordProfileView(a.profileId, undefined, now, "explore");
    await recordProfileView(a.profileId, undefined, now, "search");
    await recordProfileView(a.profileId);
    await recordProfileClick(a.profileId);
    const [row] = await test.db.select().from(clubProfileStats).where(eq(clubProfileStats.profileId, a.profileId));
    expect(row).toMatchObject({ views: 4, clicks: 1, viewsExplore: 2, viewsSearch: 1, viewsDirect: 1, viewsFeed: 0 });
    const week = await profileAnalytics(a.profileId, "7");
    expect(week.totals).toMatchObject({ views: 4, clicks: 1 });
    expect(week.sources).toEqual({ explore: 2, feed: 0, direct: 1, search: 1 });
    expect(week.series).toHaveLength(7);
    expect(week.previous).toMatchObject({ views: 0 });
    const all = await profileAnalytics(a.profileId, "all");
    expect(all.previous).toBeNull();
    expect(all.series.at(-1)).toMatchObject({ day: now.toISOString().slice(0, 7), views: 4 });
    expect(all.totals.views).toBe(4);
    const stats = await profileStats(a.profileId);
    expect(stats).toMatchObject({ views: 4, clicks: 1, feedback: 0 });
  });

  it("sums referral sign-ups, validations, credits and Reputation", async () => {
    const a = await member_();
    const joined = await account();
    const pending = await account();
    await test.db.insert(clubReferrals).values([
      { referrerProfileId: a.profileId, referredUserId: joined, validatedAt: new Date() },
      { referrerProfileId: a.profileId, referredUserId: pending },
    ]);
    expect(await referralAnalytics(a.profileId)).toEqual({ signups: 2, validated: 1, pending: 1, credits: 0, reputation: 0 });
  });
});

describe("the Pro reward while on Pro", () => {
  it("is ready but blocked, and cannot be claimed", async () => {
    const a = await member_();
    for (let i = 0; i < 5; i += 1) {
      await test.db.insert(clubReferrals).values({ referrerProfileId: a.profileId, referredUserId: await account(), validatedAt: new Date() });
    }
    await test.db.insert(clubMemberships).values({
      profileId: a.profileId,
      organizationId: a.orgId,
      product: "pro",
      interval: "month",
      provider: "stripe",
      status: "active",
      currentPeriodEnd: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
    });
    const summary = await rewardsSummary(a.profileId);
    expect(summary.milestones.find((m) => m.id === "referral-5")).toMatchObject({ ready: true, blocked: true });
    expect(await claimMilestone({ userId: a.ownerId, profileId: a.profileId, milestone: "referral-5" })).toEqual({ ok: false, error: "blocked" });
  });
});
