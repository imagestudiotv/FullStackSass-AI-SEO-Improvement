import { randomBytes } from "node:crypto";
import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

import { adsenseConfig, isBlogPath, isNetworkPath } from "./lib/ads/adsense-config";
import { REQUEST_PATH_HEADER } from "./lib/auth/next";
import { memberViewRoute, memberViewTarget, PUBLIC_VIEW_COOKIE } from "./lib/club/member-view";
import { rewardedAdsConfig } from "./lib/earn/rewarded-ads-config";
import { contentSecurityPolicy, cspHeaderName, cspIntegrations, cspMode } from "./lib/security-headers";

let warned = false;

/**
 * The CSP mode this build was made with. next.config.ts inlines it
 * (env.REPGET_CSP_MODE), and wrote the same mode into the cached pages'
 * headers, so dynamic and static pages always agree. Outside a Next build
 * (tests) it is unset and CSP_MODE is read instead.
 */
export function effectiveCspMode(built: string | undefined, runtime: string | undefined): ReturnType<typeof cspMode> {
  if (!built) return cspMode(runtime);
  const mode = cspMode(built);
  if (runtime !== undefined && runtime.trim() !== "" && runtime.trim() !== mode && !warned) {
    warned = true;
    console.error(`CSP_MODE is "${runtime.trim()}" at runtime but the build used "${mode}"; the build's mode applies. Rebuild to change it.`);
  }
  return mode;
}

/**
 * Dynamic routes only: the application and auth pages, and the public pages
 * that are rendered per request anyway and show stored or third-party
 * content - blog posts (sanitised HTML), the free tools and the audit (what a
 * crawled site returned). Prerendered/ISR pages stay cacheable on the
 * baseline policy; `npm run check:csp-routes` fails the build check if any
 * page matched here is ever prerendered.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  // The page being rendered or posted to, so an ended session comes back here
  // after sign-in (lib/auth/sign-in-redirect.ts). Always overwritten - never a
  // value the caller sent. In development too: only the CSP is production-only.
  headers.set(REQUEST_PATH_HEADER, `${request.nextUrl.pathname}${request.nextUrl.search}`);
  // The design's member view: with a session cookie, a public Network page (feed, Explore, Trending,
  // a profile, a discussion) is drawn inside the dashboard, at the same address (lib/club/member-view.ts).
  // Only the cookie's presence is checked here; the app layout checks the session itself, and a dead
  // one is cleared through /network/signed-out, which also sets PUBLIC_VIEW_COOKIE for a minute so a
  // cookie the browser keeps anyway cannot bounce between the two (lib/club/member-view.ts).
  const member = getSessionCookie(request) && !request.cookies.has(PUBLIC_VIEW_COOKIE) ? memberViewRoute(request.nextUrl.pathname) : null;
  const forward = () =>
    member
      ? NextResponse.rewrite(new URL(`${memberViewTarget(member)}${request.nextUrl.search}`, request.url), { request: { headers } })
      : NextResponse.next({ request: { headers } });
  if (process.env.NODE_ENV !== "production") return forward();
  const nonce = randomBytes(24).toString("base64");
  // Written out so Next inlines each one at build, as in the browser bundles.
  const integrations = cspIntegrations({
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    NEXT_PUBLIC_CRISP_WEBSITE_ID: process.env.NEXT_PUBLIC_CRISP_WEBSITE_ID,
    NEXT_PUBLIC_GA4_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID,
    NEXT_PUBLIC_GTM_ID: process.env.NEXT_PUBLIC_GTM_ID,
    NEXT_PUBLIC_META_PIXEL_ID: process.env.NEXT_PUBLIC_META_PIXEL_ID,
    NEXT_PUBLIC_BRANDFETCH_CLIENT_ID: process.env.NEXT_PUBLIC_BRANDFETCH_CLIENT_ID,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });
  // Google Publisher Tag, for "Watch an ad to earn credits": on that page only, and only while it is on.
  const rewardedAds = request.nextUrl.pathname === "/earn-credits" && rewardedAdsConfig(process.env).enabled;
  // AdSense: on the blog's pages (articles are reached from its index by client navigation), only while the publisher is configured (lib/ads/adsense-config.ts).
  const adsense = (isBlogPath(request.nextUrl.pathname) || isNetworkPath(request.nextUrl.pathname)) && adsenseConfig({ NEXT_PUBLIC_ADSENSE_CLIENT: process.env.NEXT_PUBLIC_ADSENSE_CLIENT }).client !== null;
  const policy = contentSecurityPolicy({ ...integrations, rewardedAds, adsense }, nonce);
  // Never trust a nonce or CSP supplied by a caller. Next reads the request
  // policy to nonce its framework scripts, including in report-only mode.
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  headers.delete("Content-Security-Policy-Report-Only");
  const response = forward();
  const mode = effectiveCspMode(process.env.REPGET_CSP_MODE, process.env.CSP_MODE);
  // One policy per response: the baseline next.config.ts adds is replaced, not doubled.
  response.headers.delete(cspHeaderName(mode === "enforce" ? "report-only" : "enforce"));
  response.headers.set(cspHeaderName(mode), policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/websites/:path*",
    "/dashboard/:path*",
    "/settings/:path*",
    "/billing/:path*",
    // Earn Credits: per member, never prerendered; its rewarded ads need the nonce policy (Google supports GPT only under one).
    "/earn-credits",
    "/website-projects/:path*",
    "/setup/:path*",
    "/tasks/:path*",
    "/onboarding/:path*",
    "/sign-in",
    "/sign-up",
    "/invite/:path*",
    // The lifecycle emails' unsubscribe page: per person, never prerendered.
    "/unsubscribe/:path*",
    "/connect/:path*",
    // The partner portal: per-user, never prerendered.
    "/partner/:path*",
    "/blog/:path*",
    "/:locale/blog/:path*",
    // The customer showcase: rendered per request, with members' comments.
    "/discover/:path*",
    "/:locale/discover/:path*",
    // The Network (docs/network.md): per request (members' posts, counts, the viewer), with the feed's AdSense unit.
    "/network/:path*",
    "/:locale/network/:path*",
    "/@:handle",
    "/:locale/@:handle",
    // A Network post's discussion page (components/network/post-page.tsx).
    "/post/:path*",
    "/:locale/post/:path*",
    // RepGet Impact's public reports (docs/impact.md): numbers read per request, behind a switch.
    "/impact/:path*",
    "/:locale/impact/:path*",
    "/audit",
    "/:locale/audit",
    // An interactive audit report (Dec 12 ticket): one stored report, per request.
    "/audit/report/:path*",
    "/:locale/audit/report/:path*",
    // The growth plan: one visitor's website, per request.
    "/growth-plan",
    "/:locale/growth-plan",
    "/tools/ai-crawler-checker",
    "/tools/keyword-density",
    "/tools/llm-html-checker",
    "/tools/llms-txt-generator",
    "/tools/meta-description-generator",
    "/tools/meta-tag-checker",
    "/tools/robots-checker",
    "/tools/sitemap-checker",
    // The same tools in the other languages (/es/tools/... and so on): also rendered per request.
    "/:locale/tools/ai-crawler-checker",
    "/:locale/tools/keyword-density",
    "/:locale/tools/llm-html-checker",
    "/:locale/tools/llms-txt-generator",
    "/:locale/tools/meta-description-generator",
    "/:locale/tools/meta-tag-checker",
    "/:locale/tools/robots-checker",
    "/:locale/tools/sitemap-checker",
  ],
};
