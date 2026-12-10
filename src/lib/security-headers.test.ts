import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { PROMO_CLOSED_SCRIPT } from "./promo-banner/closed";
import { THEME_SCRIPT } from "./theme";
import {
  ALL_INTEGRATIONS,
  contentSecurityPolicy,
  cspHeaderName,
  cspIntegrations,
  cspMode,
  cspReportUri,
  GOOGLE_COUNTRY_HOSTS,
  hasTagManager,
  securityHeaders,
  PROMO_CLOSED_SCRIPT_HASH,
  THEME_SCRIPT_HASH,
  type CspIntegrations,
} from "./security-headers";

/**
 * Security headers (client's launch review, 2026-10-03; enforced CSP from the
 * security review, 2026-10-12). These pin what the CSP allows, that it is
 * enforced unless explicitly rolled back, and where it reports.
 */

const DSN = "https://abc123publickey@o4501.ingest.de.sentry.io/4507";
const ALL = ALL_INTEGRATIONS(DSN);
const NONE: CspIntegrations = { crisp: false, googleTag: false, ads: false };
const NONCE = "a".repeat(32);

const header = (list: { key: string; value: string }[], key: string) =>
  list.find((h) => h.key === key)?.value;

/** "name v1 v2; name2 v3" -> { name: ["v1","v2"], name2: ["v3"] } */
function directives(csp: string): Record<string, string[]> {
  return Object.fromEntries(
    csp.split("; ").map((part) => {
      const [name, ...values] = part.split(" ");
      return [name, values];
    }),
  );
}

