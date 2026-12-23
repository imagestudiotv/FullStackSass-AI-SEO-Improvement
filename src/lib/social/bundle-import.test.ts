import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { importedPosts, importedPostsDetail, postImports, refreshImportedPost, safeExtra } from "./bundle";

/**
 * bundle.social's post import as RepGet calls it (lib/impact/connected.ts).
 * A stand-in for bundle.social: no request leaves the computer.
 */

type Sent = { url: string; method: string; body: unknown };

function answering(json: unknown, status = 200) {
  const sent: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, method: String(init.method), body: init.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
    }),
  );
  return sent;
}

beforeEach(() => vi.stubEnv("BUNDLE_SOCIAL_API_KEY", "test-key"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("bundle.social's imported posts", () => {
  it("asks for fresh numbers with the imported post's id alone", async () => {
    // With a platform type too bundle.social answers 400: "Use either importedPostId OR postId + platformType, not both."
    const sent = answering({ views: 0, impressions: 1201, likes: 68, comments: 16, shares: 5, saves: 2, updatedAt: "2026-12-22T01:00:00Z" });
    expect(await refreshImportedPost("imp_1")).toEqual({ views: 1201, likes: 68, comments: 16, shares: 5, saves: 2, at: "2026-12-22T01:00:00Z" });
    expect(sent).toEqual([{ url: "https://api.bundle.social/api/v1/analytics/post/force", method: "POST", body: { importedPostId: "imp_1" } }]);
  });

  it("reads each post's address, platform id, publishing time and latest numbers", async () => {
    const sent = answering({
      posts: [
        {
          id: "imp_2",
          permalink: "/r/baking/comments/abc123/fresh_bread/",
          externalId: "t3_abc123",
          publishedAt: "2026-12-19T08:30:00.000Z",
          analytics: [
            { views: 10, likes: 1, comments: 0, shares: 0, saves: 0, updatedAt: "2026-12-20T00:00:00Z" },
            { views: 30, likes: 4, comments: 2, shares: 1, saves: 0, updatedAt: "2026-12-21T00:00:00Z" },
          ],
        },
        { id: "imp_3", permalink: null, analytics: [] },
      ],
      total: 2,
    });
    expect(await importedPosts("team_1", "REDDIT", 0, 100)).toEqual({
      posts: [
        { id: "imp_2", permalink: "/r/baking/comments/abc123/fresh_bread/", externalId: "t3_abc123", numbers: { views: 30, likes: 4, comments: 2, shares: 1, saves: 0, at: "2026-12-21T00:00:00Z" }, publishedAt: "2026-12-19T08:30:00.000Z" },
        { id: "imp_3", permalink: null, externalId: null, numbers: null, publishedAt: null },
      ],
      total: 2,
    });
    expect(sent[0].url).toBe("https://api.bundle.social/api/v1/post-history-import/posts?teamId=team_1&socialAccountType=REDDIT&offset=0&limit=100");
  });
});

describe("what an administrator sees of the imported posts", () => {
  it("adds each post's kind, a safe look at its extra data and the remaining import room", async () => {
    const sent = answering({
      posts: [
        {
          id: "imp_9",
          permalink: "https://www.facebook.com/100000000000001/posts/200000000000002",
          externalId: "100000000000001_200000000000002",
          publishedAt: "2026-12-09T10:00:00.000Z",
          type: "REEL",
          extraData: { videoId: "300000000000003", accessToken: "never-shown", nested: { a: 1 }, title: "Garden veil" },
          analytics: [{ views: 40, likes: 5, comments: 1, shares: 0, saves: 0, updatedAt: "2026-12-20T00:00:00Z" }],
        },
      ],
      total: 1,
      remainingCapacity: 70,
    });
    expect(await importedPostsDetail("team_1", "FACEBOOK", 0, 1)).toEqual({
      posts: [
        {
          id: "imp_9",
          permalink: "https://www.facebook.com/100000000000001/posts/200000000000002",
          externalId: "100000000000001_200000000000002",
          numbers: { views: 40, likes: 5, comments: 1, shares: 0, saves: 0, at: "2026-12-20T00:00:00Z" },
          publishedAt: "2026-12-09T10:00:00.000Z",
          kind: "REEL",
          extra: { videoId: "300000000000003", title: "Garden veil" },
        },
      ],
      total: 1,
      remaining: 70,
    });
    expect(sent[0].url).toBe("https://api.bundle.social/api/v1/post-history-import/posts?teamId=team_1&socialAccountType=FACEBOOK&offset=0&limit=1");
  });

  it("never passes on anything named like a secret, and keeps values short", () => {
    expect(safeExtra({ token: "x", apiKey: "y", Authorization: "z", sessionId: "s", count: 3, long: "a".repeat(400) })).toEqual({ count: "3", long: "a".repeat(160) });
    expect(safeExtra(null)).toEqual({});
    expect(safeExtra(["a"])).toEqual({});
  });

  it("reads what each import asked for", async () => {
    answering({ imports: [{ id: "i1", status: "COMPLETED", createdAt: "2026-12-22T22:00:00Z", requestedCount: 50, onlyLatest: false }, { id: "i0", status: "COMPLETED", createdAt: "2026-12-21T22:00:00Z" }] });
    expect(await postImports("team_1", "FACEBOOK")).toEqual([
      { id: "i1", status: "COMPLETED", createdAt: "2026-12-22T22:00:00Z", error: null, requestedCount: 50, onlyLatest: false },
      { id: "i0", status: "COMPLETED", createdAt: "2026-12-21T22:00:00Z", error: null, requestedCount: null, onlyLatest: null },
    ]);
  });
});
