import { cloneElement, createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { emptyFields, editStart, newStart } from "@/lib/club/compose-fields";
import type { PostExtras } from "@/lib/club/engage-data";
import type { FeedPost } from "@/lib/club/feed";
import type { ClubCard } from "@/lib/club/profiles";
import type { ClubViewer } from "@/lib/club/viewer";
import { LOCALES } from "@/lib/i18n/config";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";
import { DEC17_OPPORTUNITIES_COPY } from "@/lib/i18n/dec17-network-opportunities";

/**
 * Part 3 of the Network redesign (16 Dec 2026 ticket) as each reader sees
 * it: the feed's five buttons and what each shows, Business Opportunities
 * with its categories, search, lists and empty states, the cards of the new
 * kinds, and the post window's nine formats.
 */

const data = vi.hoisted(() => ({
  viewer: null as unknown,
  posts: [] as unknown[],
  asked: [] as Record<string, unknown>[],
  found: { total: 0, posts: [] as unknown[], matched: false },
  used: [] as string[],
  businesses: [] as unknown[],
  searched: [] as Record<string, unknown>[],
  ad: null as unknown,
  polls: new Map<string, unknown>(),
  sponsored: 0,
}));

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, scroll: _s, prefetch: _p, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ src, alt }: { src: string; alt: string }) => h("img", { src, alt }) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => "/network", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/club/actions", () => ({}));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/thread-actions", () => ({}));
vi.mock("@/lib/club/feed-actions", () => ({}));
vi.mock("@/lib/club/opportunity-actions", () => ({}));
vi.mock("@/lib/club/connection-actions", () => ({}));
vi.mock("@/lib/club/profile-actions", () => ({}));
vi.mock("@/lib/club/pay-actions", () => ({}));
vi.mock("./feed-load", () => ({}));
vi.mock("@/lib/club/engage-data", () => ({
  postExtras: async (): Promise<PostExtras> => ({ comments: new Map(), polls: data.polls as PostExtras["polls"], rp: new Map(), saved: new Set(), views: new Map() }),
  loadEngageSummary: async () => null,
}));
vi.mock("@/lib/club/viewer", () => ({
  loadViewer: async () => data.viewer,
  viewerMarks: async (viewer: ClubViewer) => ({ upvotedPosts: new Set(), upvotedProfiles: new Set(), following: new Set(), own: new Set(viewer.acting ? [viewer.acting.id] : []), manage: new Set(viewer.profiles.map((p) => p.id)) }),
}));
vi.mock("@/lib/club/feed", () => ({
  listFeed: async (options: Record<string, unknown>) => {
    data.asked.push(options);
    return data.posts;
  },
  trendingTopics: async () => [],
}));
vi.mock("@/lib/club/opportunities", () => ({
  OPPORTUNITIES_PAGE: 10,
  OPPORTUNITIES_MAX: 200,
  listOpportunities: async (query: Record<string, unknown>) => {
    data.asked.push(query);
    return data.found;
  },
  openCategories: async () => data.used,
}));
vi.mock("@/lib/club/promotions", () => ({
  sponsoredPosts: async () => {
    data.sponsored++;
    return [];
  },
}));
vi.mock("@/lib/club/businesses", () => ({ businessesYouMightLike: async () => [], carouselBusinesses: async () => [] }));
vi.mock("@/lib/club/rail-data", () => ({ safeMemberRail: async () => null }));
vi.mock("@/lib/club/rankings", () => ({ NO_SIDE_BOXES: { discover: [], top: [] }, loadSideBoxes: async () => ({ discover: [], top: [] }) }));
vi.mock("@/lib/club/profiles", () => ({
  isMissingClubSchema: () => false,
  miniRanking: async () => [],
  listDirectory: async (query: Record<string, unknown>) => {
    data.searched.push(query);
    return { total: data.businesses.length, entries: data.businesses };
  },
}));
vi.mock("@/lib/admin/growth-club", () => ({}));
vi.mock("@/lib/club/dofollow", () => ({ forceNofollowEnabled: async () => false }));
vi.mock("@/lib/club/profile-data", () => ({ profileTotals: async () => new Map() }));
vi.mock("@/lib/club/feedback", () => ({ feedbackCounts: async () => new Map() }));
vi.mock("@/lib/club/saves", () => ({ savedIds: async () => new Set() }));
vi.mock("@/lib/club/pro", () => ({}));
vi.mock("./pay/sponsored", () => ({
  networkAdFor: async () => data.ad,
  withSponsoredProfiles: async (items: unknown[]) => items.map((item) => ({ item, label: null })),
  SponsoredChip: () => null,
}));

