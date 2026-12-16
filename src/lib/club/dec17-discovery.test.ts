import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubCollections, clubConnections, clubMemberships, clubOpportunities, clubPolls, clubPosts, clubProfiles, clubPurchases, clubReports, clubRpEvents, clubSaves, clubShowcaseItems, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Search Network, Business Match, Collections and "Trending" (16 Dec 2026
 * ticket) on the migrations' own database: what is found, what never shows,
 * and who may change what.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { requestConnection, respondConnection } from "./business-connections";
import { COLLECTIONS_PER_DAY } from "./collection-rules";
import {
  addToCollection,
  createCollection,
  deleteCollection,
  getCollection,
  listOwnCollections,
  listPublicCollections,
  listReportedCollections,
  listSavedCollections,
  removeFromCollection,
  reportCollection,
  setCollectionRemoved,
  toggleCollectionSave,
  updateCollection,
} from "./collections";
import { businessMatches } from "./matching";
import { searchEverything, type SearchLabels } from "./network-search";
import { readSearch, type SearchParams } from "./network-search-rules";
import { OPEN_TO_KEYS, OPPORTUNITY_CATEGORIES } from "./post-kinds";
import { profileMedia } from "./profile-data";
import { addProfileOpenTo, ensureClubProfileForWebsite, updateClubProfile } from "./profiles";
import { listingsAfterRanking, reputationRanking, rollingStartDay } from "./rankings";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);
const NOW = new Date("2026-12-16T10:00:00Z");

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  await test.db.delete(clubReports);
  await test.db.delete(clubSaves);
  await test.db.delete(clubConnections);
  await test.db.delete(clubPurchases);
  await test.db.delete(clubProfiles);
});

type Facts = { name?: string; category?: string | null; description?: string; country?: string | null; openTo?: string[]; language?: string };

async function business(facts: Facts = {}) {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things.", industry: "Crafts", country: "Italy", status: "ready", ...(facts.language ? { language: facts.language } : {}) })
    .returning({ id: websites.id });
  const profile = await ensureClubProfileForWebsite(site.id, "sync");
  const name = facts.name ?? `Maker ${tag()}`;
  const [row] = await test.db
    .update(clubProfiles)
    .set({ businessName: name, category: facts.category === undefined ? "Crafts" : facts.category, description: facts.description ?? "Plain text.", country: facts.country === undefined ? "Italy" : facts.country, openTo: facts.openTo ?? null })
    .where(eq(clubProfiles.id, profile!.id))
    .returning({ handle: clubProfiles.handle });
  return { userId, id: profile!.id, handle: row.handle, name };
}
type Business = Awaited<ReturnType<typeof business>>;
const hide = (one: Business) => test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, one.id));
/** Nobody is left in its workspace: listing.ts no longer lists it. */
const unlist = (one: Business) => test.db.delete(member).where(eq(member.userId, one.userId));

async function post(one: Business, values: Partial<typeof clubPosts.$inferInsert> & { body: string }) {
  const [row] = await test.db
    .insert(clubPosts)
    .values({ profileId: one.id, userId: one.userId, ...values })
    .returning({ id: clubPosts.id });
  return row.id;
}
async function opportunity(one: Business, title: string, category: string, status = "open") {
  const id = await post(one, { kind: "opportunity", title, body: "Details of the request." });
  await test.db.insert(clubOpportunities).values({ postId: id, category, status });
  return id;
}

const LABELS: SearchLabels = {
  kinds: { growth: "Growth story", poll: "Poll" },
  categories: Object.fromEntries(OPPORTUNITY_CATEGORIES.map((key) => [key, key.replace("_", " ")])) as SearchLabels["categories"],
  intents: Object.fromEntries(OPEN_TO_KEYS.map((key) => [key, key.replace("_", " ")])) as SearchLabels["intents"],
};
const find = (params: SearchParams) => searchEverything(readSearch(params), LABELS);

