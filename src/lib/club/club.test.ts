import { randomUUID } from "node:crypto";

import { and, eq, isNotNull } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import {
  blogPosts,
  blogProfiles,
  clubMemberships,
  clubMessageDays,
  clubPosts,
  clubProfiles,
  clubProfileUpvotes,
  clubRpEvents,
  lifecycleEmails,
  plans,
  platformControls,
  subscriptions,
  websites,
} from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The Network on a disposable database replayed from the real migrations
 * (0110 included): profile creation and the backfill (idempotent, test sites
 * skipped, team and story handles kept), the directory's order, upvotes and
 * the team's daily round, the message limits, the feed's posting, reporting
 * and removal, the link-state sync and the emails.
 */

const state = vi.hoisted(() => ({ db: null as unknown, sent: [] as { to: string; subject: string; text: string }[] }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("@/lib/email/send", () => ({
  sendEmail: async (input: { to: string; subject: string; text: string }) => {
    state.sent.push({ to: input.to, subject: input.subject, text: input.text });
    return { ok: true, id: `msg_${state.sent.length}` };
  },
}));

import { syncDofollow } from "./dofollow";
import { sendDofollowOffers, sendProfileLiveEmails, sendUpvoteEmails } from "./emails";
import { createPost, listFeed, listReportedPosts, reportPost, setPostRemoved, togglePostUpvote, trendingTopics } from "./feed";
import { messageQuota, sendMessage, listThreads, listConversation } from "./messages";
import { canActAs, ownedProfiles } from "./ownership";
import {
  backfillClubProfiles,
  clubSitemapProfiles,
  ensureClubProfileForWebsite,
  getProfileByHandle,
  handlesForBlogProfiles,
  handlesForUsers,
  hideOrganizationProfiles,
  listDirectory,
  listRemovedProfiles,
  removeClubProfile,
  restoreClubProfile,
  setProfileVisibility,
  updateClubProfile,
} from "./profiles";
import { businessesYouMightLike, carouselBusinesses } from "./businesses";
import { getContacts } from "./showcase";
import { teamUpvoteRound, toggleFollow, toggleProfileUpvote, upvotesReceivedSince } from "./upvotes";

let test: TestDb;
const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com");
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  state.sent.length = 0;
});

const tag = () => randomUUID().slice(0, 8);

async function account(name = "Owner") {
  const id = `u_${tag()}`;
  await test.db.insert(user).values({ id, name, email: `${id}@mail.test`, emailVerified: true });
  return id;
}

/** A workspace with its owner and one website (realistic domain: .example is not listable). */
async function workspace(options: { brand?: string | null; domain?: string; status?: string; paid?: boolean; createdAt?: Date } = {}) {
  const ownerId = await account();
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
  const domain = options.domain ?? `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({
      organizationId: orgId,
      url: `https://${domain}`,
      domain,
      brandName: options.brand === undefined ? `Brand ${tag()}` : options.brand,
      description: "We make things. Many good things for many people around the world.",
      industry: "Photography",
      country: "Italy",
      status: options.status ?? "ready",
      createdAt: options.createdAt ?? new Date(),
    })
    .returning({ id: websites.id });
  if (options.paid) {
    const [plan] = await test.db
      .insert(plans)
      .values({ name: "Grow", tier: `grow_${tag()}`, priceCents: 9900, articleLimit: 30, keywordLimit: 100, siteLimit: 1, monthlyCredits: 0 })
      .returning({ id: plans.id });
    await test.db.insert(subscriptions).values({ organizationId: orgId, websiteId: site.id, planId: plan.id, status: "active", currentPeriodEnd: new Date(Date.now() + 20 * DAY) });
  }
  return { ownerId, orgId, websiteId: site.id, domain };
}

async function profileOf(websiteId: string) {
  const [row] = await test.db.select().from(clubProfiles).where(eq(clubProfiles.websiteId, websiteId)).limit(1);
  return row;
}

