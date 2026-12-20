import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { screenReady } from "@/lib/club/network-screens";
import type { Achievement } from "@/lib/club/engage-rules";
import type { MemberRail } from "@/lib/club/rail-data";
import type { SideBoxes } from "@/lib/club/rankings";
import type { ClubViewer } from "@/lib/club/viewer";

/**
 * The Network shell as each viewer sees it (design shell, navGroups,
 * memberProPanel, rightSidebar, brandRankingPanel, inviteFriendsPanel,
 * arrangeNetworkRails): the menu's groups and locks, the member's account
 * button and Pro panel, the rail's cards in the design's order and the
 * phone bar.
 */

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, prefetch: _p, scroll: _s, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ usePathname: () => "/network/messages", useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/club/pay-actions", () => ({ startClubCheckoutAction: vi.fn() }));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/rankings", () => ({}));
vi.mock("@/lib/points/actions", () => ({ visitAction: vi.fn(), redeemAction: vi.fn(), benefitsAction: vi.fn() }));
vi.mock("@/lib/points/switch", () => ({ pointsEnabled: async () => false }));

import { MemberProPanel, MenuRow, NetworkRightColumn, RightExtras, ShellFixtures } from "./network-frame";

const OWNED = { id: "11111111-1111-4111-8111-111111111111", handle: "my-shop", businessName: "My Shop", logoUrl: null, visibility: "visible" as const, websiteId: "w1", organizationId: "o1" };
const MEMBER: ClubViewer = { signedIn: true, userId: "u1", profiles: [OWNED], acting: OWNED, unread: 2 };
const VISITOR: ClubViewer = { signedIn: false, userId: null, profiles: [], acting: null, unread: 0 };
const BOXES: SideBoxes = {
  discover: [
    { id: "a", handle: "alpha", businessName: "Alpha", logoUrl: null, category: "Design agency" },
    { id: "b", handle: "beta", businessName: "Beta", logoUrl: null, category: null },
  ],
  top: [{ id: "a", handle: "alpha", businessName: "Alpha", logoUrl: null, category: null, country: null, points: 1250, upvotes: 3, position: 1 }],
};
const NO = { card: false, paypal: false, credits: false };

const achievement = (id: string, earned: boolean): Achievement =>
  ({ id, icon: "award", color: "#ff783d", category: "getting_started", stat: "rp", target: 1, progress: earned ? 1 : 0, earned }) as unknown as Achievement;

function rail(extra: Partial<MemberRail> = {}): MemberRail {
  return {
    profile: { id: OWNED.id, handle: "my-shop", businessName: "My Shop", logoUrl: null, verified: true, linkFollowed: false },
    visibility: { views: 1234, clicks: 56, followers: 7, strength: 60, pro: false },
    rp: { total: 320, achievements: [achievement("first-post", true), achievement("rising-star", false)] },
    ranking: [
      { brand: { id: "a", handle: "alpha", businessName: "Alpha", logoUrl: null, rp: 900, upvotes: 3 }, position: 1, mine: false },
      { brand: { id: "b", handle: "beta", businessName: "Beta", logoUrl: null, rp: 800, upvotes: 2 }, position: 2, mine: false },
      { brand: { id: "c", handle: "gamma", businessName: "Gamma", logoUrl: null, rp: 700, upvotes: 1 }, position: 3, mine: false },
      { brand: { id: OWNED.id, handle: "my-shop", businessName: "My Shop", logoUrl: null, rp: 320, upvotes: 0 }, position: 12, mine: true },
    ],
    invite: { link: "https://www.repget.com/network/join/my-shop", validated: 2, pending: 1 },
    pro: { kind: "free" },
    points: false,
    proMethods: { month: NO, year: NO },
    ...extra,
  };
}

const html = (node: ReturnType<typeof createElement>) => renderToStaticMarkup(node);

