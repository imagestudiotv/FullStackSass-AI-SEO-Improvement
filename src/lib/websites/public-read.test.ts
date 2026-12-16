import { describe, expect, it, vi } from "vitest";

import { CrawlError, type PageSnapshot } from "@/lib/websites/crawl";

import { fetchHomepageOrPublic, readFromPublicEndpoints, type PublicFetch } from "./public-read";

/**
 * Sites behind strict bot protection (Previous ticket leftovers, 2026-12-02):
 * when the homepage refuses RepGet, the site's own public API or feed is
 * read instead. Every request is stubbed; nothing leaves the machine.
 */

const allowed = () => true;
const json = (body: unknown) => ({ status: 200, contentType: "application/json; charset=UTF-8", body: JSON.stringify(body) });
const xml = (body: string) => ({ status: 200, contentType: "application/rss+xml; charset=UTF-8", body });
const refused = { status: 403, contentType: "text/html", body: "<title>Just a moment...</title>" };

function stub(routes: Record<string, ReturnType<typeof json> | null>): PublicFetch & { calls: string[] } {
  const calls: string[] = [];
  const fn = (async (url: string) => {
    calls.push(url);
    return routes[url] ?? { status: 404, contentType: "text/html", body: "" };
  }) as PublicFetch & { calls: string[] };
  fn.calls = calls;
  return fn;
}

const WP_PAGES = [
  { link: "https://erbe.example/chi-siamo/", title: { rendered: "Chi siamo" }, content: { rendered: "<p>Erboristeria a Milano dal 1998: tisane, oli essenziali e consulenze.</p>" } },
  { link: "https://erbe.example/servizi/", title: { rendered: "Servizi" }, excerpt: { rendered: "<p>Consulenze naturopatiche e preparati su misura.</p>" } },
  { link: "https://elsewhere.example/x/", title: { rendered: "Outside" }, content: { rendered: "<p>Not ours.</p>" } },
];

describe("reading a refusing site from its public addresses", () => {
  it("reads WordPress's REST API: name, tagline, pages and posts, same-site links only", async () => {
    const get = stub({
      "https://erbe.example/wp-json/": json({ name: "Erbe &amp; Co", description: "Erboristeria a Milano", namespaces: ["wp/v2"] }),
      "https://erbe.example/wp-json/wp/v2/pages?per_page=10&_fields=link,title,excerpt,content": json(WP_PAGES),
      "https://erbe.example/wp-json/wp/v2/posts?per_page=10&_fields=link,title,excerpt,content": json([]),
    });
    const snapshot = await readFromPublicEndpoints("https://erbe.example/", allowed, { fetch: get });
    expect(snapshot).toMatchObject({
      finalUrl: "https://erbe.example/",
      title: "Erbe & Co",
      metaDescription: "Erboristeria a Milano",
      readFrom: "wordpress-api",
      headings: ["Chi siamo", "Servizi", "Outside"],
      internalUrls: ["https://erbe.example/chi-siamo/", "https://erbe.example/servizi/"],
      images: [],
      faviconUrl: null,
    });
    expect(snapshot!.text).toContain("Erboristeria a Milano dal 1998");
    expect(snapshot!.text).toContain("Consulenze naturopatiche");
    expect(snapshot!.platformSignals.join(" ")).toMatch(/wp-json/);
    // The feed is not needed when WordPress answered.
    expect(get.calls.some((url) => url.includes("feed"))).toBe(false);
    // Only the site's own origin is ever asked.
    expect(get.calls.every((url) => url.startsWith("https://erbe.example/"))).toBe(true);
  });

  it("falls back to the RSS feed, with its language", async () => {
    const get = stub({
      "https://erbe.example/feed/": xml(
        `<?xml version="1.0"?><rss version="2.0"><channel><title>Erbe</title><description>Tisane e oli</description><language>it-IT</language>` +
          `<item><title>Tisane d'inverno</title><link>https://erbe.example/tisane-inverno/</link><description><![CDATA[<p>Le nostre tisane per l'inverno, preparate a mano ogni settimana in negozio.</p>]]></description></item></channel></rss>`,
      ),
    });
    const snapshot = await readFromPublicEndpoints("https://erbe.example/", allowed, { fetch: get });
    expect(snapshot).toMatchObject({ title: "Erbe", metaDescription: "Tisane e oli", lang: "it-IT", readFrom: "feed", headings: ["Tisane d'inverno"] });
    expect(snapshot!.text).toContain("preparate a mano");
    expect(snapshot!.internalUrls).toEqual(["https://erbe.example/tisane-inverno/"]);
  });

  it("gives nothing when those are blocked too, or are a challenge page", async () => {
    const get = stub({
      "https://erbe.example/wp-json/": refused,
      "https://erbe.example/feed/": { status: 200, contentType: "text/xml", body: "<html><title>Just a moment...</title><script src=/cdn-cgi/challenge-platform/x></script></html>" },
    });
    expect(await readFromPublicEndpoints("https://erbe.example/", allowed, { fetch: get })).toBeNull();
  });

  it("never asks a host the caller does not allow", async () => {
    const get = stub({});
    expect(await readFromPublicEndpoints("https://10.0.0.1/", () => false, { fetch: get })).toBeNull();
    expect(get.calls).toEqual([]);
  });
});

