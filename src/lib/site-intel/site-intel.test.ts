import { createHmac } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { buildPageSpeedUrl, parsePageSpeed, runPageSpeed, type PageSpeedCache } from "./pagespeed";
import { buildScreenshotOneUrl, MAX_GET_URL_LENGTH, screenshotKeys, screenshotOneBody, screenshotOneProvider, SCREENSHOTONE_ENDPOINT } from "./screenshot";

/** Screenshots (ScreenshotOne) and page speed (PageSpeed Insights v5), with the network mocked: no real call. */

const KEYS = { accessKey: "test-access", secretKey: "test-secret" };

describe("ScreenshotOne", () => {
  it("signs the exact query string with the secret key (HMAC-SHA256, hex)", () => {
    const link = buildScreenshotOneUrl({ url: "https://www.example.test/?a=1&b=2", device: "desktop" }, KEYS);
    expect(link.startsWith(`${SCREENSHOTONE_ENDPOINT}?`)).toBe(true);
    const query = link.slice(SCREENSHOTONE_ENDPOINT.length + 1);
    const [unsigned, signature] = query.split("&signature=");
    expect(signature).toBe(createHmac("sha256", KEYS.secretKey).update(unsigned).digest("hex"));
    const params = new URLSearchParams(unsigned);
    expect(params.get("url")).toBe("https://www.example.test/?a=1&b=2");
    expect(params.get("access_key")).toBe("test-access");
    expect(params.get("viewport_width")).toBe("1440");
    expect(params.get("block_cookie_banners")).toBe("true");
    expect(Number(params.get("timeout"))).toBeLessThanOrEqual(90);
    expect(Number(params.get("navigation_timeout"))).toBeLessThanOrEqual(30);
  });

  it("matches the documented signing example", () => {
    // ScreenshotOne's docs: access_key=0Ij4LFMtFnGUrA&url=https://apple.com signed with m9ajW9br9hTw2A.
    expect(createHmac("sha256", "m9ajW9br9hTw2A").update("access_key=0Ij4LFMtFnGUrA&url=https://apple.com").digest("hex")).toBe(
      "70bea3e52efc43834129ecbea236f38bf9bb4a7cd7c2e1951017435defd4dbaf",
    );
  });

  it("asks for a phone capture with a phone viewport, and passes scripts", () => {
    const params = new URLSearchParams(buildScreenshotOneUrl({ url: "https://example.test/", device: "mobile", scripts: "1+1" }, KEYS).split("?")[1]);
    expect(params.get("viewport_width")).toBe("390");
    expect(params.get("viewport_mobile")).toBe("true");
    expect(params.get("device_scale_factor")).toBe("2");
    expect(params.get("scripts")).toBe("1+1");
  });

  it("is unavailable without both keys, and never calls out then", async () => {
    expect(screenshotKeys({ SCREENSHOTONE_ACCESS_KEY: "a" } as unknown as NodeJS.ProcessEnv)).toBeNull();
    const fetchImpl = vi.fn();
    const provider = screenshotOneProvider({} as unknown as NodeJS.ProcessEnv, fetchImpl);
    expect(provider.available()).toBe(false);
    expect(await provider.capture({ url: "https://example.test/", device: "desktop" })).toEqual({ ok: false, reason: "unavailable" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends a request too long for an address as POST with a JSON body and the key in a header", async () => {
    const env = { SCREENSHOTONE_ACCESS_KEY: "a", SCREENSHOTONE_SECRET_KEY: "s" } as unknown as NodeJS.ProcessEnv;
    const fetchImpl = vi.fn().mockResolvedValue(new Response(new Uint8Array([1]), { headers: { "content-type": "image/jpeg" } }));
    const provider = screenshotOneProvider(env, fetchImpl);
    await provider.capture({ url: "https://example.test/", device: "desktop", scripts: "x" });
    expect(fetchImpl.mock.calls[0][0]).toContain("signature=");
    expect(fetchImpl.mock.calls[0][1]?.method).toBeUndefined();

    const long = "/*" + "x".repeat(MAX_GET_URL_LENGTH) + "*/";
    await provider.capture({ url: "https://example.test/", device: "mobile", scripts: long });
    const [endpoint, init] = fetchImpl.mock.calls[1];
    expect(endpoint).toBe(SCREENSHOTONE_ENDPOINT);
    expect(init.method).toBe("POST");
    expect(init.headers["x-access-key"]).toBe("a");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ url: "https://example.test/", scripts: long, viewport_width: 390, viewport_mobile: true, full_page: false });
    expect(body.access_key).toBeUndefined();
    // Several values allowed: lists in JSON, as ScreenshotOne documents them.
    expect(body.wait_until).toEqual(["networkidle2"]);
    // After a script: a short fixed pause, never "network idle" (a video page never gets there).
    expect(body.scripts_wait_until).toBeUndefined();
    expect(body.delay).toBe(2);
    expect(screenshotOneBody({ url: "https://example.test/123", device: "desktop" }).url).toBe("https://example.test/123");
  });

  it("returns the image, or the provider's error", async () => {
    const env = { SCREENSHOTONE_ACCESS_KEY: "a", SCREENSHOTONE_SECRET_KEY: "s", SCREENSHOT_CENTS_PER_CAPTURE: "2" } as unknown as unknown as NodeJS.ProcessEnv;
    const image = new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
    const provider = screenshotOneProvider(env, vi.fn().mockResolvedValueOnce(image).mockResolvedValueOnce(new Response("quota exceeded", { status: 429 })));
    expect(provider.centsPerCapture).toBe(2);
    const ok = await provider.capture({ url: "https://example.test/", device: "desktop" });
    expect(ok).toMatchObject({ ok: true, contentType: "image/jpeg" });
    const failed = await provider.capture({ url: "https://example.test/", device: "desktop" });
    expect(failed).toMatchObject({ ok: false, reason: "failed" });
    expect(failed.ok ? "" : failed.error).toContain("429");
  });
});

