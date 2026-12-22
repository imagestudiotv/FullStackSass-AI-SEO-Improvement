import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubHiddenPosts, clubMessages, clubOpportunities, clubPolls, clubPosts, clubProfiles, clubSaves, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Part 3 of the Network redesign (16 Dec 2026 ticket) on the migrations' own
 * database: the posts with their own fields, Business Opportunities, the
 * answers to one, a poll's end and the feed's filters.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { MESSAGE_MAX, POSTS_PER_DAY } from "./config";
import { createPost, getPost, listFeed, setPostRemoved, updatePost } from "./feed";
import { createKindPost, updateKindPost } from "./kind-posts";
import { listOpportunities, messagePosts, openCategories, opportunityPosts, respondToOpportunity, setOpportunityStatus, type OpportunityQuery } from "./opportunities";
import { createPollPost, pollsFor, votePoll } from "./polls";
import type { KindInput, OpportunityCategory } from "./post-kinds";
import { ensureClubProfileForWebsite, listDirectory } from "./profiles";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);
const NOW = new Date("2026-12-16T10:00:00Z");
const at = (hours: number) => new Date(NOW.getTime() + hours * 60 * 60 * 1000);

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  await test.db.delete(clubMessages);
  await test.db.delete(clubPosts);
  await test.db.delete(clubProfiles);
});

async function business(change: Partial<typeof clubProfiles.$inferInsert> = {}, language = "en") {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things.", industry: "Crafts", country: "Norway", language, status: "ready" })
    .returning({ id: websites.id });
  const profile = await ensureClubProfileForWebsite(site.id, "sync");
  const [row] = await test.db
    .update(clubProfiles)
    .set({ updatedAt: new Date(), ...change })
    .where(eq(clubProfiles.id, profile!.id))
    .returning({ handle: clubProfiles.handle, name: clubProfiles.businessName });
  return { userId, orgId, id: profile!.id, ...row };
}
type Business = Awaited<ReturnType<typeof business>>;

const wanted = (category: OpportunityCategory = "services", change: Partial<KindInput> = {}): KindInput => ({ kind: "opportunity", title: "Looking for a photographer", body: "For our new catalogue.", category, location: "Worldwide", ...change });

async function publish(one: Business, post: KindInput = wanted(), now = NOW) {
  const result = await createKindPost({ userId: one.userId, profileId: one.id, post, now });
  if (!result.ok) throw new Error(result.error);
  return result.id;
}
const viewerOf = (one: Business) => ({ userId: one.userId, actingId: one.id, profileIds: [one.id] });
const ids = async (query: Partial<OpportunityQuery> = {}) => (await listOpportunities({ limit: 50, ...query })).posts.map((post) => post.id);