import { ComposeModal, type ComposeAuthor } from "./compose-modal";
import { FeedPage } from "./feed-page";
import { OpportunitiesPage } from "./opportunities-page";

const VISITOR: ClubViewer = { signedIn: false, userId: null, profiles: [], acting: null, unread: 0 };
const OWNED = { id: "11111111-1111-4111-8111-111111111111", handle: "my-shop", businessName: "My Shop", logoUrl: null, visibility: "visible" as const, websiteId: "w1", organizationId: "o1" };
const MEMBER: ClubViewer = { signedIn: true, userId: "u1", profiles: [OWNED], acting: OWNED, unread: 0 };

const post = (n: number, extra: Partial<FeedPost> = {}): FeedPost => ({
  id: `20000000-0000-4000-8000-00000000000${n}`,
  body: `Post number ${n}`,
  linkUrl: null,
  createdAt: new Date(Date.now() - n * 60 * 60 * 1000),
  upvotes: n,
  author: { id: `00000000-0000-4000-8000-00000000000${n}`, handle: `biz-${n}`, businessName: `Business ${n}`, logoUrl: null, team: false },
  ...extra,
});
const opportunity = (n: number, extra: Partial<FeedPost> = {}): FeedPost =>
  post(n, { kind: "opportunity", title: `Opportunity ${n}`, opportunity: { category: "affiliates", location: "Worldwide", theme: "affiliate", status: "open" }, ...extra });

/** The page with its async parts awaited, as the server sends it. */
async function awaited(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return (await Promise.all(node.map(awaited))).map((item, index) => (isValidElement(item) && item.key === null ? cloneElement(item, { key: index }) : item));
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<Record<string, unknown> & { children?: ReactNode }>;
  if (typeof element.type === "function" && element.type.constructor.name === "AsyncFunction") {
    return awaited(await (element.type as unknown as (props: unknown) => Promise<ReactNode>)(element.props));
  }
  const { children } = element.props;
  if (children === undefined || typeof children === "function") return element;
  const resolved = await awaited(children);
  return Array.isArray(resolved) ? cloneElement(element, {}, ...resolved) : cloneElement(element, {}, resolved);
}
const render = async (element: Promise<ReactElement>) => renderToStaticMarkup(await awaited(await element));
const escaped = (text: string) => text.replaceAll("'", "&#x27;");
const count = (html: string, text: string) => html.split(escaped(text)).length - 1;

beforeEach(() => {
  Object.assign(data, { viewer: VISITOR, posts: [], asked: [], found: { total: 0, posts: [], matched: false }, used: [], businesses: [], searched: [], ad: null, polls: new Map(), sponsored: 0 });
});

