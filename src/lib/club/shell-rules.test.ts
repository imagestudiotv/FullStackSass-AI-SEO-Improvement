import { describe, expect, it } from "vitest";

import { networkRedirects } from "@/lib/seo/network-routes";

import {
  activeMenuKey,
  bellBadge,
  brandRankingRows,
  canonicalNetworkPath,
  cleanTopic,
  compareBrands,
  inviteShareUrl,
  matchesAll,
  mobileActive,
  modalFromParams,
  postTitle,
  proPanelState,
  proPrices,
  searchWords,
  weekKey,
  withoutModalParams,
  type RankedBrand,
} from "./shell-rules";

const brand = (id: string, rp: number, upvotes = 0, businessName = id): RankedBrand => ({ id, handle: id, businessName, logoUrl: null, rp, upvotes });

describe("the shell's modal parameters", () => {
  it("opens the Pro offer, the invitation or the join prompt from the address", () => {
    expect(modalFromParams(new URLSearchParams("offer=pro"))).toBe("pro");
    expect(modalFromParams(new URLSearchParams("invite=1"))).toBe("invite");
    expect(modalFromParams(new URLSearchParams("join=1"))).toBe("join");
    expect(modalFromParams(new URLSearchParams("offer=other&invite=0"))).toBeNull();
  });

  it("takes only those parameters off the address", () => {
    expect(withoutModalParams("?offer=pro&with=acme")).toBe("?with=acme");
    expect(withoutModalParams("?invite=1")).toBe("");
    expect(withoutModalParams("?join=2&topic=SEO")).toBe("?join=2&topic=SEO");
  });
});

describe("the menu's lit item", () => {
  it("follows the address, in every language", () => {
    expect(activeMenuKey("/network")).toBe("feed");
    expect(activeMenuKey("/it/network/explore")).toBe("explore");
    expect(activeMenuKey("/network/challenges")).toBe("reputation");
    expect(activeMenuKey("/network/link")).toBe("verify");
    expect(activeMenuKey("/network/profile")).toBe("edit");
    expect(activeMenuKey("/@my-shop", "my-shop")).toBe("profile");
    expect(activeMenuKey("/@someone", "my-shop")).toBe("none");
    expect(activeMenuKey("/network/pro")).toBe("none");
  });

  it("lights the phone bar's items", () => {
    expect(mobileActive("/de/network", null)).toBe("feed");
    expect(mobileActive("/network/reputation", null)).toBe("reputation");
    expect(mobileActive("/@my-shop", "my-shop")).toBe("profile");
    expect(mobileActive("/network/messages", "my-shop")).toBeNull();
  });
});

describe("the dashboard bell", () => {
  it("shows nothing at zero and 9+ past nine", () => {
    expect(bellBadge(0)).toBeNull();
    expect(bellBadge(4)).toBe("4");
    expect(bellBadge(9)).toBe("9");
    expect(bellBadge(10)).toBe("9+");
  });
});

describe("the retired Network addresses", () => {
  it("sends settings to the feed and the old sections to Explore", () => {
    expect(canonicalNetworkPath("/network/settings")).toBe("/network");
    expect(canonicalNetworkPath("/network/settings/privacy")).toBe("/network");
    expect(canonicalNetworkPath("/network/leaderboard")).toBe("/network/explore");
    expect(canonicalNetworkPath("/network/launches/today")).toBe("/network/explore");
    expect(canonicalNetworkPath("/network/discovery")).toBe("/network/explore");
    expect(canonicalNetworkPath("/network/opportunities")).toBeNull();
    expect(canonicalNetworkPath("/network/credits")).toBeNull();
  });

  it("is in next.config's permanent redirects, in every language", () => {
    const redirects = networkRedirects();
    expect(redirects).toContainEqual({ source: "/network/settings/:path*", destination: "/network", permanent: true });
    expect(redirects).toContainEqual({ source: "/:locale(es|fr|it|de|ro)/network/:section(leaderboard|launches)", destination: "/:locale/network/explore", permanent: true });
    // Business Discovery (removed on 19 Dec 2026).
    expect(redirects).toContainEqual({ source: "/network/discovery", destination: "/network/explore", permanent: true });
    expect(redirects).toContainEqual({ source: "/:locale(es|fr|it|de|ro)/network/discovery", destination: "/:locale/network/explore", permanent: true });
    expect(redirects.some((rule) => rule.source.includes("credits"))).toBe(false);
  });
});

