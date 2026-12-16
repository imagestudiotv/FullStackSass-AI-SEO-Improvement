import { createElement, type ReactNode } from "react";
import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LOCALES, type Locale } from "@/lib/i18n/config";
import type { CollectionCard } from "@/lib/club/collections";
import type { SearchFound } from "@/lib/club/network-search";
import type { RankedBusiness } from "@/lib/club/rankings";
import type { ClubViewer } from "@/lib/club/viewer";

/**
 * Business Rankings, Search Network and Business Discovery as they are drawn
 * (16 Dec 2026 design): the podium with 0 to 3 businesses, the search's
 * groups, tabs and empty states, and Discovery for a visitor, a member
 * without facts, a member with a match and a collection's owner.
 */

const data = vi.hoisted(() => ({
  viewer: null as unknown,
  ranking: { total: 0, entries: [] as unknown[] },
  asked: [] as unknown[],
  listings: [] as unknown[],
  found: null as unknown,
  pick: null as unknown,
  matches: { facts: true, matches: [] as unknown[] },
  open: [] as unknown[],
  mine: [] as unknown[],
  one: null as unknown,
  connections: {} as Record<string, unknown[]>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  const attributes = (props: object) => Object.fromEntries(Object.entries(props).filter(([name]) => name !== "prefetch" && name !== "scroll"));
  return { default: ({ children, ...props }: { children: ReactNode }) => h("a", attributes(props), children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("./screen-page", () => ({ ScreenFrame: ({ children }: { children: ReactNode }) => children }));
vi.mock("./shell", () => ({ SIGN_UP_HREF: "/sign-up?source=network", signInHref: (here: string) => `/sign-in?next=${encodeURIComponent(here)}` }));
vi.mock("./directory-cards", () => ({
  DirectoryCards: async (props: { entries: { item: { businessName: string } }[]; words: string[] }) => `CARDS:${props.entries.map(({ item }) => item.businessName).join()}:${props.words.join()}`,
}));
vi.mock("./opportunity-cards", () => ({ OpportunityCards: async (props: { posts: { title: string }[]; here: string }) => `OPPORTUNITIES:${props.posts.map((post) => post.title).join()}:${props.here}`, ViewAndRespond: ({ post, label }: { post: { title: string }; label: string }) => `${label} (${post.title})` }));
vi.mock("@/lib/club/opportunities", () => ({ opportunityPosts: async (ids: string[]) => ids.map((id) => ({ id, title: `Card ${id}`, author: { id: "a" } })) }));
vi.mock("@/lib/club/profiles", () => ({ isMissingClubSchema: () => false }));
vi.mock("@/lib/club/viewer", () => ({ loadViewer: async () => data.viewer }));
vi.mock("@/lib/club/saves", () => ({ savedIds: async () => new Set() }));
vi.mock("@/lib/club/rankings", () => ({
  reputationRanking: async (options: unknown) => {
    data.asked.push(options);
    return data.ranking;
  },
  listingsAfterRanking: async ({ limit }: { limit: number }) => ({ total: data.listings.length, entries: data.listings.slice(0, limit) }),
}));
vi.mock("@/lib/club/network-search", () => ({
  searchEverything: async () => {
    if (!data.found) throw new Error("database is away");
    return data.found;
  },
}));
vi.mock("@/lib/club/weekly-picks", () => ({ currentWeeklyPick: async () => data.pick }));
vi.mock("@/lib/club/matching", () => ({ businessMatches: async () => data.matches }));
vi.mock("@/lib/club/business-connections", () => ({ connectionMarks: async () => new Map(), listConnections: async (_id: string, list: string) => data.connections[list] ?? [] }));
vi.mock("@/lib/club/collections", () => ({
  listPublicCollections: async () => ({ total: data.open.length, entries: data.open }),
  listOwnCollections: async () => data.mine,
  listSavedCollections: async () => [],
  getCollection: async () => data.one,
}));
vi.mock("@/lib/club/collection-actions", () => ({}));
vi.mock("@/lib/club/connection-actions", () => ({}));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/actions", () => ({}));

import { DiscoveryPage } from "./discovery-page";
import { RankingsPage } from "./rankings-page";
import { SearchPage } from "./search-page";

const ME = { id: "11111111-1111-4111-8111-111111111111", handle: "my-shop", businessName: "My Shop", logoUrl: null, visibility: "visible" as const, websiteId: "w1", organizationId: "o1" };
const VISITOR: ClubViewer = { signedIn: false, userId: null, profiles: [], acting: null, unread: 0 };
const MEMBER: ClubViewer = { signedIn: true, userId: "u1", profiles: [ME], acting: ME, unread: 0 };

const html = async (page: Promise<ReactNode>) => {
  const { prelude } = await prerender(createElement("div", null, await page));
  return (await new Response(prelude).text()).replace(/<!-- -->/g, "");
};
const ranked = (n: number, points = 1250): RankedBusiness => ({ id: `r${n}`, handle: `shop-${n}`, businessName: `Shop ${n}`, logoUrl: null, category: n === 2 ? null : "Crafts", country: null, points: points - n, upvotes: 0, position: n });
const listing = (n: number, points = 0) => ({ id: `l${n}`, handle: `site-${n}`, businessName: `Site ${n}`, logoUrl: null, category: null, points });
const rank = (count: number, total = count) => (data.ranking = { total, entries: Array.from({ length: count }, (_, i) => ranked(i + 1)) });

beforeEach(() => {
  data.viewer = VISITOR;
  data.asked = [];
  data.listings = [];
  data.pick = null;
  data.matches = { facts: true, matches: [] };
  data.open = [];
  data.mine = [];
  data.one = null;
  data.connections = {};
});

describe("Business Rankings", () => {
  it("draws one step per ranked business, and no podium without any", async () => {
    rank(0);
    const none = await html(RankingsPage({ locale: "en", search: {} }));
    expect(none).toContain("No Network business has earned Reputation yet this month.");
    expect(none).not.toContain("rk-podium");
    for (const [count, classes] of [[1, "rk-podium one"], [2, "rk-podium two"], [3, "rk-podium"]] as const) {
      rank(count);
      const out = await html(RankingsPage({ locale: "en", search: {} }));
      expect(out).toContain(`class="${classes}"`);
      expect(out.match(/class="rk-step"/g)).toHaveLength(count);
      expect(out.includes("The leading members of our business community.")).toBe(count === 3);
    }
  });

  it("shows exact points, the rule, the join button for a visitor and the whole row as the link", async () => {
    rank(4, 40);
    const out = await html(RankingsPage({ locale: "en", search: {} }));
    expect(out).toContain("1,249 Reputation");
    expect(out).not.toContain("+ Reputation");
    expect(out).toContain("The RepGet selection / This month");
    expect(out).toContain("Reputation earned since the 1st of this month. Positions are for Network businesses; website listings follow below.");
    expect(out).toContain("@shop-2");
    expect(out).toContain('href="/network/rankings?limit=50"');
    expect(out).toContain("Join the Network for free");
    data.viewer = MEMBER;
    expect(await html(RankingsPage({ locale: "en", search: {} }))).not.toContain("Join the Network for free");
  });

  it("asks for the period of the tab, and says what Trending is", async () => {
    rank(1);
    const trending = await html(RankingsPage({ locale: "en", search: { tab: "trending", period: "all" } }));
    await html(RankingsPage({ locale: "en", search: { period: "all", limit: "5000" } }));
    expect(data.asked).toEqual([
      { period: "week", limit: 25 },
      { period: "all", limit: 100 },
    ]);
    // Its own two periods, never the calendar month's list.
    expect([...trending.matchAll(/<option[^>]*>([^<]+)/g)].map((match) => match[1])).toEqual(["Last 7 days", "Last 30 days"]);
    expect(trending).toContain("The RepGet selection / Last 7 days");
    rank(25, 60);
    const long = await html(RankingsPage({ locale: "en", search: { tab: "trending", period: "30" } }));
    expect(data.asked.at(-1)).toEqual({ period: "days30", limit: 25 });
    expect(long).toContain("in the last 30 days");
    expect(long).toContain('href="/network/rankings?tab=trending&amp;period=30&amp;limit=50"');
    expect(trending).toContain("the Network businesses that earned the most Reputation in the last 7 days");
  });

  it("lists the website listings after the ranking, also with more points, within the page's limit", async () => {
    rank(2);
    data.listings = [listing(1, 4130), listing(2)];
    const out = await html(RankingsPage({ locale: "en", search: {} }));
    expect(out.indexOf("Site 1")).toBeGreaterThan(out.indexOf('href="/@shop-2"'));
    expect(out.match(/class="rk-row rk-website"/g)).toHaveLength(2);
    expect(out.match(/<strong aria-hidden="true">—<\/strong>/g)).toHaveLength(2);
    expect(out).toContain("4,130 Reputation");
    expect(out.match(/class="rk-step"/g)).toHaveLength(2);
    expect(out.match(/View listing/g)).toHaveLength(2);
    expect(out.match(/View profile/g)).toHaveLength(2);
    expect(out).not.toContain("Show more");
    data.listings = Array.from({ length: 40 }, (_, n) => listing(n));
    const more = await html(RankingsPage({ locale: "en", search: {} }));
    expect(more.match(/rk-website/g)).toHaveLength(23);
    expect(more).toContain('href="/network/rankings?limit=50"');
    // Nobody earned anything yet: the reason first, then the listings under their own name.
    rank(0);
    const none = await html(RankingsPage({ locale: "en", search: {} }));
    expect(none).toContain("No Network business has earned Reputation yet this month.");
    expect(none).toContain('<h3 id="rk-list-title">Website listings</h3>');
  });
});

const author = { id: "a", handle: "brightframe", businessName: "Brightframe Studio", logoUrl: null };
const found = (over: Partial<SearchFound> = {}): SearchFound => ({
  counts: { all: 0, businesses: 0, posts: 0, opportunities: 0, growth: 0, polls: 0, services: 0 },
  total: 0,
  businesses: [],
  posts: [],
  opportunities: [],
  growth: [],
  polls: [],
  services: [],
  options: { countries: ["Italy"], industries: [], authors: [] },
  ...over,
});
const result = { id: "p1", body: "Nice <script>", createdAt: new Date(), author, category: null, location: null };

describe("Search Network", () => {
  it("groups the results, marks the words and links View all past two", async () => {
    data.found = found({
      counts: { all: 5, businesses: 0, posts: 3, opportunities: 1, growth: 0, polls: 0, services: 1 },
      total: 5,
      posts: [{ ...result, kind: "intro", title: "Lantern makers" }],
      opportunities: [{ ...result, id: "p2", kind: "opportunity", title: "Lantern partner", category: "partnerships", location: "Turin" }],
      services: [{ id: "s1", title: "Lantern No. 5", description: "Hand made", icon: "box" as never, author, category: null }],
    });
    const out = await html(SearchPage({ locale: "en", search: { q: "lantern" } }));
    expect(out).toContain('<mark class="ns-match">Lantern</mark> makers');
    expect(out).toContain("<strong>5 results</strong> for “lantern”");
    expect(out).toMatch(/href="\/network\/search\?q=lantern&amp;type=posts"[^>]*aria-label="View all: Posts"/);
    expect(out).not.toContain("View all: Opportunities");
    expect(out).toContain("View &amp; respond (Card p2)");
    expect(out).toContain('aria-label="Save opportunity"');
    expect(out).toContain('href="/@brightframe?tab=services"');
    expect(out).toContain("Business introduction");
    expect(out).toContain("Nice &lt;script&gt;");
    expect(out).toContain("matches: 3");
    // The suggestions are for an empty field on All.
    expect(out).not.toContain("Try searching");
  });

  it("offers suggestions before a search, the tab's filters, and a way out of an empty search", async () => {
    data.found = found({ counts: { ...found().counts, all: 40, posts: 40 }, total: 40 });
    const start = await html(SearchPage({ locale: "en", search: {} }));
    expect(start).toContain("<strong>Explore the Network</strong> · 40 items available");
    expect(start).toContain("Try searching");
    expect(start).not.toContain("matches:");
    data.found = found();
    const empty = await html(SearchPage({ locale: "en", search: { q: "zzz", type: "businesses", country: "Italy" } }));
    expect(empty).toContain("No matching results");
    expect(empty).toContain("remove your filters");
    for (const label of ["Country", "Industry", "Business intention"]) expect(empty).toContain(`aria-label="${label}"`);
  });

  it("shows Explore's cards on the Businesses tab, with the words to mark", async () => {
    data.found = found({ counts: { ...found().counts, all: 2, businesses: 2 }, total: 2, businesses: [{ businessName: "Lantern House" }, { businessName: "Lantern Co" }] as SearchFound["businesses"] });
    const out = await html(SearchPage({ locale: "en", search: { q: "Lantérn", type: "businesses" } }));
    expect(out).toContain("CARDS:Lantern House,Lantern Co:lantern");
    expect(out).not.toContain("ns-row");
  });

  it("shows the opportunity cards on the Opportunities tab", async () => {
    data.found = found({ counts: { ...found().counts, all: 1, opportunities: 1 }, total: 1, opportunities: [{ ...result, id: "p2", kind: "opportunity", title: "Lantern partner", category: "partnerships", location: null }] });
    const out = await html(SearchPage({ locale: "en", search: { q: "lantern", type: "opportunities" } }));
    expect(out).toContain("OPPORTUNITIES:Card p2:/network/search?q=lantern&amp;type=opportunities");
    expect(out).not.toContain("ns-row");
  });

  it("keeps the panel and says so when the search fails", async () => {
    data.found = null;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await html(SearchPage({ locale: "en", search: { q: "lantern" } }));
    expect(out).toContain("Search is not available right now");
    expect(out).toContain('value="lantern"');
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

const other = { id: "22222222-2222-4222-8222-222222222222", handle: "hotel-nord", businessName: "Hotel Nord", logoUrl: null, category: "Hotel" };
const collection = (over: Partial<CollectionCard> = {}): CollectionCard => ({
  id: "33333333-3333-4333-8333-333333333333",
  name: "Good makers",
  description: "People we like",
  visibility: "public",
  createdAt: new Date(),
  owner: { ...author },
  businesses: [other],
  ...over,
});

describe("Business Discovery", () => {
  it("gives a visitor the week's business, the join prompt and the collections", async () => {
    data.open = [collection()];
    const out = await html(DiscoveryPage({ locale: "en", search: {} }));
    expect(out).toContain("This week&#x27;s business has not been chosen yet.");
    expect(out).toContain("Join with your business and see which members complement what you do");
    expect(out).toContain("/sign-in?next=%2Fnetwork%2Fdiscovery");
    expect(out).toContain("Explore collection");
    expect(out).toContain('aria-label="Save collection Good makers"');
    data.pick = { week: "2026-12-14", note: "A quiet place to work.", business: other };
    const chosen = await html(DiscoveryPage({ locale: "en", search: {} }));
    expect(chosen).toContain("A quiet place to work.");
    expect(chosen).toContain('href="/@hotel-nord"');
  });

  it("tells a member why they match, and what is missing when nothing can be compared", async () => {
    data.viewer = MEMBER;
    data.matches = {
      facts: true,
      matches: [
        { ...other, description: null, reasons: [{ kind: "fields", mine: "Photography", theirs: "Hotel" }, { kind: "open", keys: ["partnerships", "networking"] }, { kind: "language", language: "it" }] },
        { ...other, id: "x", reasons: [] },
      ],
    };
    const out = await html(DiscoveryPage({ locale: "en", search: { tab: "match" } }));
    expect(out).toContain("You work in Photography and they work in Hotel");
    expect(out).toContain("You are both open to: Partnerships and General networking.");
    expect(out).toContain("Your websites are both in Italian.");
    expect(out).toContain('href="/network/discovery?tab=match&amp;match=1"');
    expect(out).toContain("Connect");
    data.matches = { facts: false, matches: [] };
    expect(await html(DiscoveryPage({ locale: "en", search: { tab: "match" } }))).toContain(`/network/profile?id=${ME.id}`);
    data.viewer = { ...MEMBER, profiles: [], acting: null };
    expect(await html(DiscoveryPage({ locale: "en", search: { tab: "match" } }))).toContain('href="/websites/new"');
  });

  it("gives a collection's owner its controls, others Save and Report, and a private one nobody", async () => {
    data.viewer = MEMBER;
    data.one = collection({ owner: { ...ME } });
    const own = await html(DiscoveryPage({ locale: "en", search: { collection: collection().id } }));
    for (const label of ["Add a business", "Edit", "Delete", "Remove Hotel Nord from this collection"]) expect(own).toContain(label);
    expect(own).not.toContain("Report");
    data.one = collection();
    const theirs = await html(DiscoveryPage({ locale: "en", search: { collection: collection().id } }));
    expect(theirs).toContain("Report");
    expect(theirs).not.toContain("Remove Hotel Nord");
    data.one = null;
    for (const id of [collection().id, "not-an-id"]) expect(await html(DiscoveryPage({ locale: "en", search: { collection: id } }))).toContain("This collection is not available");
  });

  it("lists requests received and sent, and connections", async () => {
    data.viewer = MEMBER;
    const empty = await html(DiscoveryPage({ locale: "en", search: { tab: "connections" } }));
    expect(empty).toContain("No connection requests yet.");
    expect(empty).toContain("Discover matches");
    const row = { ...other, connectionId: "c1", description: null, since: new Date() };
    data.connections = { received: [row], connected: [{ ...row, connectionId: "c2" }] };
    const out = await html(DiscoveryPage({ locale: "en", search: { tab: "connections" } }));
    for (const label of ["Waiting for your answer", "Accept", "Decline", "Connected"]) expect(out).toContain(label);
    expect(out).not.toContain("Requests you sent");
  });
});

describe("every language", () => {
  it.each(LOCALES)("draws the three screens in %s without a placeholder left", async (locale: Locale) => {
    rank(3);
    data.found = found({ counts: { ...found().counts, all: 1, growth: 1 }, total: 1, growth: [{ ...result, kind: "growth", title: "Up" }] });
    data.viewer = MEMBER;
    data.matches = { facts: true, matches: [{ ...other, description: null, reasons: [{ kind: "open", keys: ["affiliates"] }, { kind: "country", country: "Italy" }] }] };
    data.open = [collection()];
    const pages = [RankingsPage({ locale, search: {} }), SearchPage({ locale, search: { q: "up" } }), DiscoveryPage({ locale, search: {} })];
    for (const page of pages) expect(await html(page)).not.toMatch(/\{(points|count|query|name|mine|theirs|list|country|language|group)\}|undefined/);
  });
});