describe("the feed's buttons", () => {
  it("are links that keep the sort and the topic, the chosen one marked", async () => {
    data.posts = [post(1)];
    const html = await render(FeedPage({ locale: "en", search: { filter: "growth", sort: "latest", topic: "Growth" } }));
    expect(html).toContain("Community feed</h2>");
    expect(html).toContain('href="/network?sort=latest&amp;topic=Growth&amp;filter=growth" class="n17-filter" aria-current="true"');
    expect(html).toContain('href="/network?sort=latest&amp;topic=Growth" class="n17-filter">For you</a>');
    expect(html).toContain('href="/network?sort=latest&amp;filter=businesses" class="n17-filter">Explore businesses</a>');
    expect(data.asked[0]).toMatchObject({ kind: "growth", sort: "latest", topic: "Growth" });
    // The sort, "All posts" and the sign-in come back to the same button.
    expect(html).toContain('href="/network?sort=latest&amp;filter=growth"');
    expect(html).toContain(encodeURIComponent("/network?sort=latest&topic=Growth&filter=growth"));
  });

  it("show the sponsored placement and the carousel only in the whole feed, the ads in every list of posts", async () => {
    data.posts = [1, 2, 3, 4, 5, 6].map((n) => post(n));
    data.ad = createElement("ins", { className: "adsbygoogle" });
    const filtered = await render(FeedPage({ locale: "en", search: { filter: "poll" } }));
    expect(data.sponsored).toBe(0);
    expect(count(filtered, "adsbygoogle")).toBe(1);
    await render(FeedPage({ locale: "en", search: { filter: "nonsense" } }));
    expect(data.sponsored).toBe(1);
    expect(data.asked.at(-1)).not.toHaveProperty("kind");
  });

  it("page a filtered feed", async () => {
    data.posts = Array.from({ length: 21 }, (_, n) => ({ ...post(1), id: `20000000-0000-4000-8000-0000000000${10 + n}` }));
    const html = await render(FeedPage({ locale: "it", search: { filter: "opportunity" } }));
    expect(html).toContain('href="/it/network?filter=opportunity&amp;limit=40"');
  });

  it("Opportunities: the panel, and an empty state that opens the post window in that format", async () => {
    const html = await render(FeedPage({ locale: "en", search: { filter: "opportunity" } }));
    expect(html).toContain("Turn connections into business.");
    expect(html).toContain('href="/network/opportunities"');
    expect(html).toContain("No open opportunities yet");
    expect(html).toContain('href="/network?filter=opportunity&amp;compose=opportunity"');
    for (const filter of ["growth", "poll"] as const) {
      const other = await render(FeedPage({ locale: "de", search: { filter } }));
      expect(other).toContain(DEC17_FEED_COPY.de.empty[filter].title);
      expect(other).not.toContain(DEC17_FEED_COPY.de.panel.title);
    }
  });

  it("Explore businesses: search, the three lists, the cards and the way to the directory", async () => {
    const entry: ClubCard = { id: "00000000-0000-4000-8000-000000000001", handle: "oak-cabins", businessName: "Oak Cabins", description: "Wooden cabins.", logoUrl: null, websiteUrl: "https://shop.example/", category: "Travel", country: "Norway", dofollowSource: "none", dofollowUntil: null, team: false, pro: false, createdAt: new Date(), upvotes: 3, followers: 2 };
    data.businesses = [entry];
    const html = await render(FeedPage({ locale: "en", search: { filter: "businesses", q: " oak ", type: "web", topic: "Growth" } }));
    expect(data.searched).toEqual([{ q: "oak", type: "web", limit: 9 }]);
    expect(data.asked).toEqual([]);
    expect(html).toContain("Discover businesses worth connecting with.");
    expect(html).toContain('value="oak"');
    expect(html).toContain('<input type="hidden" name="filter" value="businesses"/>');
    expect(html).toContain('href="/network?filter=businesses&amp;type=web&amp;q=oak" class="n17-filter" aria-current="true">Website listings</a>');
    expect(html).toContain("1 profile shown");
    expect(html).toContain('<a href="/@oak-cabins">Oak Cabins</a>');
    expect(html).toContain("View listing");
    expect(html).toContain('href="/network/explore?q=oak"');
    expect(html).not.toContain("Sort posts");
    data.businesses = [];
    expect(await render(FeedPage({ locale: "en", search: { filter: "businesses" } }))).toContain("No matching profiles.");
  });
});

