import { CALLBACK_URL, safeNext } from "@/lib/auth/next";

/**
 * Where a NEW account goes, and the Network's sign-up marker.
 *
 * The Network's sign-up links carry ?source=network (client, 2026-12-08:
 * "registration only for people with websites or businesses"). A new account
 * made there - by email or by Google - starts at the website step of the
 * Network funnel, never in the Network itself: a Google sign-up from the feed
 * used to land straight in the feed with no website (the feed's ?next= was
 * Google's only callback, with no newUserCallbackURL).
 *
 * Every other ?next= is kept for a new account too: invitations, the growth
 * plan, website projects and the free tools each bring a new account where
 * it was going on purpose, and the dashboard already sends anyone without a
 * website to setup.
 */

export const NETWORK_SOURCE = "network";

/** The Network funnel's first step for a new account. */
export const NETWORK_WEBSITE_STEP = "/onboarding/website?source=network";

/** The Network's home, where signing in from the Network returns to. */
export const NETWORK_HOME = "/network";

/** Whether the query names the Network as where the visitor came from. */
export function isNetworkSource(value: string | null | undefined): boolean {
  return value === NETWORK_SOURCE;
}

/**
 * A page of the Network: /network..., /<locale>/network..., or a public
 * profile at /@handle. Query and hash ignored.
 */
export function isNetworkPath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] ?? "";
  return /^\/(?:[a-z]{2}\/)?network(?:\/|$)/.test(pathname) || /^\/@[^/]/.test(pathname);
}

/**
 * Where to land after signing in: ?next= when it is safe, else the Network
 * for someone who came from it, else the dashboard.
 */
export function signedInPath(rawNext: string | null, network: boolean): string {
  const next = safeNext(rawNext);
  return network && next === CALLBACK_URL ? NETWORK_HOME : next;
}

/**
 * Where a NEW account lands: the Network funnel's website step when it came
 * from the Network (the marker, or a ?next= that is a Network page); else
 * wherever ?next= says, as for anyone.
 */
export function newUserPath(rawNext: string | null, network: boolean): string {
  const next = safeNext(rawNext);
  if (network || isNetworkPath(next)) return NETWORK_WEBSITE_STEP;
  return next;
}

/** The same link with ?source=network added, for the switch between sign-in and sign-up. */
export function withNetworkSource(href: string): string {
  return `${href}${href.includes("?") ? "&" : "?"}source=${NETWORK_SOURCE}`;
}