describe("Search Network", () => {
  it("finds businesses, posts, opportunities, stories, polls and shown products, each in its tab", async () => {
    const studio = await business({ name: "Brightframe Studio", description: "Fotografía de producto" });
    await post(studio, { body: "Lantern workshop\nCome and see." });
    await opportunity(studio, "Lantern maker wanted", "partnerships");
    await post(studio, { kind: "growth", title: "Lantern sales doubled", body: "How it went." });
    const poll = await post(studio, { kind: "poll", body: "Which one?" });
    await test.db.insert(clubPolls).values({ postId: poll, options: ["Lantern", "Candle"] });
    await test.db.insert(clubShowcaseItems).values({ profileId: studio.id, position: 1, title: "Lantern No. 5", description: "Hand made" });

    // The showcase shows on the profile only once it was bought, so the search follows.
    expect((await find({ q: "lantern" })).counts).toMatchObject({ businesses: 0, services: 0 });
    await test.db.insert(clubPurchases).values({ profileId: studio.id, product: "showcase", provider: "stripe", status: "paid" });
    const all = await find({ q: "LANTERN" });
    expect(all.counts).toEqual({ all: 6, businesses: 1, posts: 1, opportunities: 1, growth: 1, polls: 1, services: 1 });
    expect(all.posts[0]).toMatchObject({ title: "Lantern workshop", body: "Come and see." });
    expect(all.services[0]).toMatchObject({ title: "Lantern No. 5", author: { handle: studio.handle } });

    // Accents do not matter, every word must be there, and the page's own words find their kind.
    expect((await find({ q: "fotografia" })).businesses.map((one) => one.handle)).toEqual([studio.handle]);
    expect((await find({ q: "lantern nowhere" })).counts.all).toBe(0);
    expect((await find({ q: "partnerships", type: "opportunities" })).total).toBe(1);
    expect((await find({ q: "growth" })).counts.growth).toBe(1);
    // Never as a pattern or as SQL.
    expect((await find({ q: "%" })).counts).toEqual((await find({})).counts);
    expect((await find({ q: "l'antern \\" })).counts.all).toBe(0);
  });

  it("never shows hidden or unlisted businesses, removed or deleted posts, or closed opportunities", async () => {
    const [open, hidden, left] = [await business({ name: "Shop Open" }), await business({ name: "Shop Hidden" }), await business({ name: "Shop Left" })];
    for (const one of [open, hidden, left]) await post(one, { body: "Harbour news" });
    await post(open, { body: "Harbour removed", removedAt: NOW });
    await post(open, { body: "Harbour deleted", deletedAt: NOW });
    await opportunity(open, "Harbour job", "hiring", "closed");
    await hide(hidden);
    await unlist(left);
    expect((await find({ q: "harbour" })).counts.all).toBe(1);
    expect((await find({ q: "shop", type: "businesses" })).businesses.map((one) => one.businessName)).toEqual(["Shop Open"]);
    expect((await find({ type: "posts" })).options.authors.map((author) => author.name)).toEqual(["Shop Open"]);
  });

  it("filters a tab, counts again, and shows two of each kind on All", async () => {
    const [a, b, c] = [
      await business({ name: "Alder", country: "Italy", category: "Design", openTo: ["partnerships"] }),
      await business({ name: "Birch", country: "Spain", category: "Design" }),
      await business({ name: "Cedar", country: "Spain", category: "Hotel" }),
    ];
    expect((await find({})).businesses).toHaveLength(2);
    expect((await find({})).counts.businesses).toBe(3);
    const spain = await find({ type: "businesses", country: "Spain" });
    expect([spain.total, spain.counts.businesses]).toEqual([2, 3]);
    expect(spain.options).toMatchObject({ countries: ["Italy", "Spain"], industries: ["Design", "Hotel"] });
    expect((await find({ type: "businesses", intent: "partnerships" })).businesses.map((one) => one.handle)).toEqual([a.handle]);
    expect((await find({ type: "businesses", intent: "made up" })).total).toBe(3);

    await post(b, { body: "Hello" });
    await post(c, { kind: "intro", title: "Meet Cedar", body: "Hello" });
    expect((await find({ type: "posts", format: "intro" })).posts.map((one) => one.title)).toEqual(["Meet Cedar"]);
    expect((await find({ type: "posts", author: b.handle })).total).toBe(1);
  });
});

const pro = (one: Business) => test.db.insert(clubMemberships).values({ profileId: one.id, product: "pro", provider: "stripe", status: "active", interval: "month" });

