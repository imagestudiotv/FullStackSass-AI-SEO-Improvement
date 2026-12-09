import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch as unstable_doesProxyMatch } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { config, effectiveCspMode, proxy } from "./proxy";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("nonce CSP proxy", () => {
  it("covers auth, private and dynamic content pages while leaving cached marketing pages and APIs alone", () => {
    for (const url of [
      "/sign-in",
      "/sign-up",
      "/dashboard",
      "/admin/network/123",
      "/websites/abc/articles/def",
      "/onboarding",
      "/invite/token",
      "/connect/wordpress",
      "/blog",
      "/blog/x",
      "/blog/category/guides",
      "/es/blog",
      "/de/blog/x",
      "/audit",
      "/tools/robots-checker",
      "/tools/meta-tag-checker",
    ]) {
      expect(unstable_doesProxyMatch({ config, nextConfig: {}, url })).toBe(true);
    }
    // Prerendered (no per-request nonce possible) or not pages at all.
    for (const url of ["/", "/pricing", "/es", "/about", "/tools", "/tools/snippet-preview", "/api/auth/sign-in/email", "/_next/static/app.js"]) {
      expect(unstable_doesProxyMatch({ config, nextConfig: {}, url })).toBe(false);
    }
  });

  it.each(["enforce", "report-only"])("sends the same fresh nonce to rendering and %s policy", (mode) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CSP_MODE", mode);
    const request = new NextRequest("https://repget.test/sign-in", { headers: { "x-nonce": "attacker", "Content-Security-Policy": "script-src *" } });
    const first = proxy(request);
    const second = proxy(request);
    const nonce = first.headers.get("x-middleware-request-x-nonce");
    expect(nonce).toMatch(/^[A-Za-z0-9+/]{32}$/);
    expect(nonce).not.toBe(second.headers.get("x-middleware-request-x-nonce"));
    const name = mode === "enforce" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";
    const other = mode === "enforce" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";
    expect(first.headers.get(name)).toBe(first.headers.get("x-middleware-request-content-security-policy"));
    expect(first.headers.get(name)).toContain(`'nonce-${nonce}'`);
    expect(first.headers.get(name)).not.toContain("'unsafe-inline' https");
    expect(first.headers.get(name)).not.toContain("attacker");
    expect(first.headers.get(other)).toBeNull();
    expect(first.headers.get("cache-control")).toBe("private, no-store");
  });

  it("enforces when CSP_MODE is unset", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CSP_MODE", undefined as unknown as string);
    const response = proxy(new NextRequest("https://repget.test/dashboard"));
    expect(response.headers.get("Content-Security-Policy")).toContain("'strict-dynamic'");
    expect(response.headers.get("Content-Security-Policy-Report-Only")).toBeNull();
  });

  it("allows only the integrations the build has", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_CRISP_WEBSITE_ID", "");
    vi.stubEnv("NEXT_PUBLIC_GA4_MEASUREMENT_ID", "");
    vi.stubEnv("NEXT_PUBLIC_GTM_ID", "");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    const bare = proxy(new NextRequest("https://repget.test/dashboard")).headers.get("Content-Security-Policy");
    expect(bare).not.toMatch(/crisp|google|sentry/);
    vi.stubEnv("NEXT_PUBLIC_CRISP_WEBSITE_ID", "11111111-2222-3333-4444-555555555555");
    expect(proxy(new NextRequest("https://repget.test/dashboard")).headers.get("Content-Security-Policy")).toContain("https://client.crisp.chat");
  });
});

describe("the page path for sign-in returns (client, 2026-12-04)", () => {
  it.each(["production", "development"])("passes the requested path and query on, overwriting any value the caller sent (%s)", (env) => {
    vi.stubEnv("NODE_ENV", env);
    const response = proxy(new NextRequest("https://repget.test/admin/network?page=2", { headers: { "x-repget-path": "//evil.example" } }));
    expect(response.headers.get("x-middleware-request-x-repget-path")).toBe("/admin/network?page=2");
  });
});