describe("a post with its own fields", () => {
  it("is live at once with its headline, details and picture, and reads back", async () => {
    const one = await business();
    const picture = { url: "https://media.example/a.webp", thumbUrl: null, width: 800, height: 600, alt: null };
    const made = await createKindPost({ userId: one.userId, profileId: one.id, post: wanted("affiliates", { location: "Italy" }), images: [picture], now: NOW });
    expect(made.ok).toBe(true);
    const post = await getPost((made as { id: string }).id);
    expect(post).toMatchObject({ kind: "opportunity", title: "Looking for a photographer", opportunity: { category: "affiliates", location: "Italy", theme: "affiliate", status: "open" }, images: [picture] });
    const growth = await publish(one, { kind: "growth", title: "Up", body: "How.", period: "May", metrics: [{ name: "Visitors", value: "+40%" }], trend: "1, 4", source: "Own records" });
    expect(await getPost(growth)).toMatchObject({ kind: "growth", opportunity: null, details: { period: "May", trend: [1, 4], source: "Own records" } });
  });

  it("needs a profile that is the member's and visible, and counts to the day's posts", async () => {
    const [one, other] = [await business(), await business()];
    expect(await createKindPost({ userId: one.userId, profileId: other.id, post: wanted() })).toEqual({ ok: false, error: "no_profile" });
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, other.id));
    expect(await createKindPost({ userId: other.userId, profileId: other.id, post: wanted() })).toEqual({ ok: false, error: "hidden" });
    await test.db.insert(clubPosts).values(Array.from({ length: POSTS_PER_DAY }, (_, n) => ({ profileId: one.id, userId: one.userId, body: `Post ${n}`, createdAt: NOW })));
    expect(await createKindPost({ userId: one.userId, profileId: one.id, post: wanted(), now: at(1) })).toEqual({ ok: false, error: "rate" });
    expect(await createKindPost({ userId: one.userId, profileId: one.id, post: wanted(), now: at(24) })).toMatchObject({ ok: true });
  });

  it("is edited by its author only, and keeps its kind", async () => {
    const [one, other] = [await business(), await business()];
    const id = await publish(one);
    expect(await updateKindPost({ userId: other.userId, postId: id, post: wanted() })).toEqual({ ok: false, error: "not_found" });
    expect(await updateKindPost({ userId: one.userId, postId: id, post: { kind: "intro", title: "x", body: "y" } })).toEqual({ ok: false, error: "not_found" });
    expect(await updatePost({ userId: one.userId, postId: id, body: "Plain" })).toEqual({ ok: false, error: "not_found" });
    expect(await updateKindPost({ userId: one.userId, postId: id, post: wanted("hiring", { title: "Hiring", location: "Spain" }), now: at(0.25) })).toEqual({ ok: true });
    expect(await getPost(id)).toMatchObject({ title: "Hiring", opportunity: { category: "hiring", theme: "hiring", location: "Spain" } });
    // A plain post is not turned into one either.
    const plain = await createPost({ userId: one.userId, profileId: one.id, body: "Plain" });
    expect(await updateKindPost({ userId: one.userId, postId: (plain as { id: string }).id, post: wanted() })).toEqual({ ok: false, error: "not_found" });
  });
});

describe("an introduction's \"open to\"", () => {
  const openTo = async (one: Business) => (await test.db.select({ openTo: clubProfiles.openTo }).from(clubProfiles).where(eq(clubProfiles.id, one.id)))[0].openTo;
  const intro = (keys: string[]): KindInput => ({ kind: "intro", title: "Meet us", body: "We make things.", openTo: keys });

  it("is added to the profile when it is published and when it is edited", async () => {
    const one = await business({ openTo: ["partnerships"] });
    const id = await publish(one, intro(["new_clients"]));
    expect(await openTo(one)).toEqual(["new_clients", "partnerships"]);
    expect(await updateKindPost({ userId: one.userId, postId: id, post: intro(["networking"]), now: at(0.25) })).toEqual({ ok: true });
    expect([...((await openTo(one)) as string[])].sort()).toEqual(["networking", "new_clients", "partnerships"]);
    expect(await getPost(id)).toMatchObject({ details: { openTo: ["networking"] } });
  });

  it("stays as it was with a refused introduction or another kind of post", async () => {
    const one = await business({ openTo: ["partnerships"] });
    expect(await createKindPost({ userId: one.userId, profileId: one.id, post: { ...intro(["new_clients"]), title: "" }, now: NOW })).toMatchObject({ ok: false });
    await publish(one);
    expect(await openTo(one)).toEqual(["partnerships"]);
  });
});

