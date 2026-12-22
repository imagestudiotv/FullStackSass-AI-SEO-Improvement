import { mentionsToPlain } from "./mention-rules";
import { CLUB_PRODUCTS } from "./pay-config";

/**
 * The Network shell's rules (design repget-network-rewards-edition.html:
 * shell, navGroups, dashboardHeader, memberProPanel, networkProModal,
 * rankingProfiles, brandRankingPanel, searchResults, canonicalNetworkPath).
 * Pure and browser-safe: the menu, the rail cards, the search and the
 * redirects all read them, the tests pin them.
 */

/* ------------------------------------------------------------------------- */
/* Navigation                                                                */
/* ------------------------------------------------------------------------- */

/** The modals any Network page opens from a URL parameter or a button (the cross-stream contract). */
export type NetworkModal = "pro" | "invite" | "join" | "search" | "policy";

/** ?offer=pro, ?invite=1, ?join=1 -> the modal to open on arrival (null: none). */
export function modalFromParams(params: { get(name: string): string | null }): NetworkModal | null {
  if (params.get("offer") === "pro") return "pro";
  if (params.get("invite") === "1") return "invite";
  if (params.get("join") === "1") return "join";
  return null;
}

/** The same parameters taken off an address once their modal is open (so a reload does not reopen it). */
export function withoutModalParams(search: string): string {
  const params = new URLSearchParams(search);
  if (params.get("offer") === "pro") params.delete("offer");
  if (params.get("invite") === "1") params.delete("invite");
  if (params.get("join") === "1") params.delete("join");
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** A localized Network path without its language prefix ("/it/network/trending" -> "/network/trending"). */
export function stripLocale(pathname: string): string {
  return pathname.replace(/^\/(es|fr|it|de|ro)(?=\/|$)/, "") || "/";
}

/**
 * Which menu item a Network address lights (design activeNav). The keys are
 * the menu's: feed, explore, meet, opportunities, search, rankings, trending, profile, edit, reputation, saved,
 * messages, notifications, analytics, promote, verify, credits. Pages
 * reached from another item light that item (challenges -> reputation,
 * link -> verify, pro and showcase -> none: they are reached from the Pro panel).
 */
export function activeMenuKey(pathname: string, ownHandle: string | null = null): string {
  const path = stripLocale(pathname).replace(/\/+$/, "") || "/";
  if (path === "/network") return "feed";
  if (path === "/network/explore") return "explore";
  if (path === "/network/trending") return "trending";
  // The redesign's screens light their own item.
  const screen = path.match(/^\/network\/(meet|opportunities|search|rankings)$/);
  if (screen) return screen[1];
  if (path === "/network/profile") return "edit";
  if (ownHandle && (path === `/@${ownHandle}` || path === `/network/u/${ownHandle}`)) return "profile";
  const direct: Record<string, string> = {
    "/network/reputation": "reputation",
    "/network/challenges": "reputation",
    "/network/saved": "saved",
    "/network/messages": "messages",
    "/network/notifications": "notifications",
    "/network/analytics": "analytics",
    "/network/promote": "promote",
    "/network/verify": "verify",
    "/network/link": "verify",
    "/network/credits": "credits",
  };
  return direct[path] ?? "none";
}

/** The phone bar's lit item (design mobile-nav: Feed, Explore, Create, Reputation, Profile). */
export function mobileActive(pathname: string, ownHandle: string | null): "feed" | "explore" | "reputation" | "profile" | null {
  const key = activeMenuKey(pathname, ownHandle);
  if (key === "feed" || key === "explore" || key === "reputation") return key;
  if (key === "profile") return "profile";
  return null;
}

/** The dashboard bell's badge (design dashboardHeader): nothing at 0, "9+" past nine. */
export function bellBadge(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > 9 ? "9+" : String(Math.floor(count));
}

/* ------------------------------------------------------------------------- */
/* Redirects (design canonicalNetworkPath)                                   */
/* ------------------------------------------------------------------------- */

/**
 * Where an old or retired Network address goes: settings -> the feed,
 * leaderboard / launches / discovery -> Explore. Null: it stays. (/network/opportunities
 * is a page again since the redesign of 16 Dec 2026.)
 * (/network/credits stays: the promo wallet is separate - Daniel.)
 */
export function canonicalNetworkPath(path: string): string | null {
  if (path === "/network/settings" || path.startsWith("/network/settings/")) return "/network";
  if (/^\/network\/(leaderboard|launches|discovery)(?:\/|$)/.test(path)) return "/network/explore";
  return null;
}

/* ------------------------------------------------------------------------- */
/* Network Pro panel and offer                                               */
/* ------------------------------------------------------------------------- */

export type ProPanelState =
  | { kind: "free" }
  | { kind: "membership"; interval: "month" | "year" }
  | { kind: "reward"; daysLeft: number }
  | { kind: "plan" }
  | { kind: "team" };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * What the member's Pro panel says (design memberProPanel): the offer for a
 * Free profile; "Annual plan" / "Monthly plan" for a paid membership; "Free
 * reward access · N days left · No renewal" for a reward membership (the
 * engagement rewards' 7 days); RepGet's plan or team otherwise.
 */
export function proPanelState(
  state: { pro: boolean; source: "team" | "plan" | "membership" | null; until: Date | null },
  membership: { interval: string; provider: string; currentPeriodEnd: Date | null } | null,
  now: Date = new Date(),
): ProPanelState {
  if (!state.pro) return { kind: "free" };
  if (state.source === "team") return { kind: "team" };
  if (state.source === "plan") return { kind: "plan" };
  if (membership?.provider === "reward") {
    const end = membership.currentPeriodEnd ?? state.until;
    const daysLeft = end ? Math.max(1, Math.ceil((end.getTime() - now.getTime()) / DAY_MS)) : 1;
    return { kind: "reward", daysLeft };
  }
  return { kind: "membership", interval: membership?.interval === "year" ? "year" : "month" };
}

/** The Pro offer's prices (design networkProModal: EUR 9 / EUR 79, "Save 27%", "EUR 6.58/mo", "Save EUR 29 per year"), from pay-config. */
export function proPrices(): { monthCents: number; yearCents: number; yearPerMonthCents: number; savePercent: number; saveCents: number } {
  const monthCents = CLUB_PRODUCTS.pro_month.cents;
  const yearCents = CLUB_PRODUCTS.pro_year.cents;
  const twelve = monthCents * 12;
  return {
    monthCents,
    yearCents,
    yearPerMonthCents: Math.round(yearCents / 12),
    savePercent: twelve > 0 ? Math.round(((twelve - yearCents) / twelve) * 100) : 0,
    saveCents: Math.max(0, twelve - yearCents),
  };
}

/* ------------------------------------------------------------------------- */
/* Rankings                                                                   */
/* ------------------------------------------------------------------------- */

export type RankedBrand = { id: string; handle: string; businessName: string; logoUrl: string | null; rp: number; upvotes: number };

/** The all-time reputation order (design rankingProfiles): reputation, then profile upvotes, then name. */
export function compareBrands(a: RankedBrand, b: RankedBrand): number {
  return b.rp - a.rp || b.upvotes - a.upvotes || a.businessName.localeCompare(b.businessName) || a.id.localeCompare(b.id);
}

/**
 * "Your brand in the ranking" (design brandRankingPanel): the top 3 with
 * their positions, plus the member's own row (position from the full order)
 * when it is outside them. `position` null: the member is not ranked (a
 * hidden profile) and shows "–".
 */
export function brandRankingRows(top: RankedBrand[], mine: RankedBrand | null, minePosition: number | null): { brand: RankedBrand; position: number | null; mine: boolean }[] {
  const rows: { brand: RankedBrand; position: number | null; mine: boolean }[] = top.slice(0, 3).map((brand, index) => ({ brand, position: index + 1, mine: mine !== null && brand.id === mine.id }));
  if (mine && !rows.some((row) => row.mine)) rows.push({ brand: mine, position: minePosition, mine: true });
  return rows;
}

/* ------------------------------------------------------------------------- */
/* Search (design searchResults)                                             */
/* ------------------------------------------------------------------------- */

export const SEARCH_PROFILES_MAX = 20;
export const SEARCH_POSTS_MAX = 15;
export const SEARCH_QUERY_MAX = 80;

/** The query's words, lower-cased, at most 6, each at most 40 characters; empty: nothing to search. */
export function searchWords(query: string | null | undefined): string[] {
  return String(query ?? "")
    .slice(0, SEARCH_QUERY_MAX)
    .toLowerCase()
    .replace(/[%_\\]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^#/, "").slice(0, 40))
    .filter(Boolean)
    .slice(0, 6);
}

/** Every word appears somewhere in the text (design: words.every(w => text.includes(w))). */
export function matchesAll(text: string, words: string[]): boolean {
  const haystack = text.toLowerCase();
  return words.length > 0 && words.every((word) => haystack.includes(word));
}

/** A post's title for a search row: its first line, cut at 90 characters. */
export function postTitle(body: string): string {
  const first = mentionsToPlain(String(body ?? "")).trim().split(/\n/)[0]?.trim() ?? "";
  return first.length > 90 ? `${first.slice(0, 89).trimEnd()}…` : first;
}

/* ------------------------------------------------------------------------- */
/* Topics                                                                     */
/* ------------------------------------------------------------------------- */

/** A ?topic= value as the trending page uses it: no "#", letters/digits/_/- only, at most 30. */
export function cleanTopic(raw: string | null | undefined): string {
  return String(raw ?? "")
    .trim()
    .replace(/^#/, "")
    .replace(/[^\p{L}\p{N}_-]/gu, "")
    .slice(0, 30);
}

/* ------------------------------------------------------------------------- */
/* Invitations (design shareInvite)                                          */
/* ------------------------------------------------------------------------- */

export const INVITE_CHANNELS = ["gmail", "facebook", "x", "linkedin", "whatsapp"] as const;
export type InviteChannel = (typeof INVITE_CHANNELS)[number];

/** The share address of an invitation link on each channel (design shareInvite). */
export function inviteShareUrl(channel: InviteChannel, link: string, message: string, subject: string): string {
  const u = encodeURIComponent(link);
  switch (channel) {
    case "gmail":
      return `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${message}\n\n${link}`)}`;
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
    case "x":
      return `https://twitter.com/intent/tweet?url=${u}&text=${encodeURIComponent(message)}`;
    case "linkedin":
      return `https://www.linkedin.com/sharing/share-offsite/?url=${u}`;
    case "whatsapp":
      return `https://wa.me/?text=${encodeURIComponent(`${message}\n${link}`)}`;
  }
}

/* ------------------------------------------------------------------------- */
/* Weekly report                                                              */
/* ------------------------------------------------------------------------- */

/** The Monday (UTC) that starts the week of `now`, as YYYY-MM-DD: the weekly report's once-per-week key. */
export function weekKey(now: Date): string {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const offset = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - offset * DAY_MS).toISOString().slice(0, 10);
}