describe("build and runtime CSP mode", () => {
  it("follows the build's mode, so cached pages (fixed at build) and dynamic pages agree", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(effectiveCspMode("enforce", undefined)).toBe("enforce");
    expect(effectiveCspMode("enforce", "enforce")).toBe("enforce");
    expect(effectiveCspMode("report-only", "report-only")).toBe("report-only");
    expect(error).not.toHaveBeenCalled();
    // Changed at runtime without a rebuild: the build wins, and it is said once.
    expect(effectiveCspMode("enforce", "report-only")).toBe("enforce");
    expect(effectiveCspMode("enforce", "report-only")).toBe("enforce");
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][0])).toMatch(/build used "enforce"/);
  });

  it("outside a build reads CSP_MODE, and a typo is an error", () => {
    expect(effectiveCspMode(undefined, undefined)).toBe("enforce");
    expect(effectiveCspMode(undefined, "report-only")).toBe("report-only");
    expect(() => effectiveCspMode(undefined, "enforced")).toThrow(/CSP_MODE/);
  });
});

describe("Earn Credits' rewarded ads (ticket 2026-11-13)", () => {
  const ENABLED = {
    REWARDED_ADS_ENABLED: "1",
    REWARDED_AD_UNIT_PATH: "/1234567/repget_rewarded",
    REWARDED_ADS_CREDITS: "2",
    REWARDED_ADS_DAILY_LIMIT: "5",
  };

  it("puts /earn-credits under the nonce policy", () => {
    expect(unstable_doesProxyMatch({ config, nextConfig: {}, url: "/earn-credits" })).toBe(true);
  });

  it("allows Google Publisher Tag on /earn-credits only, and only while the feature is on", () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const [name, value] of Object.entries(ENABLED)) vi.stubEnv(name, value);
    const policy = (url: string) => proxy(new NextRequest(url)).headers.get("Content-Security-Policy") ?? "";
    expect(policy("https://repget.test/earn-credits")).toContain("https://securepubads.g.doubleclick.net");
    expect(policy("https://repget.test/earn-credits")).toContain("'strict-dynamic'");
    expect(policy("https://repget.test/dashboard")).not.toContain("securepubads");
    expect(policy("https://repget.test/credits/earn-credits")).not.toContain("securepubads");

    vi.stubEnv("REWARDED_ADS_CREDITS", "");
    expect(policy("https://repget.test/earn-credits")).not.toContain("securepubads");
    vi.stubEnv("REWARDED_ADS_CREDITS", "2");
    vi.stubEnv("REWARDED_ADS_ENABLED", "");
    expect(policy("https://repget.test/earn-credits")).not.toContain("securepubads");
  });
});

describe("AdSense on blog articles (ticket 2026-11-19)", () => {
  it("allows AdSense on the blog's pages only (articles are reached from its index by client navigation), and only while the publisher is set", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_ADSENSE_CLIENT", "ca-pub-8510275614015789");
    const policy = (url: string) => proxy(new NextRequest(url)).headers.get("Content-Security-Policy") ?? "";
    for (const blog of ["https://repget.test/blog/seo-guide", "https://repget.test/es/blog/guia-seo", "https://repget.test/blog", "https://repget.test/blog/category/guides", "https://repget.test/es/blog"]) {
      expect(policy(blog), blog).toContain("https://fundingchoicesmessages.google.com");
    }
    for (const other of ["https://repget.test/dashboard", "https://repget.test/growth-plan", "https://repget.test/discover", "https://repget.test/blogger"]) {
      expect(policy(other), other).not.toContain("fundingchoicesmessages");
    }
    vi.stubEnv("NEXT_PUBLIC_ADSENSE_CLIENT", "");
    expect(policy("https://repget.test/blog/seo-guide")).not.toContain("fundingchoicesmessages");
  });
});

describe("a stale session cookie on the public Network (Daniel, 2026-12-08)", () => {
  const cookie = (extra = "") => ({ headers: { cookie: `better-auth.session_token=old.token${extra}` } });

  it("draws the member view for a session cookie, and the public page while the reset's marker is set", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(proxy(new NextRequest("https://repget.test/network/explore", cookie())).headers.get("x-middleware-rewrite")).toContain("/network-in-app/en/explore");
    expect(proxy(new NextRequest("https://repget.test/network/explore", cookie("; rgn_public=1"))).headers.get("x-middleware-rewrite")).toBeNull();
    expect(proxy(new NextRequest("https://repget.test/network/explore")).headers.get("x-middleware-rewrite")).toBeNull();
  });
});