describe("Business Opportunities", () => {
  it("are drawn by id for the search, in its order, without closed, removed or hidden ones", async () => {
    const [one, hidden] = [await business(), await business()];
    const [first, second, closed, gone] = [await publish(one), await publish(one), await publish(one), await publish(one)];
    const away = await publish(hidden);
    await setOpportunityStatus({ userId: one.userId, postId: closed, status: "closed" });
    await setPostRemoved(gone, true, "admin@mail.test");
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, hidden.id));
    const posts = await opportunityPosts([second, away, gone, closed, first]);
    expect(posts.map((post) => [post.id, post.opportunity?.status])).toEqual([[second, "open"], [first, "open"]]);
    expect(await opportunityPosts([])).toEqual([]);
  });

  it("lists the open ones, newest first, by category and by words", async () => {
    const [one, two] = [await business(), await business({ businessName: "Brightframe Studio" })];
    const first = await publish(one, wanted("services"), at(0));
    const second = await publish(two, wanted("backlink_exchange", { title: "Guest articles about 100% wool", location: "Italy" }), at(1));
    await createPost({ userId: one.userId, profileId: one.id, body: "Not an opportunity" });
    expect(await ids()).toEqual([second, first]);
    expect(await listOpportunities({ limit: 1 })).toMatchObject({ total: 2, matched: false });
    expect(await ids({ limit: 1, offset: 1 })).toEqual([first]);
    expect(await ids({ category: "services" })).toEqual([first]);
    expect(await ids({ q: "brightframe" })).toEqual([second]);
    expect(await ids({ q: "italy wool" })).toEqual([second]);
    expect(await ids({ q: "italy photographer" })).toEqual([]);
    // A sign in the words is a letter, not a wildcard.
    expect(await ids({ q: "100%" })).toEqual([second]);
    expect(await ids({ q: "_" })).toEqual([]);
    // The category's name in the reader's language.
    expect(await ids({ q: "scambio", labels: { backlink_exchange: "Scambio di backlink" } })).toEqual([second]);
    expect(await openCategories()).toEqual(["services", "backlink_exchange"]);
  });

  it("never shows a hidden or unlisted profile's, a removed or deleted one, or one the member hid", async () => {
    const [hidden, left, removed, deleted, seen] = [await business(), await business(), await business(), await business(), await business()];
    const posts = { hidden: await publish(hidden), left: await publish(left), removed: await publish(removed), deleted: await publish(deleted), seen: await publish(seen) };
    expect(await ids()).toHaveLength(5);
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, hidden.id));
    await test.db.delete(member).where(eq(member.organizationId, left.orgId));
    await setPostRemoved(posts.removed, true, "admin@mail.test");
    await test.db.update(clubPosts).set({ deletedAt: new Date() }).where(eq(clubPosts.id, posts.deleted));
    expect(await ids()).toEqual([posts.seen]);
    expect((await listFeed({ sort: "latest", limit: 20, kind: "opportunity" })).map((post) => post.id)).toEqual([posts.seen]);
    const reader = await business();
    for (const gone of [posts.hidden, posts.left, posts.removed, posts.deleted]) {
      expect(await respondToOpportunity({ userId: reader.userId, fromProfileId: reader.id, postId: gone, body: "Hello" })).toEqual({ ok: false, error: "not_found" });
    }
    await test.db.insert(clubHiddenPosts).values({ postId: posts.seen, userId: reader.userId });
    expect(await ids({ viewer: viewerOf(reader) })).toEqual([]);
  });

  it("For You: what fits the profile first, then the newest, one's own last of the matches", async () => {
    const me = await business({ category: "Photography", country: "Italy", openTo: ["affiliates"] }, "it");
    const author = await business({ category: "Retail", country: "Spain" }, "es");
    const italian = await business({ category: "Retail", country: "Italy" }, "it");
    const plain = await publish(author, wanted("hiring", { title: "A cook", body: "Full time." }), at(5));
    const mine = await publish(me, wanted("affiliates", { title: "Sell our prints", body: "Ten percent." }), at(4));
    const near = await publish(italian, wanted("hiring", { title: "A driver", body: "Part time." }), at(3));
    const open = await publish(author, wanted("affiliates", { title: "Recommend us", body: "Monthly reports." }), at(2));
    const trade = await publish(italian, wanted("affiliates", { title: "Photography partners", body: "For weddings." }), at(1));
    const found = await listOpportunities({ limit: 20, viewer: viewerOf(me) });
    expect(found.matched).toBe(true);
    // trade: category 2 + line of business 2 + country 1 + language 1; near and open: 2 each, the newer first; one's own and the rest: none.
    expect(found.posts.map((post) => post.id)).toEqual([trade, near, open, plain, mine]);
    // A chosen category, and a visitor, see the newest.
    expect(await listOpportunities({ limit: 20, category: "affiliates", viewer: viewerOf(me) })).toMatchObject({ matched: false, total: 3 });
    expect(await ids()).toEqual([plain, mine, near, open, trade]);
  });

  it("is closed and opened again by its author, who still finds it under Yours", async () => {
    const [one, other] = [await business(), await business()];
    const id = await publish(one);
    expect(await setOpportunityStatus({ userId: other.userId, postId: id, status: "closed" })).toBe(false);
    expect(await setOpportunityStatus({ userId: one.userId, postId: id, status: "closed", now: NOW })).toBe(true);
    expect(await ids()).toEqual([]);
    expect(await openCategories()).toEqual([]);
    expect(await ids({ list: "mine", viewer: viewerOf(one) })).toEqual([id]);
    expect(await ids({ list: "mine", viewer: viewerOf(other) })).toEqual([]);
    // The post itself stays in the feed, marked closed, but not under "Opportunities".
    expect((await listFeed({ sort: "latest", limit: 5 }))[0]).toMatchObject({ id, opportunity: { status: "closed" } });
    expect(await listFeed({ sort: "latest", limit: 5, kind: "opportunity" })).toEqual([]);
    // An edit does not open it again.
    expect(await updateKindPost({ userId: one.userId, postId: id, post: wanted("services", { title: "New words" }), now: at(0.25) })).toEqual({ ok: true });
    expect((await getPost(id))?.opportunity?.status).toBe("closed");
    expect(await setOpportunityStatus({ userId: one.userId, postId: id, status: "open" })).toBe(true);
    expect((await test.db.select({ closedAt: clubOpportunities.closedAt }).from(clubOpportunities))[0].closedAt).toBeNull();
    expect(await ids()).toEqual([id]);
  });

  it("is found under Saved by the member who saved it", async () => {
    const [one, reader] = [await business(), await business()];
    const id = await publish(one);
    await publish(one);
    await test.db.insert(clubSaves).values({ userId: reader.userId, targetType: "post", targetId: id });
    expect(await ids({ list: "saved", viewer: viewerOf(reader) })).toEqual([id]);
    expect(await ids({ list: "saved", viewer: viewerOf(one) })).toEqual([]);
    expect(await ids({ list: "saved" })).toEqual([]);
  });
});