describe("the Network menu", () => {
  it("gives a member the design's groups, the account button and the Pro offer", () => {
    const out = html(
      createElement(NetworkRightColumn, { locale: "en", viewer: MEMBER, rail: rail(), engage: { notifications: 3 }, extras: null }),
    );
    for (const label of ["Community Feed", "Explore Businesses", "Search Network", "My profile", "Edit my profile", "Reputation", "Saved", "Messages", "Notifications", "Analytics", "Promote", "Verification &amp; badge", "Credits &amp; referrals"]) {
      expect(out).toContain(label);
    }
    // The design's order (16 Dec 2026); a screen that is not finished is not in the menu.
    const order = ["Community Feed", "Explore Businesses", "Meet Businesses", "Business Opportunities", "Search Network", "Business Rankings"].map((label) => out.indexOf(`>${label}<`)).filter((at) => at >= 0);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const [screen, label] of [["meet", "Meet Businesses"], ["opportunities", "Business Opportunities"], ["rankings", "Business Rankings"]] as const) {
      expect(out.includes(`>${label}<`)).toBe(screenReady(screen));
    }
    // Business Discovery is gone (Daniel, 19 Dec 2026).
    expect(out).not.toContain("Business Discovery");
    // The design's 4 GROW items: no Challenges, Website link or Network Pro item.
    expect(out).not.toContain('href="/network/challenges"');
    expect(out).not.toContain('href="/network/link"');
    expect(out).not.toContain(`href="/network/pro" class="navitem`);
    // The account button with the verified mark, and the page lit from the address.
    expect(out).toContain('aria-label="Account menu"');
    expect(out).toContain("Verified website");
    expect(out).toContain('href="/network/messages" class="navitem active"');
    // The Pro panel for a Free profile.
    expect(out).toContain("BUSINESS PRO");
    expect(out).toContain("Give your business a bigger stage.");
    expect(out).toContain("Unlock Business Pro");
    expect(out).toContain("From €6.58/mo, billed €79 yearly");
    expect(out).not.toContain("n17-menu-guest");
  });

  it("locks a visitor's private items, hides Edit my profile and shows the guest note", () => {
    const out = html(createElement(NetworkRightColumn, { locale: "en", viewer: VISITOR, rail: null, engage: null, extras: null }));
    expect(out).toContain("<b>Network</b>");
    expect(out).not.toContain("Edit my profile");
    expect(out).toContain("guest-nav-lock");
    expect(out).toContain('href="/sign-in?source=network&amp;next=%2Fnetwork%2Freputation"');
    expect(out).toContain("Unlock your personal tools.");
    expect(out).not.toContain("member-pro-panel");
  });

  it("has the search beside the phone's Menu button", () => {
    expect(html(createElement(MenuRow, { locale: "de" }))).toMatch(/<a [^>]*href="\/de\/network\/search"[^>]*aria-label="[^"]+"[^>]*>.*<\/a><button type="button" class="network-drawer-trigger"/);
  });

  it("is in the member's language", () => {
    const out = html(createElement(NetworkRightColumn, { locale: "it", viewer: MEMBER, rail: rail(), engage: null, extras: null }));
    expect(out).toContain("Sblocchi Business Pro");
    expect(out).toContain('href="/it/@my-shop"');
  });
});

describe("the Network Pro panel", () => {
  const panel = (pro: MemberRail["pro"]) => html(createElement(MemberProPanel, { locale: "en", rail: rail({ pro }) }));
  it("says which Pro the member has", () => {
    expect(panel({ kind: "membership", interval: "year" })).toContain("Annual plan");
    expect(panel({ kind: "membership", interval: "month" })).toContain("Monthly plan");
    const reward = panel({ kind: "reward", daysLeft: 4 });
    expect(reward).toContain("BUSINESS PRO REWARD");
    expect(reward).toContain("Free reward access · 4 days left · No renewal");
    const active = panel({ kind: "plan" });
    expect(active).toContain("BUSINESS PRO ACTIVE");
    expect(active).toContain("Make more of your presence.");
    expect(active).toContain('href="/network/pro"');
    expect(active).toContain("Manage plan");
  });
});