describe("Business Opportunities", () => {
  const words = DEC17_OPPORTUNITIES_COPY.en;

  it("a visitor sees the categories, the search, the newest ones and how to answer", async () => {
    data.found = { total: 12, posts: [opportunity(1), opportunity(2, { opportunity: { category: "hiring", location: "Spain", theme: "hiring", status: "open" } })], matched: false };
    data.used = ["affiliates", "founder_connections"];
    const html = await render(OpportunitiesPage({ locale: "en", search: {} }));
    expect(html).toContain("<h1>Business Opportunities</h1>");
    const chips = [...html.matchAll(/class="n17-opp-chip"[^>]*>([^<]+)</g)].map((match) => match[1].replace("&amp;", "&"));
    expect(chips).toEqual(["For You", "Services", "Affiliates", "Backlink exchange", "Media & exposure", "Hiring", "Founder connections"]);
    expect(html).toContain('href="/network/opportunities" class="n17-opp-chip" aria-current="true">For You</a>');
    expect(html).toContain("12 opportunities");
    expect(html).toContain(words.page.newest);
    expect(html).toContain("theme-affiliate");
    expect(html).toContain("theme-hiring");
    expect(html).toContain("Opportunity 1</h2>");
    expect(count(html, words.card.interested)).toBe(2);
    expect(html).toContain('href="/network/opportunities?limit=20"');
    expect(html).toContain('href="/network/opportunities?compose=opportunity"');
    // Neither Saved nor Yours, nothing to reset, and no "Start a post" panel.
    expect(html).not.toContain("view=saved");
    expect(html).not.toContain(words.page.reset);
    expect(html).not.toContain("compose-starter");
    expect(data.asked[0]).toMatchObject({ list: "all", category: null, q: "", limit: 10, viewer: { userId: null, actingId: null, profileIds: [] } });
  });

  it("a member sees their matches first, Saved and Yours, and closes or opens their own", async () => {
    data.viewer = MEMBER;
    const mine = { author: { id: OWNED.id, handle: OWNED.handle, businessName: OWNED.businessName, logoUrl: null, team: false } };
    data.found = { total: 2, posts: [opportunity(1, mine), opportunity(2)], matched: true };
    const html = await render(OpportunitiesPage({ locale: "en", search: {} }));
    expect(html).toContain(words.page.matched);
    expect(html).toContain('href="/network/opportunities?view=saved"');
    expect(html).toContain(words.card.close);
    expect(count(html, words.card.interested)).toBe(1);
    data.found = { total: 1, posts: [opportunity(1, { ...mine, opportunity: { category: "affiliates", location: "Italy", theme: "affiliate", status: "closed" } })], matched: false };
    const closed = await render(OpportunitiesPage({ locale: "en", search: { view: "mine" } }));
    expect(data.asked.at(-1)).toMatchObject({ list: "mine" });
    expect(closed).toContain(words.card.reopen);
    expect(closed).toContain('<span class="n17-editorial-label closed">Closed</span>');
  });

  it("keeps the category in the search, and a chosen category clears the words", async () => {
    data.found = { total: 1, posts: [opportunity(1)], matched: false };
    const html = await render(OpportunitiesPage({ locale: "fr", search: { category: "hiring", q: "photo" } }));
    expect(data.asked[0]).toMatchObject({ category: "hiring", q: "photo", labels: DEC17_OPPORTUNITIES_COPY.fr.categories });
    expect(html).toContain('<input type="hidden" name="category" value="hiring"/>');
    expect(html).toContain('href="/fr/network/opportunities?category=services"');
    expect(html).toContain(DEC17_OPPORTUNITIES_COPY.fr.page.reset);
    // An unknown category and a visitor's "mine" are the whole list.
    await render(OpportunitiesPage({ locale: "fr", search: { category: "spam", view: "mine" } }));
    expect(data.asked.at(-1)).toMatchObject({ category: null, list: "all" });
  });

  it("says why a list is empty", async () => {
    const page = words.page;
    expect(await render(OpportunitiesPage({ locale: "en", search: {} }))).toContain(page.firstTitle);
    expect(await render(OpportunitiesPage({ locale: "en", search: { category: "hiring" } }))).toContain("Nothing open in Hiring yet");
    expect(await render(OpportunitiesPage({ locale: "en", search: { category: "hiring", q: "x" } }))).toContain(page.noneTitle);
    data.viewer = MEMBER;
    expect(await render(OpportunitiesPage({ locale: "en", search: { view: "saved" } }))).toContain(page.savedTitle);
    expect(await render(OpportunitiesPage({ locale: "en", search: { view: "mine" } }))).toContain(page.mineTitle);
  });

  it("is in every language", async () => {
    for (const locale of LOCALES) {
      const html = await render(OpportunitiesPage({ locale, search: {} }));
      expect(html).toContain(DEC17_OPPORTUNITIES_COPY[locale].page.forYou);
    }
  });
});

describe("the cards of the new kinds", () => {
  it("an introduction, a launch and a growth story, with the numbers marked as the member's own", async () => {
    data.posts = [
      post(1, { kind: "intro", title: "Meet Brightframe Studio", body: "We film.", details: { openTo: ["partnerships"] } }),
      post(2, { kind: "launch", title: "New cabins", body: "Open now.", linkUrl: "https://shop.example/new" }),
      post(3, { kind: "growth", title: "A good spring", body: "What worked.", linkUrl: "https://shop.example/story", details: { period: "May", metrics: [{ name: "Visitors", value: "+40%" }], trend: [1, 3, 2], source: "Own records" } }),
      post(4, { kind: "growth", title: "No line", details: { period: "May", metrics: [{ name: "Visitors", value: "5" }], trend: [], source: "Own records" } }),
    ];
    const html = await render(FeedPage({ locale: "en", search: {} }));
    expect(html).toContain("Meet Brightframe Studio</h2>");
    expect(html).toContain("Partnerships");
    expect(html).toContain('<a href="/@biz-1" class="btn primary">');
    expect(html).toContain('<a class="btn" href="https://shop.example/new" target="_blank" rel="noopener noreferrer nofollow ugc">');
    expect(html).toContain("<strong>+40%</strong><span>Visitors</span>");
    expect(html).toContain("Own records · Reported by the member");
    expect(count(html, 'class="n17-growth-chart"')).toBe(1);
    // The link is the card's button, not a link card or a "Visit" of the footer.
    expect(html).not.toContain('class="linkpreview"');
  });

  it("a poll never says it closes: choices until one votes, then the results (22 Dec 2026)", async () => {
    const poll = { options: ["One", "Two"], counts: [1, 3], total: 4, mine: null, author: false };
    data.posts = [post(1, { kind: "poll", body: "Which one?" })];
    data.polls = new Map([[post(1).id, poll]]);
    const open = await render(FeedPage({ locale: "en", search: { filter: "poll" } }));
    expect(count(open, "Which one?")).toBe(1);
    expect(count(open, 'class="poll-choice"')).toBe(2);
    expect(open).not.toContain("Voting clos");
    expect(open).not.toContain(" UTC");
    data.polls = new Map([[post(1).id, { ...poll, mine: 1 }]]);
    const voted = await render(FeedPage({ locale: "en", search: { filter: "poll" } }));
    expect(voted).not.toContain('class="poll-choice"');
    expect(voted).toContain("<b>75%</b>");
  });
});