describe("an answer to an opportunity", () => {
  it("is a message to its author with the post attached, within the day's limit", async () => {
    const [author, reader] = [await business(), await business()];
    const id = await publish(author);
    const sent = await respondToOpportunity({ userId: reader.userId, fromProfileId: reader.id, postId: id, body: " Here is our work. ", now: NOW });
    expect(sent).toMatchObject({ ok: true, toProfileId: author.id });
    const [message] = await test.db.select().from(clubMessages);
    expect(message).toMatchObject({ senderProfileId: reader.id, recipientProfileId: author.id, body: "Here is our work.", postId: id });
    expect((await messagePosts([message.id])).get(message.id)).toEqual({ postId: id, title: "Looking for a photographer" });
    const { quota } = sent as { quota: { remaining: number } };
    for (let n = 0; n < quota.remaining; n++) await respondToOpportunity({ userId: reader.userId, fromProfileId: reader.id, postId: id, body: `More ${n}`, now: NOW });
    expect(await respondToOpportunity({ userId: reader.userId, fromProfileId: reader.id, postId: id, body: "Too many", now: NOW })).toMatchObject({ ok: false, error: "limit", quota: { remaining: 0 } });
    // The removed post is no longer named in the inbox; the message stays.
    await setPostRemoved(id, true, "admin@mail.test");
    expect((await messagePosts([message.id])).size).toBe(0);
  });

  it("is refused to oneself, to a closed one, as somebody else, and without words", async () => {
    const [author, reader] = [await business(), await business()];
    const id = await publish(author);
    const answer = (change: object) => respondToOpportunity({ userId: reader.userId, fromProfileId: reader.id, postId: id, body: "Hello", now: NOW, ...change });
    expect(await answer({ userId: author.userId, fromProfileId: author.id })).toEqual({ ok: false, error: "self" });
    expect(await answer({ fromProfileId: author.id })).toMatchObject({ ok: false, error: "no_profile" });
    expect(await answer({ body: "  " })).toMatchObject({ ok: false, error: "empty" });
    expect(await answer({ body: "x".repeat(MESSAGE_MAX + 1) })).toMatchObject({ ok: false, error: "too_long" });
    await setOpportunityStatus({ userId: author.userId, postId: id, status: "closed" });
    expect(await answer({})).toEqual({ ok: false, error: "closed" });
    const plain = await createPost({ userId: author.userId, profileId: author.id, body: "Plain" });
    expect(await answer({ postId: (plain as { id: string }).id })).toEqual({ ok: false, error: "not_found" });
    expect(await test.db.select().from(clubMessages)).toEqual([]);
  });
});

