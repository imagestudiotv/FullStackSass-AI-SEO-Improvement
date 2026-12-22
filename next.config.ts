// The build-time wrapper, from its own entry point since @sentry/nextjs 10.76 (the root export goes in v11).
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

import { isPreviewDeployment, PREVIEW_ROBOTS_HEADER } from "./src/lib/deployment";
import { adsenseConfig } from "./src/lib/ads/adsense-config";
import { cspIntegrations, cspMode, securityHeaders } from "./src/lib/security-headers";
import { partnerLinkRedirects } from "./src/lib/partners/presentation/link-redirect";
import { movedPageRedirects } from "./src/lib/seo/moved-pages";
import { networkRedirects, networkRewrites } from "./src/lib/seo/network-routes";
import { legacyHostRedirects } from "./src/lib/site-url";

/*
  The CSP mode, fixed for this build: enforce unless CSP_MODE=report-only (a
  temporary rollback). A typo fails the build here instead of weakening the
  policy. headers() below writes it into the build; src/proxy.ts gets the
  same value through env, so the two can never disagree.
*/
const CSP_MODE = cspMode(process.env.CSP_MODE);

/*
  The blog's pictures in storage (lib/images/storage.ts), which next/image
  may resize: a post's featured image on its cards and at its top
  (components/blog-cover.tsx). Only the blog's folder of the article-image
  bucket - no customer's pictures, no other site. None without storage.
*/
function blogImagePatterns(): NonNullable<NextConfig["images"]>["remotePatterns"] {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!raw) return [];
  const origin = new URL(raw);
  return [
    {
      protocol: origin.protocol === "http:" ? "http" : "https",
      hostname: origin.hostname,
      port: origin.port,
      pathname: "/storage/v1/object/public/article-images/blog/posts/**",
      search: "",
    },
  ];
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: blogImagePatterns(),
  },

  env: {
    REPGET_CSP_MODE: CSP_MODE,
  },

  /*
    No "X-Powered-By: Next.js" on responses rendered per request (the live
    check of 2026-10-13 found it on the tools and the audit, not on cached
    pages). It only advertises the framework to anyone probing for one.
  */
  poweredByHeader: false,

  /*
    Videos (lib/video/render.ts): the templates bundled at build
    (scripts/remotion-bundle.mjs) ship with the background jobs' function,
    which hands them to the render machine. Remotion's renderer and bundler
    are for local renders only - on Vercel the video is made on a Vercel
    Sandbox - so their native binaries and webpack stay out of the function.
    Not bundled: they load native code and files at run time.
  */
  serverExternalPackages: ["@remotion/renderer", "@remotion/bundler", "@remotion/vercel", "@vercel/sandbox"],
  outputFileTracingIncludes: {
    "/api/inngest": ["./.remotion-bundle/**/*"],
    // Share picture of an interactive audit report: dynamic, reads these at run time (lib/audit/interactive/og-assets.ts).
    "/api/audit/report/[id]/og": ["./brand/fonts/Inter-ExtraBold-ascii.ttf", "./public/images/repget-logo-light.png"],
    // Monthly banner pictures: next/og's Geist, read and drawn without kerning (lib/monthly-banner/image.tsx).
    "/api/monthly-banners/**": ["./node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf"],
  },
  outputFileTracingExcludes: {
    "/api/inngest": ["node_modules/@remotion/bundler/**", "node_modules/@remotion/compositor-*/**", "node_modules/@remotion/studio/**", "node_modules/@remotion/studio-*/**"],
  },

  /*
    Search engines and link previews get a page's title, description,
    canonical and Open Graph tags in the initial HTML <head> (client,
    2026-10-08). Next already waits for the metadata, instead of streaming
    it, for the bots in its own list - repeated here - but leaves out
    Googlebot, which runs JavaScript; Googlebot is added. People still get
    streamed metadata, so the app's loading screens are not held back.
    Pinterest is added too (2026-10-09): its site check and its pins read the
    head like the other link previews do.
    The SEO auditors and AI search crawlers are added too (2026-11-13):
    Ahrefs' audit and GPTBot/ClaudeBot/PerplexityBot read the HTML as sent,
    and on the dynamic blog pages they could get the title, description,
    canonical and hreflang streamed after </head> (live audit).
  */
  htmlLimitedBots:
    /Googlebot|Pinterest|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|AhrefsBot|AhrefsSiteAudit|SemrushBot|GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-SearchBot|Claude-User|PerplexityBot|Perplexity-User/i,
  reactCompiler: true,

  experimental: {
    /*
      Server Actions posted from the bare brand domain (client, 2026-12-04:
      logs showed blog-page actions from https://repget.com aborted with
      "origin does not match host"). repget.com redirects to www, but a page
      already open there - or served before the redirect - posts with that
      Origin. Next always allows the request's own host, so previews and
      local development keep working without being listed here.
    */
    serverActions: {
      allowedOrigins: ["repget.com", "www.repget.com"],
    },
  },

  compiler: {
    /*
      Strips the Sentry SDK's debug logging from every bundle. Sentry's own
      bundleSizeOptimizations option sets this flag only for webpack builds,
      and this project builds with Turbopack, so it is set here instead.
      Safe because every Sentry.init in the app has debug: false.

      A boolean, not the string "false": Next JSON-encodes each value, so
      "false" became the string literal "false" in the bundle - truthy - and
      the debug code stayed in.
    */
    define: {
      __SENTRY_DEBUG__: false,
    },
  },

  /**
   * Pages on the pre-repget.com address go to the same path on the canonical
   * one; /api stays where it is for webhooks and older plugins. The rule and
   * its reasons live beside the address in src/lib/site-url.ts.
   */
  async redirects() {
    // Removed pages, for good, to the page that replaced them: src/lib/seo/moved-pages.ts. Before the
    // partner rule, so /publishers?ref=<name> first moves to /partners and the click is counted there.
    // Partner links (?ref=<name> on any public page): src/lib/partners/presentation/link-redirect.ts.
    // The customer directory moved into the Network (src/lib/seo/network-routes.ts), before the partner rule like the moved pages.
    return [...legacyHostRedirects(), ...movedPageRedirects(), ...networkRedirects(), ...partnerLinkRedirects()];
  },

  /**
   * Network profiles at /@<handle> (src/lib/seo/network-routes.ts): "@"
   * folders are parallel-route slots, so the page is /network/u/[handle] and
   * this maps the public address onto it before the filesystem is checked.
   */
  async rewrites() {
    return { beforeFiles: networkRewrites(), afterFiles: [], fallback: [] };
  },

  /**
   * Security headers on every response: HSTS, nosniff, referrer policy,
   * permissions policy, frame protection, and the CSP - enforced, allowing
   * only the integrations this build has (src/lib/security-headers.ts).
   * Dynamic routes receive the stricter nonce policy in src/proxy.ts.
   */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...securityHeaders({
            production: process.env.NODE_ENV === "production",
            // AdSense: static pages link into blog articles, which keep this document's policy (lib/ads/adsense-config.ts isBlogPath).
            integrations: { ...cspIntegrations(process.env), adsense: adsenseConfig(process.env).client !== null },
            cspMode: CSP_MODE,
          }),
          /*
            Preview deployments only - never production, even with VERCEL_ENV
            missing - tell search engines to stay out, on every response
            including files and images. See src/lib/deployment.ts.
          */
          ...(isPreviewDeployment() ? [PREVIEW_ROBOTS_HEADER] : []),
        ],
      },
    ];
  },
};

const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: sentryAuthToken,
  silent: !process.env.CI,
  widenClientFileUpload: true,

  /**
   * Without a token (local builds, previews without the secret) skip release
   * creation and source-map upload rather than attempting them and failing.
   *
   * This only affects the build-time upload step. Runtime error capture is
   * configured separately in sentry.*.config.ts and is unaffected.
   *
   * Deliberately no `errorHandler`: upload failures already warn and continue
   * (bundler-plugin-core calls them with throwByDefault=false), while options
   * validation and buildEnd errors are meant to fail the build loudly. An
   * errorHandler would silence those too.
   */
  release: { create: Boolean(sentryAuthToken) },
  sourcemaps: { disable: !sentryAuthToken },

  /*
    The browser SDK is loaded on demand and records errors only
    (src/instrumentation-client.ts). So it has no navigations to name - the
    route manifest only groups browser transactions, and was injected into
    every page's first script - and no onRouterTransitionStart to export,
    which the build would otherwise ask for on every run.
  */
  routeManifestInjection: false,
  suppressOnRouterTransitionStartWarning: true,
});