describe("creating profiles", () => {
  it("makes one per website, from its business information, and never a second", async () => {
    const site = await workspace({ brand: "Lake Como Weddings" });
    const first = await ensureClubProfileForWebsite(site.websiteId, "onboarding");
    const again = await ensureClubProfileForWebsite(site.websiteId, "onboarding");
    expect(first?.created).toBe(true);
    expect(again).toEqual({ id: first!.id, created: false });
    const row = await profileOf(site.websiteId);
    expect(row.handle).toMatch(/^lake-como-weddings(-\d+)?$/);
    expect(row.businessName).toBe("Lake Como Weddings");
    expect(row.description).toBe("We make things. Many good things for many people around the world.");
    expect(row.category).toBe("Photography");
    expect(row.websiteUrl).toBe(`https://${site.domain}/`);
    expect(row.visibility).toBe("visible");
    expect(row.dofollowSource).toBe("none");
  });

  it("deduplicates handles", async () => {
    const a = await workspace({ brand: "Same Name Studio" });
    const b = await workspace({ brand: "Same Name Studio" });
    await ensureClubProfileForWebsite(a.websiteId, "sync");
    await ensureClubProfileForWebsite(b.websiteId, "sync");
    const handles = [(await profileOf(a.websiteId)).handle, (await profileOf(b.websiteId)).handle];
    expect(new Set(handles).size).toBe(2);
    expect(handles.every((h) => h.startsWith("same-name-studio"))).toBe(true);
  });

  it("skips test and broken websites", async () => {
    for (const options of [{ brand: "<h1>TEST</h1>" }, { brand: "Test" }, { status: "failed" }, { domain: "shop.example" }]) {
      const site = await workspace(options);
      expect(await ensureClubProfileForWebsite(site.websiteId, "sync"), JSON.stringify(options)).toBeNull();
    }
  });

  it("gives a paid website a dofollow plan link", async () => {
    const site = await workspace({ paid: true });
    await ensureClubProfileForWebsite(site.websiteId, "sync");
    const row = await profileOf(site.websiteId);
    expect(row.dofollowSource).toBe("plan");
    expect(row.dofollowUntil).not.toBeNull();
  });
});

describe("the backfill", () => {
  it("keeps team slugs and story slugs as handles, links a team website, and is idempotent", async () => {
    const owner = await account("Agency");
    const slug = `team-${tag()}`;
    const teamDomain = `team-${tag()}.com`;
    const [team] = await test.db
      .insert(blogProfiles)
      .values({ ownerUserId: owner, name: "Team Profile", slug, role: "team", linkUrl: `https://${teamDomain}/` })
      .returning({ id: blogProfiles.id });
    const teamSite = await workspace({ brand: "Totally Different Name", domain: teamDomain });
    const storySlug = `story-biz-${tag()}`;
    const storyDomain = `story-${tag()}.com`;
    await test.db.insert(blogPosts).values({
      slug: `post-${tag()}`,
      title: "Story",
      category: "Customer stories",
      author: "RepGet team",
      status: "published",
      publishedAt: new Date(),
      businessSlug: storySlug,
      businessWebsiteUrl: `https://www.${storyDomain}/`,
    });
    const storySite = await workspace({ brand: "Story Business", domain: storyDomain });
    const junk = await workspace({ brand: "test" });

    const first = await backfillClubProfiles();
    expect(first.created).toBeGreaterThan(0);
    expect(first.organizations).toContain(storySite.orgId);
    const teamRow = await profileOf(teamSite.websiteId);
    expect(teamRow.blogProfileId).toBe(team.id);
    expect(teamRow.handle).toBe(slug);
    expect((await profileOf(storySite.websiteId)).handle).toBe(storySlug);
    expect(await profileOf(junk.websiteId)).toBeUndefined();
    expect((await handlesForBlogProfiles([team.id])).get(team.id)).toBe(slug);

    const before = await test.db.select({ id: clubProfiles.id }).from(clubProfiles);
    const second = await backfillClubProfiles();
    const after = await test.db.select({ id: clubProfiles.id }).from(clubProfiles);
    expect(second.created).toBe(0);
    expect(after.length).toBe(before.length);
  });
});

async function reputation(profileId: string, amount: number) {
  await test.db.insert(clubRpEvents).values({ profileId, eventKey: `test:${tag()}`, kind: "milestone", reason: "first_post", amount, day: "2026-12-01" });
}

async function proMembership(profileId: string, end: Date | null = new Date(Date.now() + 20 * DAY), status = "active") {
  await test.db.insert(clubMemberships).values({ profileId, product: "pro", interval: "month", provider: "stripe", status, currentPeriodEnd: end });
}

