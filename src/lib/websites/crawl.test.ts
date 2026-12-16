import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * What the crawler hands to platform detection (lib/audit/ai-crawlers.ts):
 * the generator meta tag ON ITS OWN, so only it is read as the site's
 * self-declaration - never an image path or a class name that happens to
 * start with a platform's name.
 */

const page = vi.hoisted(() => ({ html: "", status: 200, headers: {} as Record<string, string> }));
vi.mock("@/lib/websites/fetch-page", () => ({
  fetchPage: vi.fn(async () => new Response(page.html, { status: page.status, headers: { "content-type": "text/html; charset=utf-8", ...page.headers } })),
}));

import { detectPlatform } from "@/lib/audit/ai-crawlers";

import { CrawlError, fetchHomepage, isTransient, readProblemOf, snapshotProblem } from "./crawl";

const platformOf = async () => {
  const snapshot = await fetchHomepage("https://site.example/", () => true);
  return {
    snapshot,
    platform: detectPlatform(
      [...snapshot.platformSignals, ...snapshot.images.map((image) => image.src), ...(snapshot.internalUrls ?? [])],
      snapshot.generator ?? null,
    ),
  };
};

beforeEach(() => {
  page.html = "";
  page.status = 200;
  page.headers = {};
});

describe("a Cloudflare challenge", () => {
  it("is a refusal (403, never retried as an outage), whatever status carried it", async () => {
    page.status = 503;
    page.headers = { "cf-mitigated": "challenge" };
    page.html = "<title>Just a moment...</title>";
    const error = await fetchHomepage("https://site.example/", () => true).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CrawlError);
    expect((error as CrawlError).status).toBe(403);
    page.headers = {};
    const outage = await fetchHomepage("https://site.example/", () => true).catch((e: unknown) => e);
    expect((outage as CrawlError).status).toBe(503);
  });
});

describe("the generator meta tag", () => {
  it("is kept on its own, and a Joomla 4 site is recognised by it", async () => {
    page.html = `<html><head><meta name="generator" content="Joomla! - Open Source Content Management"><title>Studio</title></head>
      <body class="site com_content view-featured"><h1>Studio</h1><p>We make films.</p></body></html>`;
    const { snapshot, platform } = await platformOf();
    expect(snapshot.generator).toBe("Joomla! - Open Source Content Management");
    expect(platform).toBe("Joomla");
  });

  it("is null when the page has none", async () => {
    page.html = `<html><head><title>Studio</title></head><body><h1>Studio</h1><p>Hello there.</p></body></html>`;
    expect((await platformOf()).snapshot.generator).toBeNull();
  });

  it("an image named after a platform does not make the site that platform", async () => {
    page.html = `<html><head><title>Agency</title><script src="/_next/static/chunks/main.js"></script></head>
      <body class="ghost"><h1>We build on every platform</h1><p>Shopify, WordPress, Ghost.</p>
      <img src="shopify/logo.png" alt="Shopify"><img src="WordPress logo.png" alt="WordPress"></body></html>`;
    expect((await platformOf()).platform).toBe("Next.js");
  });
});

describe("why a website could not be read", () => {
  it.each([
    [new CrawlError("", "http_error", 403), "blocked", false],
    [new CrawlError("", "http_error", 451), "blocked", false],
    [new CrawlError("", "http_error", 401), "password", false],
    [new CrawlError("", "http_error", 404), "not_found", false],
    [new CrawlError("", "http_error", 502), "server_error", true],
    [new CrawlError("", "http_error", 429), "server_error", true],
    [new CrawlError("", "timeout"), "not_answering", true],
    [new CrawlError("", "not_html"), "not_a_page", false],
  ])("%o", (error, reason, again) => {
    expect([readProblemOf(error), isTransient(error)]).toEqual([reason, again]);
  });

  it.each([
    ["a page its scripts fill", `<title>Shop</title><div id="root"></div><script src="/a.js"></script>`, "needs_browser"],
    ["a script page with its own text", `<div id="__next"><p>${"Platters for parties. ".repeat(30)}</p></div><script src="/a.js"></script>`, null],
    ["almost no text", "<title>Shop</title><p>Coming soon</p>", "too_little_text"],
    ["a challenge served as a page", "<title>Just a moment...</title><p>Checking your browser</p>", "blocked"],
  ])("%s", async (_name, html, problem) => {
    page.html = `<html><body>${html}</body></html>`;
    expect(snapshotProblem(await fetchHomepage("https://site.example/", () => true))).toBe(problem);
  });
});
