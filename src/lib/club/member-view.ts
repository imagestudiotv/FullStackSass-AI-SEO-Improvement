import { LOCALES, type Locale } from "@/lib/i18n/config";

import { NETWORK_SCREENS, type NetworkScreen } from "./network-screens";

/**
 * The design's member view (shell(): a signed-in member sees the Network's
 * feed, Explore, Trending, profiles and discussions inside the dashboard,
 * not in the public site's frame). The public addresses stay the same; the
 * proxy (src/proxy.ts) rewrites them, for a request that carries a session
 * cookie, to one internal route under the app's layout
 * (app/(site)/(app)/network-in-app/[lang]/[[...rest]]), which tells
 * NetworkShell to draw the dashboard variant (components/network/member-view-state.ts).
 *
 * Visitors, crawlers and cached pages never reach it: no cookie, no rewrite.
 */
export const MEMBER_VIEW_PREFIX = "/network-in-app";

export type MemberViewRoute =
  | { kind: "feed"; locale: Locale }
  | { kind: "explore"; locale: Locale }
  | { kind: "trending"; locale: Locale }
  // RepGet Impact's public reports (docs/impact.md), in the Network's frame.
  | { kind: "impact"; locale: Locale }
  | { kind: NetworkScreen; locale: Locale }
  | { kind: "profile"; locale: Locale; handle: string }
  | { kind: "post"; locale: Locale; id: string };

const SEGMENT = /^[^/]+$/;

/** The redesign's screens, each at /network/<name>. */
function isScreen(name: string): name is NetworkScreen {
  return Object.hasOwn(NETWORK_SCREENS, name);
}

/** Which public Network page an address is (with or without a language prefix), or null. */
export function memberViewRoute(pathname: string): MemberViewRoute | null {
  let path = pathname.replace(/\/+$/, "") || "/";
  let locale: Locale = "en";
  const first = path.split("/")[1] ?? "";
  if (first !== "en" && (LOCALES as readonly string[]).includes(first)) {
    locale = first as Locale;
    path = path.slice(first.length + 1) || "/";
  }
  if (path === "/network") return { kind: "feed", locale };
  if (path === "/network/explore") return { kind: "explore", locale };
  if (path === "/network/trending") return { kind: "trending", locale };
  if (path === "/network/impact") return { kind: "impact", locale };
  const screen = path.match(/^\/network\/([a-z]+)$/)?.[1];
  if (screen && isScreen(screen)) return { kind: screen, locale };
  const profile = path.match(/^\/(?:@|network\/u\/)([^/]+)$/);
  if (profile && SEGMENT.test(profile[1])) return { kind: "profile", locale, handle: profile[1] };
  const post = path.match(/^\/post\/([^/]+)$/);
  if (post) return { kind: "post", locale, id: post[1] };
  return null;
}

/** The internal address the proxy rewrites a member's request to. */
export function memberViewTarget(route: MemberViewRoute): string {
  const base = `${MEMBER_VIEW_PREFIX}/${route.locale}`;
  if (route.kind === "feed") return base;
  if (route.kind === "explore") return `${base}/explore`;
  if (route.kind === "trending") return `${base}/trending`;
  if (route.kind === "profile") return `${base}/u/${route.handle}`;
  if (route.kind === "post") return `${base}/post/${route.id}`;
  return `${base}/${route.kind}`;
}

/** The internal route's segments back to the page (null: not one of ours). */
export function parseMemberView(lang: string, rest: string[] | undefined): MemberViewRoute | null {
  if (!(LOCALES as readonly string[]).includes(lang)) return null;
  const locale = lang as Locale;
  const parts = rest ?? [];
  if (parts.length === 0) return { kind: "feed", locale };
  if (parts.length === 1 && parts[0] === "explore") return { kind: "explore", locale };
  if (parts.length === 1 && parts[0] === "trending") return { kind: "trending", locale };
  if (parts.length === 1 && parts[0] === "impact") return { kind: "impact", locale };
  if (parts.length === 1 && isScreen(parts[0])) return { kind: parts[0], locale };
  if (parts.length === 2 && parts[0] === "u") return { kind: "profile", locale, handle: decodeURIComponent(parts[1]) };
  if (parts.length === 2 && parts[0] === "post") return { kind: "post", locale, id: decodeURIComponent(parts[1]) };
  return null;
}

/**
 * A stale session cookie on a public Network page (Daniel, 2026-12-08: in
 * Edge and Opera the Network sent him to sign-in). The proxy only sees that
 * a session cookie exists, so it rewrites to the member view; the app
 * layout then finds no session. Instead of sign-in, that request goes
 * through PUBLIC_VIEW_RESET_PATH, which clears the session cookies and
 * returns to the public page; PUBLIC_VIEW_COOKIE (a minute) stops the proxy
 * rewriting meanwhile, so a cookie the browser keeps anyway can never loop.
 */
export const PUBLIC_VIEW_RESET_PATH = "/network/signed-out";
export const PUBLIC_VIEW_COOKIE = "rgn_public";
export const PUBLIC_VIEW_COOKIE_MAX_AGE = 60;

/** The public Network page a path (and query) names, as a safe same-site path; null when it is not one. */
export function publicNetworkReturn(here: string | null | undefined): string | null {
  const value = String(here ?? "");
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  const [path] = value.split(/[?#]/);
  return memberViewRoute(path) ? value : null;
}

/** Where a public Network page sends a request whose session cookie no longer works. */
export function publicViewResetHref(here: string): string {
  return `${PUBLIC_VIEW_RESET_PATH}?to=${encodeURIComponent(here)}`;
}

/** Whether a cookie is one of the session's (Better Auth: better-auth.* or better-auth-*, with __Secure- in production). */
export function isSessionCookieName(name: string): boolean {
  return /^(__Secure-|__Host-)?better-auth[.-]/.test(name);
}