describe("the directory", () => {
  it("lists Business (Network Pro) profiles first by reputation, then the Website ones, and searches", async () => {
    const word = `zeta${tag()}`;
    const free = await workspace({ brand: `${word} Free` });
    const launch = await workspace({ brand: `${word} Launch`, paid: true });
    const businessLow = await workspace({ brand: `${word} Business Low` });
    const businessHigh = await workspace({ brand: `${word} Business High` });
    const lapsed = await workspace({ brand: `${word} Lapsed` });
    for (const site of [free, launch, businessLow, businessHigh, lapsed]) await ensureClubProfileForWebsite(site.websiteId, "sync");
    const [freeRow, launchRow, lowRow, highRow, lapsedRow] = await Promise.all([free, launch, businessLow, businessHigh, lapsed].map((site) => profileOf(site.websiteId)));
    // The free website has the most reputation, yet the Business profiles come first.
    await reputation(freeRow.id, 900);
    await reputation(highRow.id, 300);
    await reputation(lowRow.id, 20);
    await proMembership(lowRow.id);
    await proMembership(highRow.id, null);
    // A Pro membership that ended (beyond the grace days) is a Website again.
    await proMembership(lapsedRow.id, new Date(Date.now() - 10 * DAY));
    const voter = await account();
    await toggleProfileUpvote(voter, freeRow.id);
    const { entries } = await listDirectory({ q: word, limit: 50 });
    expect(entries.map((entry) => entry.id)).toEqual([highRow.id, lowRow.id, freeRow.id, lapsedRow.id, launchRow.id]);
    expect(entries.map((entry) => entry.pro)).toEqual([true, true, false, false, false]);
    expect(entries.find((entry) => entry.id === freeRow.id)?.upvotes).toBe(1);
    // A paid plan that includes Pro (Grow) is Business without a membership.
    const [grow] = await test.db.select({ id: plans.id }).from(plans).where(eq(plans.tier, "grow")).limit(1);
    const planId = grow?.id ?? (await test.db.insert(plans).values({ name: "Grow", tier: "grow", priceCents: 9900, articleLimit: 30, keywordLimit: 100, siteLimit: 1, monthlyCredits: 0 }).returning({ id: plans.id }))[0].id;
    await test.db.update(subscriptions).set({ planId }).where(eq(subscriptions.websiteId, launch.websiteId));
    expect((await getProfileByHandle(launchRow.handle))?.pro).toBe(true);
    expect((await listDirectory({ q: word, limit: 50 })).entries.map((entry) => entry.id).indexOf(launchRow.id)).toBe(2);
    await hideOrganizationProfiles(free.orgId);
    expect((await listDirectory({ q: word, limit: 50 })).entries.some((entry) => entry.id === freeRow.id)).toBe(false);
  });

  it("edits a profile, refusing a taken or malformed handle", async () => {
    const a = await workspace();
    const b = await workspace();
    await ensureClubProfileForWebsite(a.websiteId, "sync");
    await ensureClubProfileForWebsite(b.websiteId, "sync");
    const rowA = await profileOf(a.websiteId);
    const rowB = await profileOf(b.websiteId);
    const edit = { businessName: "New Name", handle: rowB.handle, description: "x", about: "", websiteUrl: "acme.com", category: "Design", country: "Italy", logoUrl: "" };
    expect(await updateClubProfile(rowA.id, edit)).toEqual({ ok: false, error: "handle_taken" });
    // The design's required fields: category, country, short description.
    expect(await updateClubProfile(rowA.id, { ...edit, handle: `req-${tag()}`, country: " " })).toEqual({ ok: false, error: "required" });
    expect(await updateClubProfile(rowA.id, { ...edit, handle: `req-${tag()}`, description: "" })).toEqual({ ok: false, error: "description" });
    expect(await updateClubProfile(rowA.id, { ...edit, handle: `req-${tag()}`, links: ["A | a.test", "B | b.test", "C | c.test", "D | d.test"].join("\n") })).toEqual({ ok: false, error: "links_limit", limit: 4 });
    expect(await updateClubProfile(rowA.id, { ...edit, handle: "Bad Handle" })).toEqual({ ok: false, error: "handle_format" });
    expect(await updateClubProfile(rowA.id, { ...edit, handle: `new-${tag()}`, logoUrl: "http://insecure.com/x.png" })).toEqual({ ok: false, error: "logo" });
    const fresh = `fresh-${tag()}`;
    expect(await updateClubProfile(rowA.id, { ...edit, handle: fresh })).toEqual({ ok: true, handle: fresh });
    expect((await getProfileByHandle(fresh))?.websiteUrl).toBe("https://acme.com/");
    // The public email and other links; a social network link moves into Socials.
    expect(await updateClubProfile(rowA.id, { ...edit, handle: fresh, email: "Hello@Acme.com", links: ["Shop | shop.acme.com", "Insta | instagram.com/acme"].join("\n") })).toEqual({ ok: true, handle: fresh });
    const [saved] = await test.db.select({ links: clubProfiles.links, socials: clubProfiles.socials }).from(clubProfiles).where(eq(clubProfiles.id, rowA.id));
    expect(saved).toEqual({ links: [{ label: "Shop", url: "https://shop.acme.com/" }], socials: { instagram: "https://instagram.com/acme" } });
    expect((await getContacts(rowA.id))?.email).toBe("hello@acme.com");
  });
});