describe("PageSpeed Insights", () => {
  const LAB = {
    lighthouseResult: {
      categories: { performance: { score: 0.42 } },
      audits: {
        "first-contentful-paint": { numericValue: 3200 },
        "largest-contentful-paint": { numericValue: 6400 },
        "cumulative-layout-shift": { numericValue: 0.12 },
        "total-blocking-time": { numericValue: 380 },
        "speed-index": { numericValue: 5100 },
      },
    },
  };

  it("builds the v5 request for a phone, performance only", () => {
    const url = new URL(buildPageSpeedUrl("https://example.test/", "k"));
    expect(url.origin + url.pathname).toBe("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
    expect(url.searchParams.get("strategy")).toBe("mobile");
    expect(url.searchParams.get("category")).toBe("performance");
    expect(url.searchParams.get("url")).toBe("https://example.test/");
  });

  it("asks for the same test on a computer when told to", async () => {
    expect(new URL(buildPageSpeedUrl("https://example.test/", "k", "desktop")).searchParams.get("strategy")).toBe("desktop");
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(LAB), { headers: { "content-type": "application/json" } }));
    await runPageSpeed("https://example.test/", { env: { PAGESPEED_API_KEY: "k" } as unknown as NodeJS.ProcessEnv, fetchImpl, cache: null, strategy: "desktop" });
    expect(String(fetchImpl.mock.calls[0][0])).toContain("strategy=desktop");
  });

  it("reads the lab metrics", () => {
    expect(parsePageSpeed(LAB)).toEqual({ fcpMs: 3200, lcpMs: 6400, cls: 0.12, tbtMs: 380, speedIndexMs: 5100, performance: 42 });
    expect(parsePageSpeed({})).toBeNull();
  });

  it("is unavailable without a key, cached for a week, and safe on a failure", async () => {
    const fetchImpl = vi.fn();
    expect(await runPageSpeed("https://example.test/", { env: {} as unknown as NodeJS.ProcessEnv, fetchImpl, cache: null })).toEqual({ status: "unavailable" });
    expect(fetchImpl).not.toHaveBeenCalled();

    const store = new Map<string, unknown>();
    const cache: PageSpeedCache = {
      read: async (url) => (store.get(url) as never) ?? null,
      write: async (url, value) => {
        store.set(url, value);
      },
    };
    const env = { PAGESPEED_API_KEY: "k" } as unknown as unknown as NodeJS.ProcessEnv;
    fetchImpl.mockResolvedValueOnce(new Response(JSON.stringify(LAB), { headers: { "content-type": "application/json" } }));
    const first = await runPageSpeed("https://example.test/", { env, fetchImpl, cache });
    expect(first).toMatchObject({ status: "ok", cached: false });
    const second = await runPageSpeed("https://example.test/", { env, fetchImpl, cache });
    expect(second).toMatchObject({ status: "ok", cached: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    fetchImpl.mockResolvedValueOnce(new Response("err", { status: 500 }));
    expect(await runPageSpeed("https://other.test/", { env, fetchImpl, cache })).toMatchObject({ status: "failed" });
  });
});