describe("Trending", () => {
  it("ranks what was earned in the last 7 days, today included", async () => {
    const [a, b, c] = [await business(), await business(), await business()];
    for (const one of [a, b, c]) await pro(one);
    const points = (one: Business, amount: number, day: string) => test.db.insert(clubRpEvents).values({ profileId: one.id, amount, day, eventKey: randomUUID(), kind: "vote", reason: "post_upvote" });
    await points(a, 10, "2026-12-16");
    await points(b, 20, "2026-12-10");
    await points(c, 500, "2026-12-09");
    expect(rollingStartDay(NOW, 7)).toBe("2026-12-10");
    expect(rollingStartDay(NOW, 30)).toBe("2026-11-17");
    expect(rollingStartDay(new Date("2027-01-02T00:00:00Z"), 7)).toBe("2026-12-27");
    const { total, entries } = await reputationRanking({ period: "week", limit: 10, now: NOW });
    expect([total, entries.map((one) => [one.id, one.points, one.position])]).toEqual([2, [[b.id, 20, 1], [a.id, 10, 2]]]);
    await points(a, 900, "2026-11-17");
    await points(b, 900, "2026-11-16");
    const month = await reputationRanking({ period: "days30", limit: 10, now: NOW });
    expect(month.entries.map((one) => [one.id, one.points])).toEqual([[a.id, 910], [c.id, 500], [b.id, 20]]);
  });

  it("ranks Network businesses only; the website listings follow by their points, whatever they earned", async () => {
    const [ranked, idle, earlier, zeta, alder, top, hidden] = [await business(), await business(), await business({ name: "Earlier" }), await business({ name: "Zeta" }), await business({ name: "alder" }), await business({ name: "Top" }), await business()];
    const points = (one: Business, amount: number, day: string) => test.db.insert(clubRpEvents).values({ profileId: one.id, amount, day, eventKey: randomUUID(), kind: "vote", reason: "post_upvote" });
    for (const one of [ranked, idle]) await pro(one);
    await points(ranked, 5, "2026-12-16");
    await points(top, 900, "2026-12-16");
    await points(hidden, 950, "2026-12-16");
    await points(earlier, 40, "2026-01-05");
    await hide(hidden);
    const listed = async (period: "week" | "all", limit = 10) => {
      const { total, entries } = await listingsAfterRanking({ period, limit, now: NOW });
      return [total, entries.map((one) => [one.id, one.points])];
    };
    expect(await listed("week")).toEqual([4, [[top.id, 900], [alder.id, 0], [earlier.id, 0], [zeta.id, 0]]]);
    expect(await listed("all")).toEqual([4, [[top.id, 900], [earlier.id, 40], [alder.id, 0], [zeta.id, 0]]]);
    expect(await listed("all", 0)).toEqual([4, []]);
    const { total, entries } = await reputationRanking({ period: "all", limit: 10, now: NOW });
    expect([total, entries.map((one) => [one.id, one.position])]).toEqual([1, [[ranked.id, 1]]]);
  });
});

describe("Business Match", () => {
  it("suggests visible businesses that fit, strongest first, with the reasons", async () => {
    const me = await business({ category: "Photography", openTo: ["partnerships"], language: "Italian" });
    const near = await business({ name: "Near", category: "Marketing agency", openTo: ["partnerships"], language: "it" });
    const far = await business({ name: "Far", category: "Marketing agency", country: "Spain", language: "es" });
    await business({ name: "Same field", category: "Photographer" });
    const gone = await business({ name: "Gone", category: "Marketing agency" });
    await hide(gone);
    const left = await business({ name: "Left", category: "Marketing agency" });
    await unlist(left);
    const own = await business({ name: "Own", category: "Marketing agency" });
    const { facts, matches } = await businessMatches({ profileId: me.id, ownIds: [me.id, own.id], now: NOW });
    expect(facts).toBe(true);
    expect(matches.map((one) => one.businessName)).toEqual(["Near", "Far"]);
    expect(matches[0].reasons.map((reason) => reason.kind)).toEqual(["fields", "open", "country", "language"]);
    expect(matches[1].reasons.map((reason) => reason.kind)).toEqual(["fields"]);

    // Asked today: it stays while the page is open; asked before, or connected: gone.
    const ask = (to: Business, now: Date) => requestConnection({ userId: me.userId, fromProfileId: me.id, toProfileId: to.id, now });
    const asked = await ask(near, NOW);
    await ask(far, new Date("2026-12-15T10:00:00Z"));
    const names = async () => (await businessMatches({ profileId: me.id, ownIds: [me.id, own.id], now: NOW })).matches.map((one) => one.businessName);
    expect(await names()).toEqual(["Near"]);
    await respondConnection({ userId: near.userId, connectionId: (asked as { mark: { id: string } }).mark.id, accept: true });
    expect(await names()).toEqual([]);
  });

  it("says when the profile gives nothing to compare", async () => {
    const blank = await business({ category: null });
    expect(await businessMatches({ profileId: blank.id, ownIds: [blank.id] })).toEqual({ facts: false, matches: [] });
  });
});