describe("upvotes and follows", () => {
  it("one per member, toggled, never one's own", async () => {
    const site = await workspace();
    const { id } = (await ensureClubProfileForWebsite(site.websiteId, "sync"))!;
    const voter = await account();
    expect(await toggleProfileUpvote(voter, id)).toEqual({ ok: true, on: true, count: 1 });
    expect(await toggleProfileUpvote(voter, id)).toEqual({ ok: true, on: false, count: 0 });
    expect(await toggleProfileUpvote(site.ownerId, id)).toEqual({ ok: false, error: "own" });
    expect(await canActAs(site.ownerId, id)).toBe(true);
    expect(await canActAs(voter, id)).toBe(false);
  });

  it("the team upvotes a new profile once a day, each team profile once", async () => {
    await test.db.update(blogProfiles).set({ active: false });
    const agency = await account("Agency");
    const ids = [];
    for (let n = 0; n < 3; n += 1) {
      const [row] = await test.db.insert(blogProfiles).values({ ownerUserId: agency, name: `T${n}`, slug: `t${n}-${tag()}`, sortOrder: n }).returning({ id: blogProfiles.id });
      ids.push(row.id);
    }
    const site = await workspace();
    const { id } = (await ensureClubProfileForWebsite(site.websiteId, "sync"))!;
    // Never in the profile's first hour (Daniel, 2026-12-08); times from the stored creation time.
    const [created] = await test.db.select({ at: clubProfiles.createdAt }).from(clubProfiles).where(eq(clubProfiles.id, id));
    expect(await teamUpvoteRound(new Date(created.at.getTime() + 30 * 60 * 1000))).not.toContain(id);
    const day1 = new Date(created.at.getTime() + 2 * 60 * 60 * 1000);
    expect(await teamUpvoteRound(day1)).toContain(id);
    expect(await teamUpvoteRound(day1)).not.toContain(id);
    await teamUpvoteRound(new Date(day1.getTime() + DAY));
    await teamUpvoteRound(new Date(day1.getTime() + 2 * DAY));
    expect(await teamUpvoteRound(new Date(day1.getTime() + 3 * DAY))).not.toContain(id);
    const given = await test.db.select().from(clubProfileUpvotes).where(and(eq(clubProfileUpvotes.profileId, id), isNotNull(clubProfileUpvotes.teamProfileId)));
    expect(given.map((row) => row.teamProfileId).sort()).toEqual([...ids].sort());
    expect((await upvotesReceivedSince(new Date(day1.getTime() - DAY))).find((row) => row.profileId === id)?.total).toBe(3);
  });

  it("gives a new profile its first team upvote an hour after it is created, and never to a team profile", async () => {
    await test.db.update(blogProfiles).set({ active: false });
    const agency = await account("Agency");
    const team = [];
    for (let n = 0; n < 2; n += 1) {
      const [row] = await test.db.insert(blogProfiles).values({ ownerUserId: agency, name: `Team ${n}`, slug: `team${n}-${tag()}`, sortOrder: n }).returning({ id: blogProfiles.id });
      team.push(row.id);
    }
    // A team profile is a Network profile too: it never receives automatic upvotes.
    const [teamProfile] = await test.db.insert(clubProfiles).values({ blogProfileId: team[1], handle: `team-${tag()}`, businessName: "Team", createdVia: "team" }).returning({ id: clubProfiles.id });
    const site = await workspace();
    const { id } = (await ensureClubProfileForWebsite(site.websiteId, "sync"))!;
    const [created] = await test.db.select({ at: clubProfiles.createdAt }).from(clubProfiles).where(eq(clubProfiles.id, id));
    const at = (minutes: number) => new Date(created.at.getTime() + minutes * 60 * 1000);
    const hourly = (now: Date) => teamUpvoteRound(now, undefined, { firstOnly: true });
    expect(await hourly(at(59))).not.toContain(id);
    expect(await hourly(at(61))).toContain(id);
    // The hourly job gives only the first; the next ones come from the daily round on later days.
    expect(await hourly(at(61 + 60))).not.toContain(id);
    expect(await hourly(at(61 + 25 * 60))).not.toContain(id);
    expect(await teamUpvoteRound(at(61 + 25 * 60))).toContain(id);
    const given = await test.db.select().from(clubProfileUpvotes).where(and(eq(clubProfileUpvotes.profileId, id), isNotNull(clubProfileUpvotes.teamProfileId)));
    expect(given).toHaveLength(2);
    for (const now of [at(61), at(61 + 25 * 60)]) {
      expect(await teamUpvoteRound(now)).not.toContain(teamProfile.id);
      expect(await hourly(now)).not.toContain(teamProfile.id);
    }
    expect(await test.db.select().from(clubProfileUpvotes).where(eq(clubProfileUpvotes.profileId, teamProfile.id))).toEqual([]);
  });

  it("follows as a profile the member owns", async () => {
    const a = await workspace();
    const b = await workspace();
    const pa = (await ensureClubProfileForWebsite(a.websiteId, "sync"))!.id;
    const pb = (await ensureClubProfileForWebsite(b.websiteId, "sync"))!.id;
    expect(await toggleFollow(a.ownerId, pa, pb)).toEqual({ ok: true, on: true, followers: 1 });
    expect(await toggleFollow(a.ownerId, pa, pa)).toEqual({ ok: false, error: "own" });
    expect(await toggleFollow(b.ownerId, pa, pb)).toEqual({ ok: false, error: "no_profile" });
    expect((await getProfileByHandle((await profileOf(a.websiteId)).handle))?.following).toBe(1);
  });
});