describe("securityHeaders", () => {
  const prod = securityHeaders({ production: true, integrations: ALL });

  it("sends the standard headers", () => {
    expect(header(prod, "X-Content-Type-Options")).toBe("nosniff");
    expect(header(prod, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(header(prod, "X-Frame-Options")).toBe("SAMEORIGIN");
    expect(header(prod, "Permissions-Policy")).toContain("camera=()");
    expect(header(prod, "Permissions-Policy")).toContain("microphone=()");
  });

  it("sets HSTS without the hard-to-undo includeSubDomains or preload", () => {
    expect(header(prod, "Strict-Transport-Security")).toBe("max-age=63072000");
  });

  it("enforces the CSP by default", () => {
    expect(header(prod, "Content-Security-Policy")).toBeTruthy();
    expect(header(prod, "Content-Security-Policy-Report-Only")).toBeUndefined();
    for (const mode of [undefined, "", " ", "enforce"]) {
      expect(cspMode(mode)).toBe("enforce");
      expect(cspHeaderName(mode)).toBe("Content-Security-Policy");
    }
  });

  it("reports only when explicitly rolled back, and a typo is an error rather than a downgrade", () => {
    const rolledBack = securityHeaders({ production: true, integrations: ALL, cspMode: "report-only" });
    expect(header(rolledBack, "Content-Security-Policy-Report-Only")).toBeTruthy();
    expect(header(rolledBack, "Content-Security-Policy")).toBeUndefined();
    for (const typo of ["enfore", "report_only", "off", "false", "Enforce"]) {
      expect(() => cspHeaderName(typo)).toThrow(/CSP_MODE/);
      expect(() => securityHeaders({ production: true, integrations: ALL, cspMode: typo })).toThrow();
    }
  });

  it("leaves the CSP out in development, where the dev server needs eval", () => {
    const dev = securityHeaders({ production: false, integrations: ALL });
    expect(header(dev, "Content-Security-Policy")).toBeUndefined();
    expect(header(dev, "Content-Security-Policy-Report-Only")).toBeUndefined();
    // Everything else still applies in development.
    expect(header(dev, "X-Frame-Options")).toBe("SAMEORIGIN");
  });
});

describe("cspIntegrations", () => {
  it("allows only what the deployment configures", () => {
    expect(cspIntegrations({})).toEqual({ sentryDsn: undefined, crisp: false, googleTag: false, ads: false, meta: false, brandSearch: false });
    expect(
      cspIntegrations({
        NEXT_PUBLIC_SENTRY_DSN: DSN,
        NEXT_PUBLIC_CRISP_WEBSITE_ID: "11111111-2222-3333-4444-555555555555",
        NEXT_PUBLIC_GA4_MEASUREMENT_ID: "G-ABC123XYZ",
      }),
    ).toEqual({ sentryDsn: DSN, crisp: true, googleTag: true, ads: false, meta: false, brandSearch: false });
    // The Meta Pixel: its digits only.
    expect(cspIntegrations({ NEXT_PUBLIC_META_PIXEL_ID: " 1063151092935473 " })).toMatchObject({ meta: true, googleTag: false });
    expect(cspIntegrations({ NEXT_PUBLIC_META_PIXEL_ID: "fb-123" })).toMatchObject({ meta: false });
    // Brandfetch's company search under the homepage field: on with its client ID.
    expect(cspIntegrations({ NEXT_PUBLIC_BRANDFETCH_CLIENT_ID: " 1idAbC " })).toMatchObject({ brandSearch: true });
    expect(cspIntegrations({ NEXT_PUBLIC_BRANDFETCH_CLIENT_ID: " " })).toMatchObject({ brandSearch: false });
    // A Tag Manager container loads Google's tag too, and the Ads tags.
    expect(cspIntegrations({ NEXT_PUBLIC_GTM_ID: "GTM-AB12CD3" })).toMatchObject({ googleTag: true, ads: true });
    // Not real ids: nothing loads them, so nothing is allowed.
    expect(cspIntegrations({ NEXT_PUBLIC_GA4_MEASUREMENT_ID: "UA-1234", NEXT_PUBLIC_GTM_ID: "nope", NEXT_PUBLIC_CRISP_WEBSITE_ID: " " })).toMatchObject({
      crisp: false,
      googleTag: false,
      ads: false,
    });
  });

  it("lists no third party for a deployment without integrations", () => {
    const bare = contentSecurityPolicy(NONE);
    expect(bare).not.toMatch(/crisp|google|doubleclick|sentry/);
    expect(directives(bare)["script-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    expect(directives(bare)["connect-src"]).toEqual(["'self'"]);
    // The walkthrough video is part of the homepage, not an integration.
    expect(directives(bare)["frame-src"]).toEqual(["'self'", "https://www.youtube-nocookie.com"]);
  });
});

describe("contentSecurityPolicy", () => {
  const csp = directives(contentSecurityPolicy(ALL));

  it("allows scripts from this site, Crisp's client and Google's tag host - exact hosts only", () => {
    expect(csp["script-src"]).toEqual([
      "'self'",
      "'unsafe-inline'",
      "https://client.crisp.chat",
      "https://www.googletagmanager.com",
      "https://www.googleadservices.com",
      "https://googleads.g.doubleclick.net",
      "https://www.google.com",
      "https://tagassistant.google.com",
      "https://connect.facebook.net",
    ]);
    expect(csp["style-src"]).toEqual(["'self'", "'unsafe-inline'", "https://client.crisp.chat"]);
  });

  it("never allows eval, a wildcard script host or any HTTPS script", () => {
    for (const policy of [csp, directives(contentSecurityPolicy(ALL, NONCE))]) {
      expect(policy["script-src"]).not.toContain("'unsafe-eval'");
      expect(policy["script-src"]).not.toContain("https:");
      expect(policy["script-src"].join(" ")).not.toContain("*");
      expect(policy["style-src"].join(" ")).not.toContain("*");
      expect(policy["frame-src"].join(" ")).not.toContain("*");
    }
  });

  it("lets the chat talk to Crisp, Google's tag send its hits, and errors reach Sentry", () => {
    expect(directives(contentSecurityPolicy({ ...ALL, ads: false }))["connect-src"]).toEqual([
      "'self'",
      "https://client.crisp.chat",
      "https://storage.crisp.chat",
      "https://client.relay.crisp.chat",
      "wss://client.relay.crisp.chat",
      "wss://client.relay.rescue.crisp.chat",
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://analytics.google.com",
      "https://www.googletagmanager.com",
      "https://www.facebook.com",
      "https://connect.facebook.net",
      "https://api.brandfetch.io",
      "https://o4501.ingest.de.sentry.io",
    ]);
  });

  it("covers the chat's fonts, sounds and workers", () => {
    expect(csp["font-src"]).toEqual(["'self'", "data:", "https://client.crisp.chat"]);
    expect(csp["media-src"]).toEqual(["'self'", "blob:", "https://client.crisp.chat"]);
    expect(csp["worker-src"]).toEqual(["'self'", "blob:"]);
  });

  /*
    Google Analytics loads only after a visitor accepts the cookie banner
    (lib/google-analytics.ts): gtag.js from www.googletagmanager.com, hits to
    the hosts Google lists for GA4. On the nonce pages the nonced bundle
    inserts the script, which 'strict-dynamic' allows. No ads host unless
    the deployment has a Tag Manager container (next test).
  */
  it("covers Google Analytics on both policies, and no advertising host", () => {
    const ga = { ...ALL, ads: false };
    for (const policy of [directives(contentSecurityPolicy(ga)), directives(contentSecurityPolicy(ga, NONCE))]) {
      expect(policy["script-src"]).toContain("https://www.googletagmanager.com");
      expect(policy["connect-src"]).toEqual(expect.arrayContaining(["https://*.google-analytics.com", "https://*.analytics.google.com", "https://analytics.google.com"]));
    }
    expect(contentSecurityPolicy(ga)).not.toMatch(/doubleclick|googleadservices|googlesyndication|tagassistant/);
  });

  it("adds Google Ads' hosts only for a deployment with a Tag Manager container", () => {
    expect(hasTagManager("GTM-AB12CD3")).toBe(true);
    expect(hasTagManager(undefined)).toBe(false);
    expect(hasTagManager("G-ABC123XYZ")).toBe(false);
    for (const policy of [csp, directives(contentSecurityPolicy(ALL, NONCE))]) {
      expect(policy["script-src"]).toEqual(expect.arrayContaining(["https://www.googleadservices.com", "https://googleads.g.doubleclick.net"]));
      expect(policy["connect-src"]).toEqual(
        expect.arrayContaining(["https://www.google.com", "https://*.g.doubleclick.net", "https://ad.doubleclick.net", "https://pagead2.googlesyndication.com"]),
      );
      expect(policy["connect-src"]).not.toContain("https://*.doubleclick.net");
      expect(policy["frame-src"]).toEqual(expect.arrayContaining(["https://td.doubleclick.net", "https://www.googletagmanager.com"]));
    }
  });

  /*
    10 Dec: Sentry's CSP reports showed the Ads tags' hits to Google's country
    hosts blocked (www.google.it, .ro, .co.in ...). Google's guide lists
    https://www.google.<TLD> for them, each written out.
  */
  it("lets the Ads tags reach Google's country hosts, connect-src only and only with Ads", () => {
    const reported = ["it", "ro", "be", "rs", "com.tr", "co.in", "com.ua", "com.ng", "com.au", "com.pk", "com.eg"].map((tld) => `https://www.google.${tld}`);
    for (const policy of [csp, directives(contentSecurityPolicy(ALL, NONCE))]) {
      expect(policy["connect-src"]).toEqual(expect.arrayContaining(reported));
      expect(policy["script-src"].some((v) => /^https:\/\/www\.google\.(?!com$)/.test(v))).toBe(false);
      expect(policy["frame-src"].some((v) => /^https:\/\/www\.google\.(?!com$)/.test(v))).toBe(false);
    }
    expect(GOOGLE_COUNTRY_HOSTS.every((h) => /^https:\/\/www\.google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h))).toBe(true);
    expect(new Set(GOOGLE_COUNTRY_HOSTS).size).toBe(GOOGLE_COUNTRY_HOSTS.length);
    expect(contentSecurityPolicy({ ...ALL, ads: false })).not.toMatch(/www\.google\.(?!com[ ;])/);
  });

  /*
    A header value over 4,096 characters is reported to fail on Vercel, so the
    cached pages' policy (next.config.ts), with every integration on, stays
    under it with room to spare.
  */
  it("keeps the cached pages' policy under 4,000 characters with every integration on", () => {
    const storage = "https://abcdefghijklmnopqrst.supabase.co";
    expect(contentSecurityPolicy({ ...ALL, storage, adsense: true }).length).toBeLessThan(4000);
  });

  /*
    Vercel Web Analytics loads /_vercel/insights/script.js and posts to
    /_vercel/insights/*, both on our own origin. 'self' must stay in both
    lists for that, and on the nonce pages the script is inserted by the
    nonced bundle, which only 'strict-dynamic' allows. Its development host
    must never reach the production policy.
  */
  it("covers Vercel Web Analytics with 'self' alone, on both policies", () => {
    const strict = directives(contentSecurityPolicy(ALL, NONCE));
    for (const policy of [csp, strict]) {
      expect(policy["script-src"]).toContain("'self'");
      expect(policy["connect-src"]).toContain("'self'");
    }
    expect(strict["script-src"]).toContain("'strict-dynamic'");
    expect(contentSecurityPolicy(ALL)).not.toContain("vercel");
    expect(contentSecurityPolicy(ALL, NONCE)).not.toContain("vercel");
  });

  it("frames only YouTube's privacy-enhanced player host (and Ads frames with a container)", () => {
    expect(directives(contentSecurityPolicy({ ...ALL, ads: false }))["frame-src"]).toEqual(["'self'", "https://www.youtube-nocookie.com"]);
    // Not the cookie-setting host, and no script or connect exception for YouTube.
    expect(contentSecurityPolicy(ALL)).not.toContain("https://www.youtube.com");
    expect(csp["script-src"].join(" ")).not.toContain("youtube");
    expect(csp["connect-src"].join(" ")).not.toContain("youtube");
    // The chat no longer needs a frame.
    expect(csp["frame-src"].join(" ")).not.toContain("crisp");
  });

  it("allows images from any HTTPS site, as audits and articles need", () => {
    expect(csp["img-src"]).toEqual(["'self'", "data:", "blob:", "https:"]);
  });

  it("refuses framing by other sites, plugins, and foreign forms or base URLs", () => {
    expect(csp["frame-ancestors"]).toEqual(["'self'"]);
    expect(csp["object-src"]).toEqual(["'none'"]);
    expect(csp["form-action"]).toEqual(["'self'"]);
    expect(csp["base-uri"]).toEqual(["'none'"]);
    expect(csp["default-src"]).toEqual(["'self'"]);
  });

  it("uses nonces without unsafe inline scripts on dynamic routes", () => {
    const strict = directives(contentSecurityPolicy(ALL, NONCE));
    expect(strict["script-src"]).toContain(`'nonce-${NONCE}'`);
    expect(strict["script-src"]).toContain("'strict-dynamic'");
    expect(strict["script-src"]).not.toContain("'unsafe-inline'");
    expect(strict["script-src-attr"]).toEqual(["'none'"]);
    expect(() => contentSecurityPolicy(ALL, "bad'; script-src *")).toThrow();
    expect(() => contentSecurityPolicy(ALL, "")).toThrow();
  });

  it("keeps 'unsafe-inline' for scripts on the baseline (cached public pages) - that policy is not strict", () => {
    expect(csp["script-src"]).toContain("'unsafe-inline'");
    expect(csp["script-src-attr"]).toEqual(["'none'"]);
  });

  it("allows the night mode script by its hash on the nonce pages, and only there", () => {
    // Recomputed from the script itself: changing one without the other fails here.
    const hash = `'sha256-${createHash("sha256").update(THEME_SCRIPT, "utf8").digest("base64")}'`;
    expect(THEME_SCRIPT_HASH).toBe(hash);
    expect(directives(contentSecurityPolicy(ALL, NONCE))["script-src"]).toContain(hash);
    expect(directives(contentSecurityPolicy(NONE, NONCE))["script-src"]).toContain(hash);
    // A hash on the cached pages' policy would switch their 'unsafe-inline' off.
    expect(csp["script-src"]).not.toContain(hash);
  });

  it("allows the offer bar's stay-closed script by its hash on the nonce pages, and only there", () => {
    const hash = `'sha256-${createHash("sha256").update(PROMO_CLOSED_SCRIPT, "utf8").digest("base64")}'`;
    expect(PROMO_CLOSED_SCRIPT_HASH).toBe(hash);
    expect(directives(contentSecurityPolicy(ALL, NONCE))["script-src"]).toContain(hash);
    expect(directives(contentSecurityPolicy(NONE, NONCE))["script-src"]).toContain(hash);
    expect(csp["script-src"]).not.toContain(hash);
  });

  it("allows no other inline script by hash: <html lang> comes from the server (app/root-document.tsx)", () => {
    const hashes = directives(contentSecurityPolicy(ALL, NONCE))["script-src"].filter((source) => source.startsWith("'sha256-"));
    expect(hashes).toEqual([THEME_SCRIPT_HASH, PROMO_CLOSED_SCRIPT_HASH]);
  });

  it("reports violations to the Sentry project in the DSN", () => {
    expect(csp["report-uri"]).toEqual([
      "https://o4501.ingest.de.sentry.io/api/4507/security/?sentry_key=abc123publickey",
    ]);
  });

  it("works without Sentry: no reporting endpoint, no Sentry origin", () => {
    const bare = directives(contentSecurityPolicy({ ...ALL, sentryDsn: undefined }));
    expect(bare["report-uri"]).toBeUndefined();
    expect(bare["connect-src"].join(" ")).not.toContain("sentry");
  });
});

describe("cspReportUri", () => {
  it("ignores a malformed DSN instead of throwing into next.config", () => {
    expect(cspReportUri("not a url")).toBeNull();
    expect(cspReportUri("https://o1.ingest.sentry.io/")).toBeNull(); // no key, no project
    expect(cspReportUri("")).toBeNull();
  });
});

describe("the pages' policy (src/proxy.ts)", () => {
  it("is given every variable cspIntegrations reads (2026-10-31: the videos' storage was missing, so no reel played)", () => {
    const read = (file: string) => readFileSync(path.join(process.cwd(), "src", file), "utf8");
    const used = new Set(read("lib/security-headers.ts").match(/env\.NEXT_PUBLIC_[A-Z0-9_]+/g)?.map((name) => name.slice(4)));
    expect(used).toContain("NEXT_PUBLIC_SUPABASE_URL");
    const proxy = read("proxy.ts");
    for (const name of used) expect(proxy, name).toContain(`${name}: process.env.${name}`);
  });
});

describe("rewarded ads (Earn Credits, ticket 2026-11-13)", () => {
  /*
    Google Publisher Tag is supported under a strict policy only (nonce and
    'strict-dynamic'); the hosts it uses are allowed on /earn-credits alone,
    and only while the feature is on (src/proxy.ts decides).
  */
  const GPT_HOSTS = /securepubads|googlesyndication|adtrafficquality|googlevideo/;

  it("adds Google Publisher Tag's hosts only when asked for", () => {
    for (const policy of [contentSecurityPolicy(ALL), contentSecurityPolicy(ALL, NONCE), contentSecurityPolicy(NONE, NONCE)]) {
      expect(policy.replace("https://pagead2.googlesyndication.com", "")).not.toMatch(GPT_HOSTS);
    }
    const page = directives(contentSecurityPolicy({ ...NONE, rewardedAds: true }, NONCE));
    expect(page["script-src"]).toEqual(expect.arrayContaining(["'strict-dynamic'", `'nonce-${NONCE}'`, "https://securepubads.g.doubleclick.net", "https://pagead2.googlesyndication.com"]));
    expect(page["script-src"]).not.toContain("'unsafe-inline'");
    expect(page["script-src"]).not.toContain("'unsafe-eval'");
    expect(page["connect-src"]).toEqual(expect.arrayContaining(["https://securepubads.g.doubleclick.net", "https://pagead2.googlesyndication.com", "https://*.adtrafficquality.google"]));
    expect(page["frame-src"]).toEqual(expect.arrayContaining(["https://*.safeframe.googlesyndication.com", "https://tpc.googlesyndication.com"]));
    // Frames from any HTTPS site (2026-12-02, as on the blog); nothing else loosens: no wildcard source anywhere, the rest as before.
    expect(page["frame-src"]).toContain("https:");
    for (const [name, values] of Object.entries(page)) {
      if (name !== "img-src" && name !== "frame-src") expect(values, name).not.toContain("https:");
      expect(values, name).not.toContain("*");
    }
    expect(page["object-src"]).toEqual(["'none'"]);
    expect(page["frame-ancestors"]).toEqual(["'self'"]);
  });

  it("never reaches the build-wide policy of the cached pages", () => {
    const headers = securityHeaders({ production: true, integrations: cspIntegrations({ REWARDED_ADS_ENABLED: "1" }) });
    expect(header(headers, "Content-Security-Policy")).not.toMatch(/securepubads|safeframe|adtrafficquality/);
  });

  it("lists each source once where Google Ads and rewarded ads share a host", () => {
    const page = directives(contentSecurityPolicy({ ...ALL, rewardedAds: true }, NONCE));
    for (const name of ["connect-src", "frame-src"]) expect(new Set(page[name]).size, name).toBe(page[name].length);
  });
});

describe("AdSense on blog articles (ticket 2026-11-19)", () => {
  /*
    Like GPT: Google supports the AdSense code under a strict policy only;
    src/proxy.ts asks for these hosts on article pages alone while
    NEXT_PUBLIC_ADSENSE_CLIENT is set.
  */
  it("adds AdSense's request and frame hosts only when asked for, without loosening anything else", () => {
    for (const policy of [contentSecurityPolicy(ALL), contentSecurityPolicy(ALL, NONCE), contentSecurityPolicy(NONE, NONCE)]) {
      expect(policy).not.toMatch(/fundingchoicesmessages|adservice\.google\.com|safeframe/);
    }
    const page = directives(contentSecurityPolicy({ ...NONE, adsense: true }, NONCE));
    expect(page["script-src"]).toEqual(expect.arrayContaining(["'strict-dynamic'", `'nonce-${NONCE}'`, "https://pagead2.googlesyndication.com"]));
    expect(page["script-src"]).not.toContain("'unsafe-inline'");
    expect(page["script-src"]).not.toContain("'unsafe-eval'");
    expect(page["connect-src"]).toEqual(expect.arrayContaining(["https://pagead2.googlesyndication.com", "https://*.g.doubleclick.net", "https://adservice.google.com", "https://fundingchoicesmessages.google.com"]));
    expect(page["frame-src"]).toEqual(expect.arrayContaining(["https://googleads.g.doubleclick.net", "https://tpc.googlesyndication.com", "https://*.safeframe.googlesyndication.com"]));
    for (const [name, values] of Object.entries(page)) {
      if (name !== "img-src" && name !== "frame-src") expect(values, name).not.toContain("https:");
      expect(values, name).not.toContain("*");
    }
    expect(page["object-src"]).toEqual(["'none'"]);
  });

  it("takes ad frames from any HTTPS site on the blog's nonce pages, and from the list alone on the cached pages (2026-11-24)", () => {
    const blog = directives(contentSecurityPolicy({ ...ALL, adsense: true }, NONCE));
    expect(blog["frame-src"]).toContain("https:");
    const cached = directives(contentSecurityPolicy({ ...ALL, adsense: true }));
    expect(cached["frame-src"]).not.toContain("https:");
    expect(cached["frame-src"]).toContain("https://pagead2.googlesyndication.com");
    // Without AdSense or the rewarded ads, no page frames any site.
    expect(directives(contentSecurityPolicy(ALL, NONCE))["frame-src"]).not.toContain("https:");
    expect(directives(contentSecurityPolicy(ALL))["frame-src"]).not.toContain("https:");
    for (const policy of [blog, cached]) expect(policy["frame-ancestors"]).toEqual(["'self'"]);
  });

  it("lists each source once where Google Ads, rewarded ads and AdSense share a host", () => {
    const page = directives(contentSecurityPolicy({ ...ALL, rewardedAds: true, adsense: true }, NONCE));
    for (const name of ["script-src", "connect-src", "frame-src"]) expect(new Set(page[name]).size, name).toBe(page[name].length);
  });

  it("never reaches the build-wide policy of the cached pages", () => {
    const headers = securityHeaders({ production: true, integrations: cspIntegrations({ NEXT_PUBLIC_ADSENSE_CLIENT: "ca-pub-8510275614015789" }) });
    expect(header(headers, "Content-Security-Policy")).not.toMatch(/fundingchoicesmessages|safeframe/);
  });
});