describe("what a business is open to", () => {
  const edit = (one: Business, category: string) => ({ businessName: one.name, handle: one.handle, description: "Plain text.", about: "", websiteUrl: "", category, country: "Italy" });

  it("is written by Edit profile, and found by the search's intention and by Business Match", async () => {
    const [me, other] = [await business({ name: "Alder", category: "Crafts" }), await business({ name: "Birch", category: "Crafts" })];
    const intent = async () => (await find({ type: "businesses", intent: "collaborations" })).businesses.map((one) => one.businessName);
    expect(await intent()).toEqual([]);
    for (const one of [me, other]) expect(await updateClubProfile(one.id, { ...edit(one, "Crafts"), openTo: ["collaborations", "made up", "collaborations"] })).toMatchObject({ ok: true });
    expect((await profileMedia(me.id)).openTo).toEqual(["collaborations"]);
    expect((await intent()).sort()).toEqual(["Alder", "Birch"]);
    expect((await businessMatches({ profileId: me.id, ownIds: [me.id], now: NOW })).matches[0]?.reasons).toContainEqual({ kind: "open", keys: ["collaborations"] });

    // A form without the field leaves it as it is; nothing ticked empties it.
    await updateClubProfile(me.id, edit(me, "Crafts"));
    expect((await profileMedia(me.id)).openTo).toEqual(["collaborations"]);
    await updateClubProfile(me.id, { ...edit(me, "Crafts"), openTo: [] });
    expect((await profileMedia(me.id)).openTo).toEqual([]);
  });

  it("gains what an introduction says, and keeps the rest", async () => {
    const one = await business({ openTo: ["partnerships"] });
    await addProfileOpenTo(one.id, ["new_clients"]);
    expect((await profileMedia(one.id)).openTo).toEqual(["new_clients", "partnerships"]);
    for (const nothing of [[], null, ["made up"], "partnerships"]) await addProfileOpenTo(one.id, nothing);
    expect((await profileMedia(one.id)).openTo).toEqual(["new_clients", "partnerships"]);
  });
});