describe("the Network Pro panel", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  it("offers Pro to a Free profile", () => {
    expect(proPanelState({ pro: false, source: null, until: null }, null, now)).toEqual({ kind: "free" });
  });
  it("names a paid membership's billing", () => {
    expect(proPanelState({ pro: true, source: "membership", until: null }, { interval: "year", provider: "stripe", currentPeriodEnd: null }, now)).toEqual({ kind: "membership", interval: "year" });
    expect(proPanelState({ pro: true, source: "membership", until: null }, { interval: "month", provider: "paypal", currentPeriodEnd: null }, now)).toEqual({ kind: "membership", interval: "month" });
  });
  it("counts a reward's days left, never 0 while it runs", () => {
    const end = new Date("2026-12-08T10:00:00Z");
    expect(proPanelState({ pro: true, source: "membership", until: end }, { interval: "month", provider: "reward", currentPeriodEnd: end }, now)).toEqual({ kind: "reward", daysLeft: 3 });
    expect(proPanelState({ pro: true, source: "membership", until: now }, { interval: "month", provider: "reward", currentPeriodEnd: now }, now)).toEqual({ kind: "reward", daysLeft: 1 });
  });
  it("says Pro comes with the plan or the team", () => {
    expect(proPanelState({ pro: true, source: "plan", until: null }, null, now)).toEqual({ kind: "plan" });
    expect(proPanelState({ pro: true, source: "team", until: null }, null, now)).toEqual({ kind: "team" });
  });
  it("prices the offer from pay-config (EUR 9 / EUR 79: 6.58 a month, save 27%, EUR 29)", () => {
    expect(proPrices()).toEqual({ monthCents: 900, yearCents: 7900, yearPerMonthCents: 658, savePercent: 27, saveCents: 2900 });
  });
});

describe("your brand in the ranking", () => {
  it("orders by reputation, then upvotes, then name", () => {
    const list = [brand("c", 10, 1, "Cee"), brand("a", 50), brand("b", 10, 5, "Bee"), brand("d", 10, 1, "Aa")].sort(compareBrands);
    expect(list.map((item) => item.id)).toEqual(["a", "b", "d", "c"]);
  });
  it("adds the member's own row with its position when outside the top 3", () => {
    const top = [brand("a", 50), brand("b", 40), brand("c", 30)];
    const rows = brandRankingRows(top, brand("me", 5), 17);
    expect(rows.map((row) => [row.brand.id, row.position, row.mine])).toEqual([
      ["a", 1, false],
      ["b", 2, false],
      ["c", 3, false],
      ["me", 17, true],
    ]);
  });
  it("marks the member's row inside the top 3 without repeating it", () => {
    const rows = brandRankingRows([brand("a", 50), brand("me", 40)], brand("me", 40), null);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ position: 2, mine: true });
  });
  it("shows a hidden profile's row without a position", () => {
    expect(brandRankingRows([brand("a", 1)], brand("me", 0), null).at(-1)).toMatchObject({ position: null, mine: true });
  });
});

describe("search", () => {
  it("splits the query into at most 6 safe words", () => {
    expect(searchWords("  Photo  #Studio 100%_off ")).toEqual(["photo", "studio", "100", "off"]);
    expect(searchWords("")).toEqual([]);
    expect(searchWords("a b c d e f g h")).toHaveLength(6);
  });
  it("needs every word, like the design", () => {
    expect(matchesAll("Image Studio · Photography", ["image", "photo"])).toBe(true);
    expect(matchesAll("Image Studio", ["image", "video"])).toBe(false);
    expect(matchesAll("anything", [])).toBe(false);
  });
  it("titles a post by its first line", () => {
    expect(postTitle("Launch day!\nMore text")).toBe("Launch day!");
    expect(postTitle("x".repeat(120))).toHaveLength(90);
  });
});

describe("topics", () => {
  it("cleans a ?topic= value", () => {
    expect(cleanTopic("#SEO")).toBe("SEO");
    expect(cleanTopic("Growth hacking!")).toBe("Growthhacking");
    expect(cleanTopic("x".repeat(50))).toHaveLength(30);
  });
});

describe("invitations", () => {
  const link = "https://www.repget.com/network/join/my-shop";
  it("opens each channel with the link (design shareInvite)", () => {
    expect(inviteShareUrl("gmail", link, "Join me", "Join me on RepGet Network")).toBe(
      `https://mail.google.com/mail/?view=cm&fs=1&su=Join%20me%20on%20RepGet%20Network&body=${encodeURIComponent(`Join me\n\n${link}`)}`,
    );
    expect(inviteShareUrl("linkedin", link, "x", "y")).toBe(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`);
    expect(inviteShareUrl("whatsapp", link, "Join me", "y")).toBe(`https://wa.me/?text=${encodeURIComponent(`Join me\n${link}`)}`);
  });
});

describe("the weekly report's week", () => {
  it("is the Monday that starts the UTC week", () => {
    expect(weekKey(new Date("2026-12-07T08:50:00Z"))).toBe("2026-12-07");
    expect(weekKey(new Date("2026-12-13T23:59:00Z"))).toBe("2026-12-07");
    expect(weekKey(new Date("2026-12-05T12:00:00Z"))).toBe("2026-11-30");
  });
});