describe("messages", () => {
  it("Free sends 10 a day, then is refused with the limit; paid sends 30", async () => {
    const free = await workspace();
    const paid = await workspace({ paid: true });
    const other = await workspace();
    const pf = (await ensureClubProfileForWebsite(free.websiteId, "sync"))!.id;
    const pp = (await ensureClubProfileForWebsite(paid.websiteId, "sync"))!.id;
    const po = (await ensureClubProfileForWebsite(other.websiteId, "sync"))!.id;
    const now = new Date("2026-12-04T10:00:00Z");
    for (let n = 0; n < 10; n += 1) {
      const result = await sendMessage({ userId: free.ownerId, fromProfileId: pf, toProfileId: po, body: `Hello ${n}`, now });
      expect(result.ok, `message ${n}`).toBe(true);
    }
    const refused = await sendMessage({ userId: free.ownerId, fromProfileId: pf, toProfileId: po, body: "One more", now });
    expect(refused).toMatchObject({ ok: false, error: "limit", quota: { limit: 10, remaining: 0 } });
    expect((await messageQuota(pf, now)).remaining).toBe(0);
    // The next UTC day starts again.
    expect((await sendMessage({ userId: free.ownerId, fromProfileId: pf, toProfileId: po, body: "Tomorrow", now: new Date(now.getTime() + DAY) })).ok).toBe(true);

    expect(await messageQuota(pp, now)).toMatchObject({ limit: 30, paid: true });
    for (let n = 0; n < 30; n += 1) expect((await sendMessage({ userId: paid.ownerId, fromProfileId: pp, toProfileId: po, body: `Hi ${n}`, now })).ok).toBe(true);
    expect(await sendMessage({ userId: paid.ownerId, fromProfileId: pp, toProfileId: po, body: "31", now })).toMatchObject({ ok: false, error: "limit" });

    const [counter] = await test.db.select().from(clubMessageDays).where(and(eq(clubMessageDays.profileId, pf), eq(clubMessageDays.day, "2026-12-04")));
    expect(counter.sent).toBe(10);
    const threads = await listThreads(po);
    expect(threads.map((thread) => thread.profileId).sort()).toEqual([pf, pp].sort());
    expect(threads.find((thread) => thread.profileId === pf)?.unread).toBe(11);
    expect((await listConversation(po, pf)).length).toBe(11);
  });

  it("refuses sending as someone else's profile, to oneself or empty", async () => {
    const a = await workspace();
    const b = await workspace();
    const pa = (await ensureClubProfileForWebsite(a.websiteId, "sync"))!.id;
    const pb = (await ensureClubProfileForWebsite(b.websiteId, "sync"))!.id;
    expect(await sendMessage({ userId: b.ownerId, fromProfileId: pa, toProfileId: pb, body: "x" })).toMatchObject({ ok: false, error: "no_profile" });
    expect(await sendMessage({ userId: a.ownerId, fromProfileId: pa, toProfileId: pa, body: "x" })).toMatchObject({ ok: false, error: "self" });
    expect(await sendMessage({ userId: a.ownerId, fromProfileId: pa, toProfileId: pb, body: "   " })).toMatchObject({ ok: false, error: "empty" });
  });
});