describe("the post window", () => {
  const author: ComposeAuthor = { id: OWNED.id, name: OWNED.businessName, handle: OWNED.handle, logoUrl: null };
  const open = (initial: Parameters<typeof ComposeModal>[0]["initial"], extra: Partial<Parameters<typeof ComposeModal>[0]> = {}) =>
    renderToStaticMarkup(createElement(ComposeModal, { locale: "en", author, visitor: false, initial, join: { signUp: "/sign-up", signIn: "/sign-in" }, onClose: () => {}, onDone: () => {}, ...extra }));

  it("offers the nine formats, its fields and the live preview", () => {
    const html = open(newStart("post"));
    expect(html).toContain('role="dialog" aria-modal="true"');
    expect(count(html, 'class="n17-format"')).toBe(9);
    expect(html).toContain('class="n17-format" aria-pressed="true"');
    expect(html).toContain("3 / Live preview");
    expect(html).toContain("Publish post");
    const fields: Record<string, string[]> = {
      photo: ["-text", "-media"],
      video: ["-text", "-media"],
      background: ["-text", "-palette"],
      intro: ["-title", "-text", "-openTo"],
      opportunity: ["-category", "-title", "-text", "-location"],
      launch: ["-title", "-text", "-link"],
      growth: ["-title", "-text", "-period", "-metric1", "-value1", "-metric2", "-value2", "-trend", "-source", "-link"],
      poll: ["-text", "-option0", "-option1", "-option2", "-option3"],
    };
    for (const [format, names] of Object.entries(fields)) {
      const window = open(newStart(format as "photo"));
      for (const name of names) expect(window, `${format}${name}`).toMatch(new RegExp(`id="[^"]*${name}"`));
    }
  });

  it("shows what was typed in the preview", () => {
    const growth = { ...emptyFields(), title: "A good spring", text: "What worked.", period: "May", metric1: "Visitors", value1: "+40%", trend: "1, 2, 3", source: "Own records" };
    const html = open(newStart("growth", { growth }));
    expect(html).toContain("A good spring</h2>");
    expect(html).toContain("<strong>+40%</strong>");
    expect(html).toContain('class="n17-growth-chart"');
    expect(open(newStart("opportunity", { opportunity: { ...emptyFields(), category: "backlink_exchange" } }))).toContain("theme-link");
  });

  it("asks only for the opportunity from Business Opportunities, and keeps an edited post's kind", () => {
    const direct = open({ ...newStart("opportunity"), formats: ["opportunity"] });
    expect(direct).not.toContain('class="n17-format"');
    expect(direct).toContain("Publish opportunity");
    const edited = open({ id: "p1", ...editStart({ body: "Text", kind: "launch", title: "New", linkUrl: "https://shop.example" }, [], null) });
    expect(edited).toContain("Save changes");
    expect(edited).toContain('value="https://shop.example"');
    expect(edited).not.toContain('class="n17-format"');
    // No poll has a voting time any more (22 Dec 2026).
    expect(open(newStart("poll"))).not.toMatch(/id="[^"]*-hours"/);
    expect(open({ id: "p1", ...editStart({ body: "Which?", kind: "poll" }, [], { options: ["One", "Two"] }) })).not.toMatch(/id="[^"]*-hours"/);
  });

  it("lets a visitor write first, in every language", () => {
    expect(open(newStart("post"), { author: null, visitor: true })).toContain("Join to post");
    for (const locale of LOCALES) expect(open(newStart("poll"), { locale })).toContain(DEC17_FEED_COPY[locale].window.publish);
  });
});