describe("fetchHomepageOrPublic", () => {
  const home = { finalUrl: "https://erbe.example/", text: "Home", wordCount: 1 } as PageSnapshot;
  const wordpress = stub({
    "https://erbe.example/wp-json/": json({ name: "Erbe", description: "Erboristeria a Milano", namespaces: ["wp/v2"] }),
    "https://erbe.example/wp-json/wp/v2/pages?per_page=10&_fields=link,title,excerpt,content": json(WP_PAGES),
  });

  it("is the homepage itself when it can be read: no other request", async () => {
    const get = stub({});
    expect(await fetchHomepageOrPublic("https://erbe.example/", allowed, { fetchHomepage: vi.fn(async () => home), fetch: get })).toBe(home);
    expect(get.calls).toEqual([]);
  });

  it("reads the public API after a refusal (403, or a challenge counted as one)", async () => {
    const refusal = new CrawlError("This site blocks automated visitors", "http_error", 403);
    const snapshot = await fetchHomepageOrPublic("https://erbe.example/", allowed, { fetchHomepage: vi.fn(async () => Promise.reject(refusal)), fetch: wordpress });
    expect(snapshot.readFrom).toBe("wordpress-api");
  });

  it("keeps the homepage's own error for anything else, or when there is nothing public to read", async () => {
    const outage = new CrawlError("The site returned 500", "http_error", 500);
    const get = stub({});
    await expect(fetchHomepageOrPublic("https://erbe.example/", allowed, { fetchHomepage: vi.fn(async () => Promise.reject(outage)), fetch: get })).rejects.toBe(outage);
    expect(get.calls).toEqual([]);
    const refusal = new CrawlError("This site blocks automated visitors", "http_error", 403);
    await expect(fetchHomepageOrPublic("https://erbe.example/", allowed, { fetchHomepage: vi.fn(async () => Promise.reject(refusal)), fetch: get })).rejects.toBe(refusal);
  });
});

describe("fetchHomepageOrPublic, the wider reading", () => {
  const routes = {
    "https://erbe.example/wp-json/": json({ name: "Erbe", description: "Erboristeria a Milano", namespaces: ["wp/v2"] }),
    "https://erbe.example/wp-json/wp/v2/pages?per_page=10&_fields=link,title,excerpt,content": json(WP_PAGES),
  };
  const failing = (status?: number) => vi.fn(async () => Promise.reject(new CrawlError("no", status ? "http_error" : "timeout", status)));

  it("also asks the public addresses after a server error or an empty homepage, never past a password or a site that does not answer", async () => {
    const read = (fetchHomepage: () => Promise<PageSnapshot>, get = stub(routes)) =>
      fetchHomepageOrPublic("https://erbe.example/", allowed, { fetchHomepage, fetch: get, wide: true }).then((page) => page.readFrom, () => "failed");
    expect(await read(failing(502))).toBe("wordpress-api");
    expect(await read(failing(401))).toBe("failed");
    expect(await read(failing())).toBe("failed");
    const shell = { finalUrl: "https://erbe.example/", title: "Erbe", text: "Erbe", wordCount: 1, internalUrls: [], platformSignals: [], needsScripts: true } as unknown as PageSnapshot;
    expect(await read(async () => shell)).toBe("wordpress-api");
    // Nothing public to read: what the homepage gave is kept.
    expect(await read(async () => shell, stub({}))).toBeUndefined();
  });
});