describe("removing a spam profile (administrators)", () => {
  it("takes it out of every list, the feed, the sitemap and its owner's hands, and restores it", async () => {
    const word = `spam${tag()}`;
    const site = await workspace({ brand: `${word} Shop` });
    const { id } = (await ensureClubProfileForWebsite(site.websiteId, "sync"))!;
    const row = await profileOf(site.websiteId);
    const post = await createPost({ userId: site.ownerId, profileId: id, body: `Buy now ${word}` });
    expect(post.ok).toBe(true);
    expect(await removeClubProfile(id, "admin@repget.test")).toBe(true);
    expect(await removeClubProfile(id, "admin@repget.test")).toBe(false);
    const [stored] = await test.db.select().from(clubProfiles).where(eq(clubProfiles.id, id));
    expect(stored.visibility).toBe("removed");
    expect(stored.removedBy).toBe("admin@repget.test");
    expect(stored.removedAt).toBeInstanceOf(Date);
    expect((await listDirectory({ q: word, limit: 50 })).entries).toEqual([]);
    expect((await listFeed({ sort: "latest", limit: 100 })).some((item) => item.author.id === id)).toBe(false);
    expect((await clubSitemapProfiles()).some((item) => item.handle === row.handle)).toBe(false);
    expect((await getProfileByHandle(row.handle))?.visibility).toBe("removed");
    // The owner can neither act as it nor show it again.
    expect((await ownedProfiles(site.ownerId)).some((item) => item.id === id)).toBe(false);
    expect(await canActAs(site.ownerId, id)).toBe(false);
    await setProfileVisibility(id, true);
    expect((await getProfileByHandle(row.handle))?.visibility).toBe("removed");
    // Its website keeps it (no second profile is made for it).
    expect(await ensureClubProfileForWebsite(site.websiteId, "sync")).toEqual({ id, created: false });
    expect((await listRemovedProfiles()).some((item) => item.id === id)).toBe(true);
    expect(await restoreClubProfile(id)).toBe(true);
    expect(await restoreClubProfile(id)).toBe(false);
    expect((await listDirectory({ q: word, limit: 50 })).entries.map((entry) => entry.id)).toEqual([id]);
    expect(await canActAs(site.ownerId, id)).toBe(true);
    const [restored] = await test.db.select().from(clubProfiles).where(eq(clubProfiles.id, id));
    expect([restored.visibility, restored.removedAt, restored.removedBy]).toEqual(["visible", null, null]);
  });
});