describe("Business Collections", () => {
  const make = (one: Business, business: Business, extra: Partial<{ name: string; visibility: string; now: Date }> = {}) =>
    createCollection({ userId: one.userId, profileId: one.id, name: "Good makers", description: "People we like", visibility: "public", handle: business.handle, ...extra });
  const idOf = (result: Awaited<ReturnType<typeof make>>) => (result as { id: string }).id;

  it("are created, changed and deleted by their owner only", async () => {
    const [owner, other, third] = [await business(), await business(), await business()];
    const id = idOf(await make(owner, other));
    expect((await listPublicCollections({ limit: 10 })).entries).toMatchObject([{ id, name: "Good makers", owner: { handle: owner.handle }, businesses: [{ handle: other.handle }] }]);
    expect((await listPublicCollections({ limit: 10, withoutProfileIds: [owner.id] })).total).toBe(0);

    // A stranger can do nothing to it, nor create one in another's name.
    const gone = { ok: false, error: "not_found" };
    expect(await updateCollection({ userId: other.userId, collectionId: id, name: "Mine", description: "Mine", visibility: "public" })).toEqual(gone);
    expect(await addToCollection({ userId: other.userId, collectionId: id, handle: third.handle })).toEqual(gone);
    expect(await removeFromCollection({ userId: other.userId, collectionId: id, profileId: other.id })).toEqual(gone);
    expect(await deleteCollection({ userId: other.userId, collectionId: id })).toEqual(gone);
    expect(await createCollection({ userId: other.userId, profileId: owner.id, name: "x", description: "x", visibility: "public", handle: third.handle })).toEqual({ ok: false, error: "no_profile" });

    expect(await addToCollection({ userId: owner.userId, collectionId: id, handle: `@${third.handle}` })).toEqual({ ok: true });
    expect(await addToCollection({ userId: owner.userId, collectionId: id, handle: third.handle })).toEqual({ ok: false, error: "already" });
    expect(await removeFromCollection({ userId: owner.userId, collectionId: id, profileId: other.id })).toEqual({ ok: true });
    expect(await updateCollection({ userId: owner.userId, collectionId: id, name: "New name", description: "New", visibility: "private" })).toEqual({ ok: true });
    // Private now: only its owner's pages show it.
    expect((await listPublicCollections({ limit: 10 })).total).toBe(0);
    expect(await getCollection(id, [])).toBeNull();
    expect(await getCollection(id, [other.id])).toBeNull();
    expect(await getCollection(id, [owner.id])).toMatchObject({ name: "New name", visibility: "private", businesses: [{ handle: third.handle }] });
    expect(await deleteCollection({ userId: owner.userId, collectionId: id })).toEqual({ ok: true });
    expect(await listOwnCollections(owner.id)).toEqual([]);
    expect(await getCollection(id, [owner.id])).toBeNull();
  });

  it("hold only visible businesses, and stop at the day's number", async () => {
    const [owner, other] = [await business(), await business()];
    const id = idOf(await make(owner, other, { now: NOW }));
    await hide(other);
    // Its only business is hidden: nothing to show anyone else.
    expect((await listPublicCollections({ limit: 10 })).total).toBe(0);
    expect(await getCollection(id, [])).toBeNull();
    expect((await getCollection(id, [owner.id]))?.businesses).toEqual([]);
    expect(await make(owner, other, { now: NOW })).toEqual({ ok: false, error: "business" });
    const third = await business();
    for (let i = 1; i < COLLECTIONS_PER_DAY; i += 1) expect(await make(owner, third, { now: NOW })).toMatchObject({ ok: true });
    // Deleting one does not give the day a place back.
    await deleteCollection({ userId: owner.userId, collectionId: id });
    expect(await make(owner, third, { now: NOW })).toEqual({ ok: false, error: "rate" });
  });

  it("are saved and reported by others, and removed by an administrator", async () => {
    const [owner, other] = [await business(), await business()];
    const id = idOf(await make(owner, other));
    const hiddenId = idOf(await make(owner, other, { name: "Secret", visibility: "private" }));
    expect(await toggleCollectionSave(other.userId, id)).toEqual({ ok: true, on: true });
    expect(await toggleCollectionSave(other.userId, hiddenId)).toEqual({ ok: false, error: "not_found" });
    expect((await listSavedCollections(other.userId)).map((one) => one.id)).toEqual([id]);

    const report = (userId: string, collectionId = id) => reportCollection({ userId, collectionId, reason: "spam", context: " Why " });
    expect(await report(owner.userId)).toEqual({ ok: false, error: "own" });
    expect(await report(other.userId, hiddenId)).toEqual({ ok: false, error: "not_found" });
    expect(await report(other.userId)).toEqual({ ok: true, state: "reported" });
    expect(await report(other.userId)).toEqual({ ok: true, state: "already" });
    expect(await listReportedCollections()).toMatchObject([{ id, reportCount: 1, reports: [{ reason: "spam", context: "Why" }] }]);

    expect(await setCollectionRemoved(id, true, "admin@mail.test")).toBe(true);
    expect((await listPublicCollections({ limit: 10 })).total).toBe(0);
    expect(await listSavedCollections(other.userId)).toEqual([]);
    // Gone for its owner too, who cannot bring it back by editing.
    expect(await getCollection(id, [owner.id])).toBeNull();
    expect(await updateCollection({ userId: owner.userId, collectionId: id, name: "Back", description: "Back", visibility: "public" })).toEqual({ ok: false, error: "not_found" });
    expect(await setCollectionRemoved(id, false, "admin@mail.test")).toBe(true);
    expect((await listPublicCollections({ limit: 10 })).total).toBe(1);
    expect(await test.db.select({ id: clubCollections.id }).from(clubCollections)).toHaveLength(2);
  });
});