describe("the rail", () => {
  it("puts the member's cards in the design's order on the feed", () => {
    const out = html(
      createElement(RightExtras, {
        locale: "en",
        viewer: MEMBER,
        rail: rail(),
        mode: "feed",
        topics: [{ topic: "Growth", posts: 3 }],
        boxes: BOXES,
      }),
    );
    const order = ["Your brand in the ranking", "invite-friends-panel", "Your visibility", "rp-summary", "n17-discover-list", "Network Pulse", "Top businesses this month", "Trending now", "Community guidelines"].map((mark) => out.indexOf(mark));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // Ranking: the top 3 and the member's own row at its position.
    expect(out).toContain("ALL-TIME REPUTATION");
    expect(out).toMatch(/brand-rank-row mine"><span class="brand-rank-position">12</);
    expect(out).toContain("Turn on the dofollow link - free with the badge");
    expect(out).toContain('href="/network/link"');
    // Visibility: metrics, strength and the boost.
    expect(out).toContain("1,234");
    expect(out).toContain("Profile strength");
    expect(out).toContain("60%");
    expect(out).toContain('href="/network/promote"');
    // Invite: the copy row, the modal button and the credits link.
    expect(out).toContain("invite-link-row");
    expect(out).toContain("invite-main-button");
    expect(out).toContain('href="/network/credits"');
    // Reputation: total, achievements opener and the earned medal only.
    expect(out).toContain("1 achievements unlocked");
    expect(out.match(/achievement-mini/g)).toHaveLength(1);
    // Trending: each topic and "See all" open the trending page.
    expect(out).toContain('href="/network/trending?topic=Growth"');
    expect(out).toContain('href="/network/trending"');
  });

  it("shows no Trending and no boxes on the member's own pages", () => {
    const out = html(createElement(RightExtras, { locale: "en", viewer: MEMBER, rail: rail(), mode: "plain", topics: [], boxes: BOXES }));
    expect(out).not.toContain("n17-box");
    expect(out).not.toContain("Trending now");
    expect(out).toContain("Your visibility");
  });

  it("puts the points first in every place while they are switched on, and nothing of them otherwise", () => {
    for (const mode of ["feed", "rail", "screen", "plain"] as const) {
      const on = html(createElement(RightExtras, { locale: "en", viewer: MEMBER, rail: rail({ points: true }), mode, topics: [], boxes: BOXES }));
      expect(on.indexOf("data-points-box")).toBeGreaterThan(-1);
      expect(on.indexOf("data-points-box")).toBeLessThan(on.indexOf("Your brand in the ranking"));
      // Beside the feed only: under it, a phone has the slim card instead.
      expect(on.includes("points-beside")).toBe(mode === "feed");
      expect(html(createElement(RightExtras, { locale: "en", viewer: MEMBER, rail: rail(), mode, topics: [], boxes: BOXES }))).not.toContain("data-points-box");
    }
  });

  it("gives visitors the boxes on every public page, Trending and the note on the feed", () => {
    const feed = html(createElement(RightExtras, { locale: "en", viewer: VISITOR, rail: null, mode: "rail", topics: [], boxes: BOXES }));
    expect(feed).toContain('href="/@alpha"');
    expect(feed).toContain("Design agency");
    // A business without a category is simply a business; points are the ones earned.
    expect(feed).toContain("<small>Business</small>");
    expect(feed).toContain("1,250 points");
    expect(feed).toContain('href="/network/explore?type=web"');
    expect(feed).toContain("Trending now");
    expect(feed).toContain("Community guidelines");
    const screen = html(createElement(RightExtras, { locale: "en", viewer: VISITOR, rail: null, mode: "screen", topics: [], boxes: BOXES }));
    expect(screen).toContain("Network Pulse");
    expect(screen).not.toContain("Trending now");
    expect(html(createElement(RightExtras, { locale: "en", viewer: VISITOR, rail: null, mode: "plain", topics: [], boxes: BOXES }))).toBe("");
    // Nobody earned anything yet: no invented names or points.
    expect(html(createElement(RightExtras, { locale: "en", viewer: VISITOR, rail: null, mode: "screen", topics: [], boxes: { discover: [], top: [] } }))).not.toMatch(/\d points|n17-discover-list/);
  });
});

describe("the phone bar and the fixtures", () => {
  it("links Feed, Explore, Create (the composer), Reputation and Profile", () => {
    const out = html(createElement(ShellFixtures, { locale: "en", viewer: MEMBER, rail: rail(), here: "/network" }));
    expect(out).toContain('class="mobile-nav"');
    expect(out).toContain('href="/network?compose=1"');
    expect(out).toContain('href="/network/reputation"');
    expect(out).toContain('href="/@my-shop"');
    expect(out).toContain("Back to top");
  });
});

describe("RepGet Impact in the Network menu", () => {
  const menu = (viewer: ClubViewer) => html(createElement(NetworkRightColumn, { locale: "it", viewer, rail: null, engage: null, extras: null } as Parameters<typeof NetworkRightColumn>[0]));
  it("is there for members and visitors only while its switch is on", () => {
    for (const viewer of [MEMBER, VISITOR]) {
      expect(menu(viewer)).not.toContain("/it/network/impact");
      expect(menu({ ...viewer, impact: true })).toContain(`href="/it/network/impact"`);
    }
  });
});