describe("the feed", () => {
  it("posts go live at once, can be upvoted, reported once per member and removed by an admin", async () => {
    const site = await workspace();
    const { id: profileId } = (await ensureClubProfileForWebsite(site.websiteId, "sync"))!;
    const topic = `Topic${tag().replace(/-/g, "")}`;
    const posted = await createPost({ userId: site.ownerId, profileId, body: `Hello Network #${topic}`, linkUrl: "acme.com/page" });
    expect(posted.ok).toBe(true);
    const postId = (posted as { id: string }).id;
    const [stored] = await test.db.select().from(clubPosts).where(eq(clubPosts.id, postId));
    expect(stored.linkUrl).toBe("https://acme.com/page");
    expect((await listFeed({ sort: "latest", limit: 50 })).some((post) => post.id === postId)).toBe(true);
    expect((await listFeed({ sort: "recommended", limit: 50, topic })).map((post) => post.id)).toEqual([postId]);
    expect((await trendingTopics(50)).some((entry) => entry.topic === topic)).toBe(true);

    const reader = await account();
    expect(await togglePostUpvote(reader, postId)).toMatchObject({ ok: true, on: true, count: 1 });
    expect(await reportPost(reader, postId, "spam", undefined, "  Same link every day.  ")).toBe("reported");
    expect(await reportPost(reader, postId, null)).toBe("already");
    const reported = (await listReportedPosts()).find((post) => post.id === postId);
    expect(reported?.reportCount).toBe(1);
    // The admin list shows each report's reason and context.
    expect(reported?.reports).toEqual([{ reason: "spam", context: "Same link every day.", createdAt: expect.any(Date) }]);
    await setPostRemoved(postId, true, "admin@repget.test");
    expect((await listFeed({ sort: "latest", limit: 50 })).some((post) => post.id === postId)).toBe(false);
    await setPostRemoved(postId, false, "admin@repget.test");
    expect((await listFeed({ sort: "latest", limit: 50 })).some((post) => post.id === postId)).toBe(true);
  });

  it("refuses posting as another's profile, from a hidden profile, or a bad link", async () => {
    const site = await workspace();
    const stranger = await account();
    const { id: profileId } = (await ensureClubProfileForWebsite(site.websiteId, "sync"))!;
    expect(await createPost({ userId: stranger, profileId, body: "x" })).toEqual({ ok: false, error: "no_profile" });
    expect(await createPost({ userId: site.ownerId, profileId, body: "x", linkUrl: "javascript:alert(1)" })).toEqual({ ok: false, error: "link" });
    await hideOrganizationProfiles(site.orgId);
    expect(await createPost({ userId: site.ownerId, profileId, body: "x" })).toEqual({ ok: false, error: "hidden" });
  });
});

describe("link states, ownership and emails", () => {
  it("syncs a lapsed plan back to nofollow and a badge to dofollow", async () => {
    const site = await workspace({ paid: true });
    const { id } = (await ensureClubProfileForWebsite(site.websiteId, "sync"))!;
    await test.db.update(subscriptions).set({ status: "canceled" }).where(eq(subscriptions.websiteId, site.websiteId));
    await syncDofollow([id]);
    expect((await profileOf(site.websiteId)).dofollowSource).toBe("none");
    await test.db.update(clubProfiles).set({ badgeOk: true, badgeCheckedAt: new Date() }).where(eq(clubProfiles.id, id));
    await syncDofollow([id]);
    expect((await profileOf(site.websiteId)).dofollowSource).toBe("badge");
  });

  it("finds the profiles a member owns and the handle their comments link to", async () => {
    const site = await workspace();
    await ensureClubProfileForWebsite(site.websiteId, "sync");
    const owned = await ownedProfiles(site.ownerId);
    expect(owned).toHaveLength(1);
    expect((await handlesForUsers([site.ownerId])).get(site.ownerId)).toBe(owned[0].handle);
  });

  it("emails once per workspace, the upvote digest once a day, and the day-2 offer once", async () => {
    await test.db.insert(platformControls).values({ key: "lifecycle_emails", enabled: true }).onConflictDoUpdate({ target: platformControls.key, set: { enabled: true } });
    const site = await workspace({ createdAt: new Date(Date.now() - 2 * DAY) });
    const { id } = (await ensureClubProfileForWebsite(site.websiteId, "backfill"))!;

    expect(await sendProfileLiveEmails([site.orgId])).toBe(1);
    expect(await sendProfileLiveEmails([site.orgId])).toBe(0);
    const live = state.sent.find((mail) => mail.to === `${site.ownerId}@mail.test`);
    expect(live?.subject).toBe("Your business is now on the RepGet Network");
    expect(live?.text).toContain("https://www.repget.com/network/hide/");
    expect((await profileOf(site.websiteId)).hideEmailSentAt).not.toBeNull();

    const voter = await account();
    await toggleProfileUpvote(voter, id);
    const since = new Date(Date.now() - DAY);
    expect(await sendUpvoteEmails(since)).toBeGreaterThanOrEqual(1);
    const before = state.sent.length;
    await sendUpvoteEmails(since);
    expect(state.sent.filter((mail) => mail.to === `${site.ownerId}@mail.test` && /upvote/i.test(mail.subject))).toHaveLength(1);
    expect(state.sent.length).toBeGreaterThanOrEqual(before);

    expect(await sendDofollowOffers()).toBeGreaterThanOrEqual(1);
    await sendDofollowOffers();
    expect(state.sent.filter((mail) => mail.to === `${site.ownerId}@mail.test` && /dofollow/i.test(mail.subject))).toHaveLength(1);
    const rows = await test.db.select().from(lifecycleEmails).where(eq(lifecycleEmails.organizationId, site.orgId));
    expect(rows.map((row) => row.kind).sort()).toEqual(["network_dofollow_offer", "network_profile_live", "network_upvote"]);
  });
});

