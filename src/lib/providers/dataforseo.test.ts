import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), cache: vi.fn() }));
vi.mock("./cache", () => ({ withCache: mocks.cache }));
import { articleSearch, DataForSeoError, discussionSearch, isGoogleRedirect, resultHost } from "./dataforseo";

beforeEach(() => {
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubEnv("DATAFORSEO_LOGIN", "test");
  vi.stubEnv("DATAFORSEO_PASSWORD", "test");
  mocks.cache.mockImplementation(async (_provider, _endpoint, _params, fetcher) => ({ data: await fetcher(), cached: false }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetAllMocks(); });
const respond = (status: number, result: unknown = [{ items: [{ type: "organic", url: "https://example.org/guide" }] }]) =>
  new Response(JSON.stringify({ status_code: 20000, cost: 0.002, tasks: [{ status_code: status, status_message: "Provider status", result }] }),
    { headers: { "content-type": "application/json" } });

describe("article source search provider", () => {
  it("retains completed partial SERP results and records their real cost once", async () => {
    mocks.fetch.mockResolvedValue(respond(40106));
    const cost = vi.fn();
    expect(await articleSearch("reader question", "United States", "English", cost)).toEqual({
      cached: false, items: [{ type: "organic", url: "https://example.org/guide", host: "example.org" }],
    });
    expect(cost).toHaveBeenCalledExactlyOnceWith(0.002);
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).toEqual([{
      keyword: "reader question", location_name: "United States", language_name: "English", depth: 30, resolve_goto_urls: true,
    }]);
    expect(new DataForSeoError("Partial results", undefined, 40106).notBilled).toBe(false);
  });
  it("still rejects failed tasks and partial responses with no result array", async () => {
    for (const status of [40103, 40106]) {
      mocks.fetch.mockResolvedValueOnce(respond(status, null));
      const cost = vi.fn();
      await expect(articleSearch("question", "United States", "English", cost)).rejects.toMatchObject({ apiStatusCode: status });
      expect(cost).toHaveBeenCalledExactlyOnceWith(0.002);
    }
    expect(new DataForSeoError("Refused", undefined, 40210).notBilled).toBe(true);
  });
  it("keeps no more than 30 organic destinations, including partial responses", async () => {
    mocks.fetch.mockResolvedValue(respond(40106, [{ items: [
      { type: "paid", url: "https://advert.example/" }, { type: "organic", url: null },
      ...Array.from({ length: 40 }, (_, i) => ({ type: "organic", url: `https://example.org/${i}` })),
    ] }]));
    const result = await articleSearch("question", "United States", "English", vi.fn());
    expect(result.items).toHaveLength(30);
    expect(result.items[0].url).toBe("https://example.org/0");
  });
  it("does not charge cached results again or call an unmeasured failure free", async () => {
    mocks.cache.mockResolvedValueOnce({ cached: true, data: [{ items: [{ type: "organic", url: "https://example.org/guide" }] }] });
    const cachedCost = vi.fn();
    expect((await articleSearch("question", "United States", "English", cachedCost)).cached).toBe(true);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(cachedCost).not.toHaveBeenCalled();
    mocks.fetch.mockRejectedValueOnce(new Error("Connection failed"));
    const unknownCost = vi.fn();
    await expect(articleSearch("question", "United States", "English", unknownCost)).rejects.toThrow("Connection failed");
    expect(unknownCost).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});

describe("Google's redirect links (google.com/goto, 3 Dec 2026)", () => {
  const goto = "https://google.com/goto?url=CAES6gEBxCJF16S87P0QG3IX&gsessionid=abc";
  it("recognises them, and nothing else", () => {
    expect(isGoogleRedirect(goto)).toBe(true);
    expect(isGoogleRedirect("https://www.google.com/url?q=https://example.org/")).toBe(true);
    expect(isGoogleRedirect("https://www.google.com/search?q=knives")).toBe(false);
    expect(isGoogleRedirect("https://example.org/goto")).toBe(false);
    expect(isGoogleRedirect("not a url")).toBe(false);
  });
  it("finds a result's real website, from its address or, for a link left unresolved, Google's breadcrumb", () => {
    expect(resultHost({ url: "https://www.masterchefknives.com/pages/steel" })).toBe("masterchefknives.com");
    expect(resultHost({ url: goto, breadcrumb: "https://www.kentmaster.com.au › chef-knife-buying-gu..." })).toBe("kentmaster.com.au");
    expect(resultHost({ url: goto, breadcrumb: "afoodloverskitchen.com › Kitchen Tips" })).toBe("afoodloverskitchen.com");
    expect(resultHost({ url: goto })).toBeNull();
  });
  it("asks for real addresses in research searches, not in title-only ones, and keeps each result's website", async () => {
    mocks.fetch.mockImplementation(async () => respond(20000, [{ items: [
      { type: "organic", url: goto, breadcrumb: "https://masterchefknives.com › pages › what-is" },
      { type: "organic", url: "https://kentmaster.com.au/guide" },
    ] }]));
    const result = await articleSearch("best steel for knives", "United States", "English", vi.fn());
    expect(result.items.map(item => item.host)).toEqual(["masterchefknives.com", "kentmaster.com.au"]);
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)[0].resolve_goto_urls).toBe(true);
    await articleSearch("best steel for knives", "United States", "English", vi.fn(), { resolveGoto: false });
    expect(JSON.parse(mocks.fetch.mock.calls[1][1].body)[0]).not.toHaveProperty("resolve_goto_urls");
  });
  it("asks for real addresses in discussion searches and drops any link still pointing at Google", async () => {
    mocks.fetch.mockResolvedValue(respond(20000, [{ items: [
      { type: "organic", url: goto },
      { type: "organic", url: "https://www.reddit.com/r/knives/comments/abc/best_steel/" },
    ] }]));
    const result = await discussionSearch("site:reddit.com best steel", "United States", "English", vi.fn());
    expect(result.items.map(item => item.url)).toEqual(["https://www.reddit.com/r/knives/comments/abc/best_steel/"]);
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)[0].resolve_goto_urls).toBe(true);
  });
});
