import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FeedPost } from "@/lib/club/feed";
import type { ClubCard, ClubProfilePage } from "@/lib/club/profiles";
import type { ClubViewer } from "@/lib/club/viewer";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { NETWORK_MEET_COPY } from "@/lib/i18n/dec17-network-meet";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

/**
 * The Network's pages as each viewer sees them (design:
 * repget-network-rewards-edition.html): the feed with the join panel for a
 * visitor and the member card for a member, posts with their hashtags and
 * link card, the AdSense unit every 5 posts; the directory's rows with the
 * dofollow/nofollow rel and the search form; a profile's header, its
 * website link and the hidden-profile rule; in another language.
 */

const data = vi.hoisted(() => ({
  viewer: null as unknown,
  posts: [] as unknown[],
  /** What the feed asked lib/club/feed.ts for, and the administrator's top posts (18 Dec 2026). */
  asked: [] as Record<string, unknown>[],
  top: [] as string[],
  directory: { total: 0, entries: [] as unknown[] },
  profile: null as unknown,
  forced: false,
  ad: null as unknown,
  businesses: [] as unknown[],
  admin: false,
  sponsored: [] as unknown[],
  post: null as unknown,
  links: [] as { label: string; url: string }[],
  // 16 Dec 2026: the rest of what a profile links to, and its Pro state (null: not Pro).
  socials: {} as Record<string, string>,
  contacts: null as unknown,
  showcase: [] as unknown[],
  pro: null as unknown,
  editForm: null as unknown,
  connections: new Map<string, unknown>(),
}));

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, scroll: _s, prefetch: _p, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ src, alt }: { src: string; alt: string }) => h("img", { src, alt }) };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/network",
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/club/actions", () => ({}));
// Network wave 2 (engagement): its actions and reads (engage.render.test.ts tests them with data).
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/thread-actions", () => ({}));
// The feed gap build: its actions, the infinite scroll's action, the sponsored placement under the composer.
vi.mock("@/lib/club/feed-actions", () => ({}));
vi.mock("./feed-load", () => ({}));
vi.mock("@/lib/club/promotions", () => ({ sponsoredPosts: async () => data.sponsored }));
vi.mock("@/lib/club/engage-data", () => ({
  NO_EXTRAS: { comments: new Map(), polls: new Map(), rp: new Map(), saved: new Set() },
  postExtras: async () => ({ comments: new Map(), polls: new Map(), rp: new Map(), saved: new Set() }),
  loadEngageSummary: async () => null,
  profileExtras: async () => ({ verified: false, rp: 0, saved: false, stats: null }),
}));
vi.mock("@/components/ads/article-ads", () => ({ networkFeedAd: async () => data.ad }));
vi.mock("@/lib/club/viewer", () => ({
  loadViewer: async () => data.viewer,
  viewerMarks: async (viewer: ClubViewer) => ({ upvotedPosts: new Set(), upvotedProfiles: new Set(), following: new Set(), own: new Set(viewer.acting ? [viewer.acting.id] : []), manage: new Set(viewer.profiles.map((p) => p.id)) }),
}));
vi.mock("@/lib/club/top-posts", () => ({ topPostIds: async () => data.top }));
vi.mock("@/lib/club/feed", () => ({ listFeed: async (options: Record<string, unknown>) => (data.asked.push(options), data.posts), getPost: async () => data.post, trendingTopics: async () => [{ topic: "Growth", posts: 3 }] }));
vi.mock("@/lib/club/dofollow", () => ({ forceNofollowEnabled: async () => data.forced }));
vi.mock("@/lib/club/businesses", () => ({ businessesYouMightLike: async () => data.businesses, carouselBusinesses: async () => data.businesses }));
vi.mock("@/lib/admin/guard", () => ({ isAdmin: async () => data.admin }));
vi.mock("@/lib/admin/growth-club", () => ({}));
// The shell's rail (network-shell.render.test.ts tests it with data); streamed in a Suspense boundary.
vi.mock("@/lib/club/rail-data", () => ({ safeMemberRail: async () => null }));
// Business connections (16 Dec 2026; lib/club/dec17-network.test.ts tests them).
vi.mock("@/lib/club/business-connections", () => ({ connectionMarks: async () => data.connections }));
vi.mock("@/lib/club/connection-actions", () => ({}));
vi.mock("@/lib/club/network-search", () => ({}));
vi.mock("@/lib/club/rankings", () => ({ NO_SIDE_BOXES: { discover: [], top: [] }, loadSideBoxes: async () => ({ discover: [], top: [] }) }));
vi.mock("@/lib/club/profiles", () => ({
  isMissingClubSchema: () => false,
  miniRanking: async () => [],
  listDirectory: async () => data.directory,
  directoryCategories: async () => ["Photography"],
  getProfileByHandle: async () => data.profile,
}));
// The paid side's hooks (components/network/pay; tested in pay.render.test.ts and lib/club/pay*.test.ts): pass-through here.
vi.mock("./pay/sponsored", () => ({
  networkAdFor: async () => data.ad,
  withSponsoredProfiles: async (items: unknown[]) => items.map((item) => ({ item, label: null })),
  withSponsoredPosts: async (items: unknown[]) => items.map((item) => ({ item, label: null })),
  SponsoredChip: () => null,
}));
vi.mock("./pay/profile-extras", () => ({ ProfileExtras: () => null }));
// The profile stream's actions and reads (lib/club/profile-rules.test.ts and club.test.ts test them): empty here.
vi.mock("@/lib/club/profile-actions", () => ({}));
vi.mock("@/lib/club/pay-actions", () => ({}));
vi.mock("@/lib/club/profile-data", () => ({ profileMedia: async () => ({ coverUrl: null, socials: data.socials, links: data.links }), profileTotals: async () => new Map() }));
vi.mock("@/lib/club/feedback", () => ({ listFeedback: async () => [], feedbackCounts: async () => new Map() }));
vi.mock("@/lib/club/showcase", () => ({ getContacts: async () => data.contacts, listShowcase: async () => data.showcase, showcaseActive: async () => data.showcase.length > 0 }));
vi.mock("@/lib/club/pro", () => {
  const NOT_PRO = { pro: false, source: null, until: null, business: false };
  return { NOT_PRO, proState: async () => data.pro ?? NOT_PRO };
});
vi.mock("@/lib/club/completion", async () => {
  const { profileCompletion } = await import("@/lib/club/completion-rules");
  return {
    loadCompletion: async () =>
      profileCompletion({ businessName: "B", handle: "b", category: "C", country: "Italy", description: null, about: null, logoUrl: null, coverUrl: null, email: null, socials: null, websiteUrl: null, contactUrl: null }),
  };
});
// The Edit your profile pop-up opens in the browser only (the address's #edit-profile): what it is given is kept here.
vi.mock("./profile-form", async (original) => ({
  ...(await original<object>()),
  EditProfileModal: (props: unknown) => {
    data.editForm = props;
    return null;
  },
}));
vi.mock("@/lib/club/reputation", () => ({ earnedKeys: async () => new Set() }));
vi.mock("@/lib/club/saves", () => ({ savedIds: async () => new Set() }));
vi.mock("@/lib/club/pay-prices", () => ({ payMethodsFor: () => ({ card: false, paypal: false, credits: false }) }));
vi.mock("@/app/(marketing)/discover/[slug]/profile-view", () => ({
  loadProfile: async () => null,
  profileEngagement: async () => null,
  profileMetadata: () => ({}),
  ProfileView: () => null,
}));