describe("businesses you might like (the feed's carousel)", () => {
  it("are visible Business profiles, never the viewer's own or ones they already follow", async () => {
    const mine = await workspace();
    const followed = await workspace();
    const suggested = await workspace();
    const free = await workspace();
    const hidden = await workspace();
    const ids = [];
    for (const site of [mine, followed, suggested, free, hidden]) ids.push((await ensureClubProfileForWebsite(site.websiteId, "sync"))!.id);
    const [mineId, followedId, suggestedId, freeId, hiddenId] = ids;
    for (const id of [mineId, followedId, suggestedId, hiddenId]) await proMembership(id);
    await hideOrganizationProfiles(hidden.orgId);
    await toggleFollow(mine.ownerId, mineId, followedId);
    const picked = (await businessesYouMightLike({ actingId: mineId }, { limit: 500 })).map((item) => item.id);
    expect(picked).toContain(suggestedId);
    for (const id of [mineId, followedId, freeId, hiddenId]) expect(picked).not.toContain(id);
    // A visitor (no profile) is offered the followed one too.
    expect((await businessesYouMightLike({ actingId: null }, { limit: 500 })).map((item) => item.id)).toContain(followedId);
  });

  it("the carousel fills its empty places with other listed members: not followed first, never the viewer's own, hidden ones or a card twice", async () => {
    const mine = await workspace();
    const business = await workspace();
    const plain = await workspace();
    const followedPlain = await workspace();
    const hidden = await workspace();
    const ids = [];
    for (const site of [mine, business, plain, followedPlain, hidden]) ids.push((await ensureClubProfileForWebsite(site.websiteId, "sync"))!.id);
    const [mineId, businessId, plainId, followedPlainId, hiddenId] = ids;
    await proMembership(businessId);
    await hideOrganizationProfiles(hidden.orgId);
    await toggleFollow(mine.ownerId, mineId, followedPlainId);
    const businesses = (await businessesYouMightLike({ actingId: mineId })).map((item) => item.id);
    // Enough Business profiles: nothing is added.
    expect((await carouselBusinesses({ actingId: mineId }, { min: 1 })).map((item) => item.id)).toEqual(businesses);
    // Too few: the Business ones lead, then the others, the followed ones last.
    const cards = (await carouselBusinesses({ actingId: mineId }, { min: 500 })).map((item) => item.id);
    expect(cards.slice(0, businesses.length)).toEqual(businesses);
    expect(cards).toContain(businessId);
    expect(cards).toContain(plainId);
    expect(cards.indexOf(plainId)).toBeLessThan(cards.indexOf(followedPlainId));
    for (const id of [mineId, hiddenId]) expect(cards).not.toContain(id);
    expect(new Set(cards).size).toBe(cards.length);
  });
});