describe("a poll never closes (22 Dec 2026)", () => {
  it("takes votes at any time, new polls get no end and old ones lose theirs", async () => {
    const [author, voter, late, older] = [await business(), await business(), await business(), await business()];
    const made = await createPollPost({ userId: author.userId, profileId: author.id, question: "Which?", options: ["One", "Two"], now: NOW });
    const id = (made as { id: string }).id;
    expect((await test.db.select({ endsAt: clubPolls.endsAt }).from(clubPolls).where(eq(clubPolls.postId, id)))[0]).toEqual({ endsAt: null });
    expect(await votePoll({ userId: voter.userId, profileId: voter.id, postId: id, option: 1, now: at(23) })).toMatchObject({ ok: true, poll: { mine: 1 } });
    // A year later the poll still counts a vote.
    expect(await votePoll({ userId: late.userId, profileId: late.id, postId: id, option: 0, now: at(24 * 365) })).toMatchObject({ ok: true, poll: { counts: [1, 1], mine: 0 } });
    // A poll published between 16 and 22 Dec 2026 still has its old end: it takes votes after it too.
    await test.db.update(clubPolls).set({ endsAt: at(24) }).where(eq(clubPolls.postId, id));
    expect(await votePoll({ userId: older.userId, profileId: older.id, postId: id, option: 1, now: at(48) })).toMatchObject({ ok: true, poll: { counts: [1, 2] } });
    expect((await pollsFor([id], [])).get(id)).not.toHaveProperty("closed");
  });
});

describe("the feed's buttons", () => {
  it("keep one kind of post, with the sort, the topic and paging", async () => {
    const one = await business();
    const growth: KindInput = { kind: "growth", title: "Up", body: "How #Growth", period: "May", metrics: [{ name: "Visitors", value: "5" }], source: "Own records" };
    const older = await publish(one, growth, at(0));
    const newer = await publish(one, { ...growth, body: "How" }, at(1));
    const poll = await createPollPost({ userId: one.userId, profileId: one.id, question: "Which?", options: ["One", "Two"] });
    await publish(one, { kind: "launch", title: "New", body: "Ready.", link: "https://shop.example" });
    const list = async (options: Partial<Parameters<typeof listFeed>[0]>) => (await listFeed({ sort: "latest", limit: 20, ...options })).map((post) => post.id);
    expect(await list({})).toHaveLength(4);
    expect(await list({ kind: "growth" })).toEqual([newer, older]);
    expect(await list({ kind: "growth", limit: 1, offset: 1 })).toEqual([older]);
    expect(await list({ kind: "growth", topic: "Growth" })).toEqual([older]);
    expect(await list({ kind: "poll" })).toEqual([(poll as { id: string }).id]);
    expect((await list({ kind: "growth", sort: "recommended" })).sort()).toEqual([newer, older].sort());
  });

  it("Explore businesses: visible profiles by words, the Network's businesses and the website listings", async () => {
    const free = await business({ businessName: "Oak Cabins", category: "Travel" });
    const hidden = await business({ businessName: "Oak Hidden" });
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, hidden.id));
    await business({ businessName: "Brightframe Studio" });
    const names = async (q: string, type: "all" | "business" | "web") => (await listDirectory({ q, type, limit: 9 })).entries.map((entry) => entry.businessName);
    expect(await names("oak", "all")).toEqual(["Oak Cabins"]);
    expect(await names("oak travel", "web")).toEqual(["Oak Cabins"]);
    expect(await names("", "business")).toEqual([]);
    expect(await names("", "web")).toEqual(["Brightframe Studio", "Oak Cabins"]);
    expect((await listDirectory({ q: "", type: "all", limit: 1 })).entries.length).toBe(1);
    expect(free.name).toBe("Oak Cabins");
  });
});
