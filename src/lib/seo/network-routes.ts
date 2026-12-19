/**
 * The Network's address rules for next.config.ts (docs/network.md).
 *
 * REWRITES. /@<handle> is a profile. A folder named "@x" is a parallel-route
 * slot in this Next.js, so the page lives at app/(marketing)/network/u/[handle]
 * and /@<handle> is rewritten to it before the filesystem is looked at
 * (beforeFiles), in every language (/it/@<handle> ->
 * /it/network/u/<handle>).
 *
 * REDIRECTS (permanent). The customer directory moved into the Network
 * (Daniel, 2026-12-04: "https://www.repget.com/discover url now becomes
 * https://www.repget.com/network/explore"; "/discover/image-studio become
 * /@image-studio"): /discover -> /network/explore, /discover/<slug> ->
 * /@<slug>. The backfill gives each Customer Stories business its story's
 * address as its handle, so the old links land on the same business.
 *
 * The design's retired Network addresses (canonicalNetworkPath), permanent
 * too: /network/settings and below -> the feed; /network/leaderboard,
 * /network/launches and below -> Explore; /network/discovery -> Explore (removed on 19 Dec 2026). (/network/opportunities is a page
 * again since the redesign of 16 Dec 2026: Business Opportunities.)
 * /network/credits stays: the promo wallet is separate (Daniel).
 *
 * Imported by next.config.ts, so: no "@/" imports. The languages are written
 * out (network-routes.test.ts checks them against PREFIXED_LOCALES).
 */

export const NETWORK_ROUTE_LOCALES = ["es", "fr", "it", "de", "ro"] as const;

const HANDLE = ":handle([A-Za-z0-9][A-Za-z0-9-]{1,59})";

export function networkRewrites() {
  const locales = NETWORK_ROUTE_LOCALES.join("|");
  return [
    { source: `/@${HANDLE}`, destination: "/network/u/:handle" },
    { source: `/:locale(${locales})/@${HANDLE}`, destination: "/:locale/network/u/:handle" },
  ];
}

/** The design's retired Network sections and where they went (lib/club/shell-rules.ts canonicalNetworkPath). */
const RETIRED = [
  { source: "/network/settings", destination: "/network" },
  { source: "/network/settings/:path*", destination: "/network" },
  // Business Discovery (Daniel, 19 Dec 2026: too similar to Explore Businesses).
  { source: "/network/discovery", destination: "/network/explore" },
  { source: "/network/discovery/:path*", destination: "/network/explore" },
  { source: "/network/:section(leaderboard|launches)", destination: "/network/explore" },
  { source: "/network/:section(leaderboard|launches)/:path*", destination: "/network/explore" },
];

export function networkRedirects() {
  const locales = NETWORK_ROUTE_LOCALES.join("|");
  return [
    { source: "/discover", destination: "/network/explore", permanent: true },
    { source: `/:locale(${locales})/discover`, destination: "/:locale/network/explore", permanent: true },
    { source: "/discover/:slug", destination: "/@:slug", permanent: true },
    { source: `/:locale(${locales})/discover/:slug`, destination: "/:locale/@:slug", permanent: true },
    ...RETIRED.flatMap(({ source, destination }) => [
      { source, destination, permanent: true },
      { source: `/:locale(${locales})${source}`, destination: `/:locale${destination}`, permanent: true },
    ]),
  ];
}