import { ExplorePage } from "./explore-page";
import { FeedPage } from "./feed-page";
import { PostPage } from "./post-page";
import { ProfileForm } from "./profile-form";
import { ProfilePage } from "./profile-page";

const VISITOR: ClubViewer = { signedIn: false, userId: null, profiles: [], acting: null, unread: 0 };
const OWNED = { id: "11111111-1111-4111-8111-111111111111", handle: "my-shop", businessName: "My Shop", logoUrl: null, visibility: "visible" as const, websiteId: "w1", organizationId: "o1" };
const MEMBER: ClubViewer = { signedIn: true, userId: "u1", profiles: [OWNED], acting: OWNED, unread: 2 };

/** One account with two profiles, acting as the first (18 Dec 2026). */
const SECOND = { id: "22222222-2222-4222-8222-222222222222", handle: "my-studio", businessName: "My Studio", logoUrl: null, visibility: "visible" as const, websiteId: "w2", organizationId: "o2" };
const TWO: ClubViewer = { ...MEMBER, profiles: [OWNED, SECOND] };

const card = (n: number, extra: Partial<ClubCard> = {}): ClubCard => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  handle: `biz-${n}`,
  businessName: `Business ${n}`,
  description: `Tagline ${n}`,
  logoUrl: null,
  websiteUrl: `https://biz${n}.com/`,
  category: "Photography",
  country: "Italy",
  dofollowSource: "none",
  dofollowUntil: null,
  team: false,
  pro: false,
  createdAt: new Date("2026-11-01T00:00:00Z"),
  upvotes: 10 - n,
  followers: n,
  ...extra,
});

const post = (n: number, extra: Partial<FeedPost> = {}): FeedPost => ({
  id: `20000000-0000-4000-8000-00000000000${n}`,
  body: `Post number ${n} about #Growth and more`,
  linkUrl: null,
  createdAt: new Date(Date.now() - n * 60 * 60 * 1000),
  upvotes: n,
  author: { id: `00000000-0000-4000-8000-00000000000${n}`, handle: `biz-${n}`, businessName: `Business ${n}`, logoUrl: null, team: false },
  ...extra,
});

const render = async (element: Promise<ReactElement>) => renderToStaticMarkup(await element);

beforeEach(() => {
  data.viewer = VISITOR;
  data.links = [];
  data.posts = [];
  data.asked = [];
  data.top = [];
  data.directory = { total: 0, entries: [] };
  data.profile = null;
  data.forced = false;
  data.ad = null;
  data.businesses = [];
  data.admin = false;
  data.sponsored = [];
  data.post = null;
  data.links = [];
  data.socials = {};
  data.contacts = null;
  data.showcase = [];
  data.pro = null;
  data.connections = new Map();
});

describe("the feed", () => {
  it("shows a visitor the join panel, the posts with hashtags and link cards, and an ad every 5 posts", async () => {
    data.posts = [1, 2, 3, 4, 5, 6].map((n) => post(n, n === 1 ? { linkUrl: "https://example.org/page" } : {}));
    data.ad = createElement("ins", { className: "adsbygoogle" });
    const html = await render(FeedPage({ locale: "en", search: {} }));
    // The left panels (16 Dec 2026 design: .business-invite, .growth-invite).
    expect(html).toContain('<section class="panel n17-invite" aria-labelledby="n17-invite-title">');
    expect(html).toContain("Give your business a place to be found.");
    expect(html).toContain('<a class="n17-cta" href="/sign-up?source=network"><span>Get my free business profile');
    expect(html).toContain("Free to join. No subscription required.");
    expect(html).toContain("Grow beyond the Network.");
    expect(html).not.toContain("registration-panel");
    // The visitor's phone bar: Feed, Explore, Join free, Search, Sign in.
    expect(html).toContain('<nav class="mobile-nav guest-mobile-nav"');
    for (const text of ["Join free", "Sign in"]) expect(html).toContain(text);
    expect(html).toContain('<a href="/sign-up?source=network" class="join">');
    expect(html).toContain("Start a post");
    expect(html).toContain('href="/network/trending?topic=Growth"');
    expect(html).toContain("Business 6");
    expect(html).toContain('rel="noopener noreferrer nofollow ugc"');
    // After the 5th post, never after the last one.
    expect(html.match(/class="adsbygoogle"/g)).toHaveLength(1);
    // The composer's four tools, the share menu, the views and the end of the feed.
    for (const word of ["Photo", "Video", "Post with background", "Poll", "Share", "You&#x27;re all caught up."]) expect(html).toContain(word);
    expect(html).toContain('href="/post/20000000-0000-4000-8000-000000000001#commentsSection"');
    expect(html).toContain("Community Feed");
    // A visitor's actions lead to sign-in and back.
    expect(html).toContain("/sign-in?source=network&amp;next=%2Fnetwork");
  });

  it("puts \"Businesses you might like\" after the 5th post, with the ads after the 3rd and then every 5 (Daniel, 2026-12-08 and 12-11)", async () => {
    data.posts = Array.from({ length: 11 }, (_, n) => post(n + 1));
    data.ad = createElement("ins", { className: "adsbygoogle" });
    data.businesses = [
      { id: "30000000-0000-4000-8000-000000000001", handle: "atlas-studio", businessName: "Atlas Studio", description: "Design and branding.", logoUrl: null, coverUrl: "https://img.example/atlas.webp", category: "Creative Agency", country: "United States" },
      { id: "30000000-0000-4000-8000-000000000002", handle: "fieldwork", businessName: "Fieldwork", description: null, logoUrl: null, coverUrl: null, category: null, country: null },
    ];
    const html = await render(FeedPage({ locale: "en", search: {} }));
    const at = (text: string) => html.indexOf(text);
    expect(html).toContain("Businesses you might like");
    expect(html.match(/Businesses you might like/g)).toHaveLength(1);
    expect(at("Business 5")).toBeLessThan(at("Businesses you might like"));
    expect(at("Businesses you might like")).toBeLessThan(at("Business 6"));
    // The card: cover, name, category, chips, Follow and View profile; the fallbacks for a bare profile.
    for (const text of ["Atlas Studio", "Creative Agency", "United States", 'src="https://img.example/atlas.webp"', 'href="/@atlas-studio"', "View profile", "Explore all", "New member of the Network.", "Worldwide"]) expect(html).toContain(text);
    // The first ad after the 3rd post, then every 5 (the 8th); never at the carousel.
    const ads = [...html.matchAll(/class="adsbygoogle"/g)].map((match) => match.index ?? 0);
    expect(ads).toHaveLength(2);
    expect(ads[0]).toBeGreaterThan(at("Business 3<"));
    expect(ads[0]).toBeLessThan(at("Business 4<"));
    expect(ads[1]).toBeGreaterThan(at("Business 8<"));
    expect(ads[1]).toBeLessThan(at("Business 9<"));
  });

  it("shows a member their card and an empty feed's invitation", async () => {
    data.viewer = MEMBER;
    const html = await render(FeedPage({ locale: "en", search: { sort: "latest" } }));
    expect(html).toContain("My Shop");
    expect(html).toContain('href="/@my-shop"');
    expect(html).toContain('href="/network/messages"');
    expect(html).toContain("Nothing in this feed yet");
    expect(html).toContain('href="/network/explore"');
    expect(html).not.toContain("n17-invite");
    expect(html).not.toContain("guest-mobile-nav");
  });

  it("puts a promoted post under the composer, labelled, in place of Follow, with sponsored links", async () => {
    data.sponsored = [{ item: post(7, { linkUrl: "https://promo.example/" }), label: "sponsored" }];
    data.posts = [post(1)];
    const html = await render(FeedPage({ locale: "en", search: {} }));
    expect(html).toContain("Sponsored placement");
    expect(html.indexOf("Sponsored placement")).toBeLessThan(html.indexOf("Sort posts"));
    expect(html).toContain('id="sponsored-20000000-0000-4000-8000-000000000007"');
    expect(html).toContain('href="https://promo.example/" target="_blank" rel="noopener noreferrer nofollow sponsored"');
  });

  it("shows a member's own post with You, and photo, video and background posts", async () => {
    data.viewer = MEMBER;
    data.posts = [
      post(1, { author: { id: OWNED.id, handle: OWNED.handle, businessName: OWNED.businessName, logoUrl: null, team: false }, background: "bg3", body: "Big news #Launch" }),
      post(2, { imageUrl: "https://cdn.example/a.webp" }),
      post(3, { body: "", videoUrl: "https://cdn.example/v.mp4", videoName: "tour.mp4" }),
    ];
    const html = await render(FeedPage({ locale: "en", search: {} }));
    expect(html).toContain('<span class="chip neutral">You</span>');
    expect(html).toContain('class="post-background-card social-bg-post" style="background:linear-gradient(145deg,#f65c39,#c91d58)"');
    // The card's hashtag is a link in its text, and is not repeated below it (19 Dec 2026).
    expect(html).toContain('<div class="bg-copy">Big news <a href="/network/trending?topic=Launch" class="post-hashtag">#Launch</a></div>');
    expect(html.match(/topic=Launch"/g)).toHaveLength(1);
    expect(html).toContain('class="post-visual rgn-gallery rgn-gallery-single"');
    expect(html).toMatch(/<img src="https:\/\/cdn\.example\/a\.webp"[^>]* alt="Attached post image"/);
    expect(html).toContain('<video class="feed-video" src="https://cdn.example/v.mp4#t=0.1" controls="" playsInline="" preload="metadata">');
  });

  it("opens with the administrator's top posts, only unfiltered and in the recommended order, and leaves the promoted post out of the stream", async () => {
    data.top = [post(4).id, post(2).id];
    data.sponsored = [{ item: post(2), label: { key: "sponsored" } }];
    await render(FeedPage({ locale: "en", search: {} }));
    expect(data.asked.at(-1)).toMatchObject({ sort: "recommended", first: data.top, without: [post(2).id] });
    for (const search of [{ sort: "latest" }, { topic: "Growth" }, { filter: "poll" }]) {
      data.asked = [];
      await render(FeedPage({ locale: "en", search }));
      expect(data.asked.at(-1)).not.toHaveProperty("first");
    }
  });

  it("treats the account's other profile as any other business, whose post it may still edit and delete (18 Dec 2026)", async () => {
    data.viewer = TWO;
    data.posts = [post(1, { author: { id: OWNED.id, handle: "my-shop", businessName: "My Shop", logoUrl: null, team: false } }), post(2, { author: { id: SECOND.id, handle: "my-studio", businessName: "My Studio", logoUrl: null, team: false } })];
    const html = await render(FeedPage({ locale: "en", search: {} }));
    // "You" once, on the post of the profile it acts as; Follow once, on the other's.
    expect(html.split('<span class="chip neutral">You</span>')).toHaveLength(2);
    expect(html.indexOf('<span class="chip neutral">You</span>')).toBeLessThan(html.indexOf("My Studio</"));
    expect(html.match(/>Follow</g)).toHaveLength(1);
  });

  it("is in the page's language", async () => {
    const html = await render(FeedPage({ locale: "it", search: {} }));
    expect(html).toContain(DEC17_NETWORK_COPY.it.join.title);
    expect(html).toContain(DEC17_NETWORK_COPY.it.join.cta);
    expect(html).toContain('href="/it/network/explore"');
  });
});

describe("a post's discussion page", () => {
  it("shows the post in full with its discussion and the way back", async () => {
    data.post = post(1, { body: `${"word ".repeat(80)}#Growth` });
    const html = await render(PostPage({ locale: "en", id: "20000000-0000-4000-8000-000000000001" }));
    expect(html).toContain("Back to feed");
    expect(html).toContain("Discussion (0)");
    expect(html).not.toContain("See more");
    expect(html).not.toContain("adsbygoogle");
  });

  it("carries the feed's AdSense unit under the discussion (Daniel, 2026-12-08)", async () => {
    data.post = post(1);
    data.ad = createElement("ins", { className: "adsbygoogle" });
    const html = await render(PostPage({ locale: "en", id: "20000000-0000-4000-8000-000000000001" }));
    expect(html).toContain('<div class="rgn-ad"><ins class="adsbygoogle"></ins></div>');
    expect(html.indexOf("Discussion (0)")).toBeLessThan(html.indexOf("adsbygoogle"));
  });

  it("says when the post is gone, in the reader's language", async () => {
    const html = await render(PostPage({ locale: "fr", id: "20000000-0000-4000-8000-000000000009" }));
    expect(html).toContain("Publication introuvable");
    expect(html).toContain('href="/fr/network"');
  });
});

describe("Explore without the invite banner (Daniel, 12 Dec 2026)", () => {
  it("shows no invite banner to members or visitors", async () => {
    data.viewer = MEMBER;
    const member = await render(ExplorePage({ locale: "en", search: {} }));
    expect(member).not.toContain("rg-invite-banner");
    expect(member).not.toContain("rg-invite-dialog");
    const visitor = await render(ExplorePage({ locale: "it", search: {} }));
    expect(visitor).not.toContain("rg-invite-banner");
    expect(visitor).not.toContain("rg-invite-cta");
  });
});

describe("the directory", () => {
  it("gives administrators an X on each member card to remove a spam profile (Daniel, 2026-12-08)", async () => {
    data.directory = { total: 2, entries: [card(1), card(2, { team: true, pro: true })] };
    data.viewer = MEMBER;
    expect(await render(ExplorePage({ locale: "en", search: {} }))).not.toContain("admin-remove-profile");
    data.admin = true;
    const html = await render(ExplorePage({ locale: "en", search: {} }));
    // Only on member profiles: RepGet's own team profiles have none.
    expect(html.match(/class="admin-remove-profile"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Remove Business 1 from the Network"');
    expect(html).not.toContain('aria-label="Remove Business 2 from the Network"');
  });

  it("labels Business (Network Pro) and Website profiles", async () => {
    data.directory = { total: 2, entries: [card(1, { pro: true }), card(2)] };
    const html = await render(ExplorePage({ locale: "en", search: {} }));
    expect(html).toContain('<span class="n17-kind member">Business</span>');
    expect(html).toContain('<span class="n17-kind">Website</span>');
    // A website listing has no passport: its button says so.
    expect(html).toMatch(/<a href="\/@biz-1" class="btn sm n17-dark">[^\n]{0,200}View profile/);
    expect(html).toMatch(/<a href="\/@biz-2" class="btn sm">[^\n]{0,200}View listing/);
  });

  it("filters All / Network businesses / Website listings and keeps the filter, the category and the words together (16 Dec 2026 design)", async () => {
    const html = await render(ExplorePage({ locale: "fr", search: { type: "web", q: "photo", category: "Studio" } }));
    expect(html).toMatch(/<a href="\/fr\/network\/explore\?[^"]*type=web[^"]*" class="n17-filter" aria-current="true">/);
    expect(html).toMatch(/<a href="\/fr\/network\/explore\?[^"]*type=business[^"]*" class="n17-filter">/);
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    const form = /<form (?=[^>]*action="\/fr\/network\/explore")[^>]*class="n17-directory-search"[\s\S]*?<\/form>/.exec(html)?.[0] ?? "";
    const sent = Object.fromEntries([...form.matchAll(/<input [^>]*>/g)].map(([tag]) => [/name="([^"]*)"/.exec(tag)?.[1], /value="([^"]*)"/.exec(tag)?.[1]]));
    expect(sent).toEqual({ q: "photo", category: "Studio", type: "web" });
    // An unknown type shows everybody.
    expect(await render(ExplorePage({ locale: "en", search: { type: "nonsense" } }))).toContain('<a href="/network/explore" class="n17-filter" aria-current="true">');
  });

  it("lists the rows in the order given, dofollow without rel and nofollow otherwise", async () => {
    data.directory = { total: 2, entries: [card(1, { dofollowSource: "plan", dofollowUntil: new Date(Date.now() + 86_400_000) }), card(2)] };
    const html = await render(ExplorePage({ locale: "en", search: { q: "biz" } }));
    expect(html.indexOf("Business 1")).toBeLessThan(html.indexOf("Business 2"));
    expect(html).toContain('<a class="btn sm" href="https://biz1.com/" target="_blank" data-club-click="00000000-0000-4000-8000-000000000001">');
    expect(html).toContain('<a class="btn sm" href="https://biz2.com/" target="_blank" rel="nofollow ugc noopener" data-club-click="00000000-0000-4000-8000-000000000002">');
    expect(html).toContain('href="/@biz-1"');
    // The search box is back above the cards (16 Dec 2026 design), with the words it was asked for.
    expect(html).toMatch(/<input (?=[^>]*type="search")(?=[^>]*name="q")[^>]*value="biz"/);
    expect(html).toContain("2</b> profiles found");
    expect(html).toContain("Results for");
  });

  it("says when nothing matches, with Clear filters", async () => {
    const html = await render(ExplorePage({ locale: "en", search: { q: "nothing" } }));
    expect(html).toContain("No profiles match");
    expect(html).toContain("Clear filters");
    expect(html).toContain("0</b> profiles found");
  });

  it("shows each card's type, fallbacks, views, comments and save", async () => {
    data.directory = { total: 1, entries: [card(1, { description: null, country: null, category: null })] };
    const html = await render(ExplorePage({ locale: "en", search: {} }));
    expect(html).toContain("New member of the Network.");
    expect(html).toContain("Worldwide");
    expect(html).toContain('<span class="n17-kind">Website</span>');
    expect(html).toContain("profile-view-count");
    expect(html).toContain("profile-feedback-link");
    expect(html).toContain('title="Save profile"');
    expect(html).toContain('title="View followers"');
  });

  it("makes every link nofollow while the admin switch is on", async () => {
    data.forced = true;
    data.directory = { total: 1, entries: [card(1, { dofollowSource: "plan", dofollowUntil: null })] };
    const html = await render(ExplorePage({ locale: "de", search: {} }));
    expect(html).toContain('href="https://biz1.com/" target="_blank" rel="nofollow ugc noopener"');
    expect(html).toContain(`<h1>${NETWORK_MEET_COPY.de.explore.title}</h1>`);
  });
});

describe("a profile", () => {
  const page = (extra: Partial<ClubProfilePage> = {}): ClubProfilePage => ({
    ...card(3),
    about: "We photograph weddings.\n\nOn Lake Como.",
    visibility: "visible",
    organizationId: "o3",
    websiteId: "w3",
    following: 4,
    posts: 0,
    badgeOk: false,
    badgeCheckedAt: null,
    ...extra,
  });

  it("shows the header, the stats, the upvote and the website link", async () => {
    data.profile = page({ dofollowSource: "badge", dofollowUntil: new Date(Date.now() + 86_400_000) });
    const html = await render(ProfilePage({ locale: "en", handle: "biz-3" }));
    // Wave 2 adds the reputation emblem inside the heading.
    expect(html).toContain("<h1>Business 3 <button");
    expect(html).toContain("@biz-3");
    expect(html).toContain("About Business 3");
    expect(html).toContain("On Lake Como.");
    expect(html).toContain('href="https://biz3.com/" target="_blank" data-club-click=');
    expect(html).toContain("profile-upvote");
    expect(html).toContain("Copy link");
    // The badge's dofollow is a link spotlight (a sparkle mark).
    expect(html).toContain("link-spotlight");
    expect(html).toContain('class="spotlight-mini" title="Network badge link spotlight"');
  });

  it("shows the feed's ads in its Posts tab: after the 3rd post, then every 5, and none on one's own profile (18 Dec 2026)", async () => {
    data.ad = createElement("ins", { className: "adsbygoogle" });
    data.posts = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => post(n));
    data.profile = page({ posts: 9 });
    const tab = (tab?: string) => render(ProfilePage({ locale: "en", handle: "biz-3", ...(tab ? { tab } : {}) }));
    const html = await tab("posts");
    expect(html.match(/class="adsbygoogle"/g)).toHaveLength(2);
    const at = (text: string, from = 0) => html.indexOf(text, from);
    const first = at("adsbygoogle");
    expect(first).toBeGreaterThan(at("Post number 3"));
    expect(first).toBeLessThan(at("Post number 4"));
    expect(at("adsbygoogle", first + 1)).toBeGreaterThan(at("Post number 8"));
    // Only in the Posts tab.
    expect(await tab()).not.toContain("adsbygoogle");
    // A Network Pro viewer, or no consent: networkAdFor gives none.
    data.ad = null;
    expect(await tab("posts")).not.toContain("adsbygoogle");
    // One's own profile, whichever of them one acts as.
    data.ad = createElement("ins", { className: "adsbygoogle" });
    data.viewer = TWO;
    for (const id of [OWNED.id, SECOND.id]) {
      data.profile = page({ id, posts: 9 });
      expect(await tab("posts")).not.toContain("adsbygoogle");
    }
  });

  it("is an ordinary profile to the account's other one, with the way to act as it (18 Dec 2026)", async () => {
    data.viewer = TWO;
    data.profile = page({ id: SECOND.id, handle: "my-studio", businessName: "My Studio" });
    const html = await render(ProfilePage({ locale: "en", handle: "my-studio" }));
    expect(html).toContain("This is one of your profiles. To edit it, act as My Studio.");
    expect(html).toContain("Act as My Studio</button>");
    expect(html).toContain(">Follow<");
    data.viewer = { ...TWO, acting: SECOND };
    const own = await render(ProfilePage({ locale: "en", handle: "my-studio" }));
    expect(own).not.toContain("This is one of your profiles");
    expect(own).not.toContain(">Follow<");
  });

  it("wears the dark passport, with the way back, the download and Business in focus (16 Dec 2026 design)", async () => {
    data.profile = page();
    const html = await render(ProfilePage({ locale: "en", handle: "biz-3" }));
    expect(html).toContain('<a href="/network/explore" class="n17-profile-back">');
    expect(html).toContain("member-profile-header n17-passport");
    expect(html).toContain("RepGet Business Passport");
    expect(html).toContain('title="Download business passport"');
    expect(html).toContain("Business in focus");
    // No products shown: "Discover what we do" goes to its About. A visitor's third card connects.
    expect(html).toContain('href="/@biz-3#profile-about"');
    expect(html).toContain('href="/@biz-3?tab=achievements"');
    expect(html).toContain('id="connect"');
    // Only on the Overview.
    expect(await render(ProfilePage({ locale: "en", handle: "biz-3", tab: "achievements" }))).not.toContain("Business in focus");
  });

  it("lets a member answer a connection request in the focus section, and sends the owner to Meet Businesses", async () => {
    data.viewer = MEMBER;
    data.profile = page();
    data.connections = new Map([[page().id, { id: "40000000-0000-4000-8000-000000000001", state: "received" }]]);
    const copy = DEC17_NETWORK_COPY.en.connect;
    expect(await render(ProfilePage({ locale: "en", handle: "biz-3" }))).toContain(copy.accept);
    data.profile = page({ id: OWNED.id });
    const own = await render(ProfilePage({ locale: "en", handle: "biz-3" }));
    expect(own).not.toContain('id="connect"');
    expect(own).toContain('<a href="/network/meet" class="n17-focus-item">');
  });

  it("names each extra website page, with its short path; pages on the profile's site follow its link state (12 Dec 2026)", async () => {
    data.profile = page({ dofollowSource: "badge", dofollowUntil: new Date(Date.now() + 86_400_000) });
    data.links = [
      { label: "Film production", url: "https://biz3.com/film-production" },
      { label: "Partner", url: "https://partner.example/about" },
    ];
    const html = await render(ProfilePage({ locale: "en", handle: "biz-3" }));
    expect(html).toMatch(/<a class="textlink" href="https:\/\/biz3\.com\/film-production" target="_blank" rel="noopener">Film production/);
    expect(html).toContain("/film-production</span>");
    expect(html).toMatch(/<a class="textlink" href="https:\/\/partner\.example\/about" target="_blank" rel="nofollow ugc noopener">Partner/);
    expect(html).toContain("partner.example/about</span>");
  });

  /** Every link of the page to another site: its address and its rel. */
  const outside = (html: string) =>
    Object.fromEntries([...html.matchAll(/<a [^>]*>/g)].map(([tag]) => [/href="(https?:[^"]*)"/.exec(tag)?.[1], /rel="([^"]*)"/.exec(tag)?.[1] ?? null] as const).filter(([href]) => href));
  const everyLink = () => {
    data.links = [{ label: "Partner", url: "https://partner.example/about" }];
    data.socials = { linkedin: "https://www.linkedin.com/company/brightframe", youtube: "https://www.youtube.com/@brightframe" };
    data.contacts = { email: null, phone: null, contactUrl: "https://contact.example/form", bookingUrl: "https://booking.example/slot" };
    data.showcase = [{ position: 0, title: "Audit", description: null, url: "https://offer.example/audit", imageUrl: null, icon: "star" }];
  };

  it("follows every link of RepGet's own profile - social networks, pages, contact, offers (16 Dec 2026)", async () => {
    everyLink();
    data.profile = page({ team: true });
    const links = outside(await render(ProfilePage({ locale: "en", handle: "biz-3" })));
    for (const url of ["https://www.linkedin.com/company/brightframe", "https://www.youtube.com/@brightframe", "https://partner.example/about", "https://contact.example/form", "https://booking.example/slot", "https://offer.example/audit"]) {
      expect(links[url], url).toBe("noopener");
    }
  });

  it("keeps every other member's marks, also a member who named itself RepGet, and everyone's while Admin forces nofollow", async () => {
    const usual = {
      "https://www.linkedin.com/company/brightframe": "noopener noreferrer nofollow ugc",
      "https://www.youtube.com/@brightframe": "noopener noreferrer nofollow ugc",
      "https://partner.example/about": "nofollow ugc noopener",
      "https://contact.example/form": "nofollow ugc noopener",
      "https://booking.example/slot": "nofollow ugc noopener",
      "https://offer.example/audit": "sponsored noopener",
    };
    everyLink();
    data.profile = page({ team: false, businessName: "RepGet", dofollowSource: "plan" });
    expect(outside(await render(ProfilePage({ locale: "en", handle: "biz-3" })))).toMatchObject(usual);
    data.forced = true;
    data.profile = page({ team: true });
    expect(outside(await render(ProfilePage({ locale: "en", handle: "biz-3" })))).toMatchObject(usual);
  });

  it("opens its owner's whole form from Edit profile, the logo and cover included (16 Dec 2026)", async () => {
    data.viewer = MEMBER;
    data.profile = page({ id: OWNED.id, logoUrl: "https://cdn.example/logo.webp" });
    data.editForm = null;
    const html = await render(ProfilePage({ locale: "en", handle: "biz-3" }));
    expect(html).toContain('<a class="btn" href="#edit-profile">');
    const form = renderToStaticMarkup(createElement(ProfileForm, data.editForm as Parameters<typeof ProfileForm>[0]));
    expect(form).toContain('<fieldset class="rgn-profile-images">');
    expect(form).toContain('src="https://cdn.example/logo.webp"');
    expect(form).toContain('<input id="f-name"');
    data.viewer = VISITOR;
    data.editForm = null;
    expect(await render(ProfilePage({ locale: "en", handle: "biz-3" }))).not.toContain("#edit-profile");
    expect(data.editForm).toBeNull();
  });

  it("shows no Pro mark for the free reward days, only for a paid Pro (16 Dec 2026)", async () => {
    data.viewer = MEMBER;
    data.profile = page({ id: OWNED.id });
    const mark = `<span class="chip purple">${PROFILE_COPY.en.header.pro}</span>`;
    data.pro = { pro: true, source: "membership", until: new Date(Date.now() + 86_400_000), business: false };
    expect(await render(ProfilePage({ locale: "en", handle: "biz-3" }))).not.toContain(mark);
    data.pro = { pro: true, source: "membership", until: new Date(Date.now() + 86_400_000), business: true };
    expect(await render(ProfilePage({ locale: "en", handle: "biz-3" }))).toContain(mark);
  });

  it("has no join card under the profile on phones; a visitor still joins from the bottom bar (16 Dec 2026)", async () => {
    data.profile = page();
    const html = await render(ProfilePage({ locale: "en", handle: "biz-3" }));
    expect(html).not.toContain("rgn-profile-join-mobile");
    // The one left is the computer's left column.
    expect(html.match(/class="panel n17-invite"/g)).toHaveLength(1);
    const bar = /<nav class="mobile-nav guest-mobile-nav"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "";
    expect(bar).toContain("Join free");
    expect(bar).toContain("/sign-up?source=network");
    expect(bar).toContain("Sign in");
  });

  it("is a 404 for a profile the Network no longer lists (its workspace has no one left)", async () => {
    data.profile = page({ listed: false });
    await expect(render(ProfilePage({ locale: "en", handle: "biz-3" }))).rejects.toThrow("NOT_FOUND");
  });

  it("shows a visitor the tabs, the fallbacks, Contact, Socials and Feedback", async () => {
    data.profile = page({ description: null, about: null, country: null });
    const html = await render(ProfilePage({ locale: "en", handle: "biz-3" }));
    for (const tab of ["Overview", "Posts", "Achievements", "Feedback"]) expect(html).toContain(`>${tab}</a>`);
    expect(html).not.toContain(">Insights</a>");
    expect(html).not.toContain("Products &amp; services</a>");
    expect(html).toContain("A new member of the Network.");
    expect(html).toContain("This member has not added a bio yet.");
    expect(html).toContain("Worldwide");
    expect(html).toContain("profile-view-count");
    expect(html).toContain("0</b><span>Comments</span>");
    expect(html).toContain("Not provided");
    expect(html).toContain("No social profiles added yet.");
    expect(html).toContain("No feedback yet. Start a conversation with this member.");
    expect(html).toContain('placeholder="Share your feedback about Business 3…"');
    expect(html).toContain("Follow this profile to see future activity.");
    expect(html).toContain("cover");
  });

  it("gives its owner the pencils, Promote, Insights, the showcase offer and the completion panel", async () => {
    data.viewer = MEMBER;
    data.profile = page({ id: OWNED.id });
    const html = await render(ProfilePage({ locale: "en", handle: "biz-3", tab: "overview" }));
    expect(html).toContain("profile-avatar-edit");
    expect(html).toContain("profile-cover-edit");
    expect(html).toContain("Promote");
    expect(html).toContain(">Insights</a>");
    expect(html).toContain("Products &amp; services</a>");
    expect(html).toContain("Give your best work the spotlight.");
    expect(html).toContain("Complete your profile");
    expect(html).toContain("3 of 10 profile details added");
    expect(html).toContain("Add your social media profiles.");
    expect(html).toContain("Feedback from other Network members.");
    const insights = await render(ProfilePage({ locale: "en", handle: "biz-3", tab: "insights" }));
    expect(insights).toContain("Profile performance");
    expect(insights).toContain("Website clicks");
  });

  it("is a 404 when hidden, except for its owner", async () => {
    data.profile = page({ visibility: "hidden", id: OWNED.id });
    await expect(render(ProfilePage({ locale: "en", handle: "biz-3" }))).rejects.toThrow("NOT_FOUND");
    data.viewer = MEMBER;
    const html = await render(ProfilePage({ locale: "en", handle: "biz-3" }));
    expect(html).toContain(NETWORK_COPY.en.profile.hiddenNotice);
  });
});
